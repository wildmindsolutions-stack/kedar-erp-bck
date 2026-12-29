import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomInt, timingSafeEqual } from 'crypto';
import { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { CustomersService } from '../customers/customers.service';
import { SalesService } from '../sales/sales.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomerNotificationsService } from '../customer-notifications/customer-notifications.service';
import { SmsService } from '../sms/sms.service';
import {
  StoreAddressesService,
  addressStreetLine,
} from './store-addresses.service';
import { getProductStock } from '../../common/utils/gst.util';
import { normalizePhone } from '../../common/utils/phone.util';
import {
  StorePlaceOrderDto,
  StoreRequestOtpDto,
  StoreVerifyOtpDto,
} from './store.dto';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
/** At most this many login SMS per mobile number per hour. */
const OTP_SEND_WINDOW_MS = 60 * 60 * 1000;
const OTP_MAX_SENDS_PER_WINDOW = 5;

interface AccountWithCustomer {
  id: string;
  email: string | null;
  customer: { id: string; name: string; phone: string | null; city: string | null; state: string };
}

@Injectable()
export class StoreService {
  private readonly logger = new Logger(StoreService.name);

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private customersService: CustomersService,
    private salesService: SalesService,
    private notifications: NotificationsService,
    private customerNotifications: CustomerNotificationsService,
    private sms: SmsService,
    private addresses: StoreAddressesService,
  ) {}

  /** Customer record for a mobile number; one that already has a website account wins. */
  private async findCustomerByPhone(phone: string) {
    const normalized = normalizePhone(phone);
    if (normalized.length < 10) return null;

    const customers = await this.prisma.customer.findMany({
      where: { isDeleted: false, phone: { not: null } },
      include: { foundationAccount: true },
    });
    const matches = customers.filter(
      (c) => c.phone && normalizePhone(c.phone) === normalized,
    );
    return matches.find((c) => c.foundationAccount) ?? matches[0] ?? null;
  }

  private toProfile(account: AccountWithCustomer) {
    return {
      id: account.id,
      customerId: account.customer.id,
      name: account.customer.name,
      email: account.email,
      phone: account.customer.phone,
      city: account.customer.city,
      state: account.customer.state,
      type: 'foundation' as const,
    };
  }

  private signToken(accountId: string, customerId: string) {
    return this.jwt.sign(
      { sub: accountId, type: 'foundation', customerId },
      { expiresIn: '30d' },
    );
  }

  private hashLoginOtp(phone: string, code: string) {
    const pepper = process.env.OTP_PEPPER || process.env.JWT_SECRET || 'otp';
    return createHash('sha256')
      .update(`login:${phone}:${code}:${pepper}`)
      .digest('hex');
  }

  /**
   * The code is only ever handed back to the caller on a developer machine.
   * A live server never returns it, even if SMS is misconfigured there.
   */
  private canExposeOtp() {
    return !this.sms.isProdSms() && process.env.NODE_ENV !== 'production';
  }

  /** Login step 1: text a 6-digit code to the mobile number. */
  async requestLoginOtp(dto: StoreRequestOtpDto) {
    const phone = dto.phone;
    const now = Date.now();
    const existing = await this.prisma.loginOtp.findUnique({ where: { phone } });

    // SMS limits protect cost and stop spam; with no real SMS (developer machine) they do not apply
    const realSms = !this.canExposeOtp();
    const cooldownLeftMs = existing?.sentAt
      ? OTP_RESEND_COOLDOWN_MS - (now - existing.sentAt.getTime())
      : 0;
    if (realSms && existing && cooldownLeftMs > 0) {
      const waitSec = Math.ceil(cooldownLeftMs / 1000);
      const codeStillUsable =
        Boolean(existing.codeHash) &&
        Boolean(existing.expiresAt && existing.expiresAt.getTime() > now) &&
        existing.attempts < OTP_MAX_ATTEMPTS;
      if (!codeStillUsable) {
        throw new HttpException(
          `Please wait ${waitSec}s before requesting a new OTP`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      // The customer came back to the number screen (page reload, "change number"):
      // the code sent a moment ago still works, so take them to it instead of an error.
      return {
        otpSent: true,
        alreadySent: true,
        expiresAt: existing.expiresAt,
        resendInSec: waitSec,
        phoneHint: `******${phone.slice(-4)}`,
      };
    }

    const inWindow = Boolean(
      existing && now - existing.windowStart.getTime() < OTP_SEND_WINDOW_MS,
    );
    const sentInWindow = inWindow && existing ? existing.sendCount : 0;
    if (realSms && sentInWindow >= OTP_MAX_SENDS_PER_WINDOW) {
      throw new HttpException(
        'Too many OTP requests for this number. Please try again after some time or call us.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(now + OTP_TTL_MS);
    const data = {
      codeHash: this.hashLoginOtp(phone, code),
      expiresAt,
      sentAt: new Date(now),
      attempts: 0,
      sendCount: sentInWindow + 1,
      windowStart: inWindow && existing ? existing.windowStart : new Date(now),
    };
    await this.prisma.loginOtp.upsert({
      where: { phone },
      create: { phone, ...data },
      update: data,
    });

    try {
      await this.sms.sendSms(
        phone,
        `Kedar Foundation: ${code} is your OTP to log in. Do not share it with anyone. Valid 10 min.`,
        { templateId: process.env.SNS_TEMPLATE_ID_LOGIN_OTP || undefined },
      );
    } catch (err) {
      this.logger.error(
        `Login OTP SMS failed for ******${phone.slice(-4)}: ${err instanceof Error ? err.message : err}`,
      );
      // Nothing reached the customer, so let them try again straight away
      await this.prisma.loginOtp.update({
        where: { phone },
        data: {
          codeHash: null,
          expiresAt: null,
          sentAt: null,
          sendCount: sentInWindow,
        },
      });
      throw new ServiceUnavailableException(
        'We could not send the OTP right now. Please try again in a moment.',
      );
    }

    return {
      otpSent: true,
      alreadySent: false,
      expiresAt,
      resendInSec: OTP_RESEND_COOLDOWN_MS / 1000,
      phoneHint: `******${phone.slice(-4)}`,
      ...(this.canExposeOtp() ? { devCode: code } : {}),
    };
  }

  /**
   * Login step 2: check the code and sign the customer in.
   * A number we have never seen needs a name first, so the caller gets
   * `needsProfile` and sends the same code again together with name and city.
   */
  async verifyLoginOtp(dto: StoreVerifyOtpDto) {
    const phone = dto.phone;
    const record = await this.prisma.loginOtp.findUnique({ where: { phone } });

    if (!record?.codeHash || !record.expiresAt) {
      throw new BadRequestException('Please request an OTP first');
    }
    if (record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('OTP expired. Please request a new one.');
    }
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException(
        'Too many incorrect attempts. Please request a new OTP.',
      );
    }

    const hash = this.hashLoginOtp(phone, dto.otp);
    const matches = timingSafeEqual(
      Buffer.from(hash, 'hex'),
      Buffer.from(record.codeHash, 'hex'),
    );
    if (!matches) {
      await this.prisma.loginOtp.update({
        where: { phone },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Incorrect OTP. Please check and try again.');
    }

    const customer = await this.findCustomerByPhone(phone);
    if (
      customer &&
      (!customer.isActive || customer.foundationAccount?.isActive === false)
    ) {
      throw new UnauthorizedException(
        'This account is disabled. Please call us for help.',
      );
    }
    if (!customer && !dto.name) {
      return { needsProfile: true as const };
    }

    // Each code signs in once, even if two requests arrive together
    const claim = await this.prisma.loginOtp.updateMany({
      where: { phone, codeHash: hash },
      // A number that just proved itself may ask for a code again without waiting (log out, log in)
      data: { codeHash: null, expiresAt: null, attempts: 0, sentAt: null },
    });
    if (claim.count === 0) {
      throw new BadRequestException(
        'This OTP was already used. Please request a new one.',
      );
    }

    let account: AccountWithCustomer;
    if (customer?.foundationAccount) {
      account = {
        id: customer.foundationAccount.id,
        email: customer.foundationAccount.email,
        customer,
      };
    } else {
      // An ERP customer record is the source of truth; signup details only make a new one
      const target =
        customer ??
        (await this.customersService.create({
          name: dto.name as string,
          phone,
          city: dto.city,
          state: dto.state || 'Gujarat',
          creditLimit: 0,
        }));
      account = await this.prisma.foundationAccount.create({
        data: { customerId: target.id },
        include: { customer: true },
      });
    }

    return {
      accessToken: this.signToken(account.id, account.customer.id),
      user: this.toProfile(account),
      isNewCustomer: !customer,
      linkedExistingCustomer: Boolean(customer && !customer.foundationAccount),
    };
  }

  async getProfile(accountId: string) {
    const account = await this.prisma.foundationAccount.findUnique({
      where: { id: accountId },
      include: { customer: true },
    });
    if (!account || !account.isActive) throw new UnauthorizedException();
    return this.toProfile(account);
  }

  async placeOrder(customerId: string, dto: StorePlaceOrderDto) {
    if (!dto.items?.length) {
      throw new BadRequestException('Order must have at least one item');
    }

    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, isDeleted: false, isActive: true },
    });
    if (!customer) throw new UnauthorizedException('Customer account not found');

    // Only the customer's own saved address can be used
    const saved = await this.addresses
      .getOwned(customerId, dto.addressId)
      .catch(() => null);
    if (!saved) {
      throw new BadRequestException('Please choose a delivery address');
    }
    // The order keeps its own copy, so editing the saved address later does not change it
    const delivery = {
      name: saved.name,
      phone: saved.phone,
      address: addressStreetLine(saved),
      city: saved.city,
      state: saved.state,
      pincode: saved.pincode,
    };

    const stockChecks: {
      productId: string;
      productName: string;
      unit: string;
      ordered: number;
      available: number;
      shortfall: number;
    }[] = [];

    for (const item of dto.items) {
      const product = await this.prisma.product.findFirst({
        where: { id: item.productId, isDeleted: false, isActive: true },
        include: { unit: true },
      });
      if (!product) {
        throw new BadRequestException(`Product not found: ${item.productId}`);
      }

      const available = await getProductStock(this.prisma, item.productId);
      const ordered = Number(item.qty);
      if (ordered < 1) {
        throw new BadRequestException(`Invalid quantity for ${product.name}`);
      }
      if (available < 1 && ordered > 0) {
        throw new BadRequestException(`${product.name} is out of stock.`);
      }

      const shortfall = Math.max(0, ordered - available);
      stockChecks.push({
        productId: product.id,
        productName: product.name,
        unit: product.unit.symbol,
        ordered,
        available,
        shortfall,
      });
    }

    const awaitingStock = stockChecks.filter((s) => s.shortfall > 0);
    const orderDate = new Date().toISOString().slice(0, 10);

    let notes = dto.notes || 'Order placed via Kedar Foundation website';
    if (awaitingStock.length) {
      const lines = awaitingStock.map(
        (s) => `${s.productName}: ordered ${s.ordered} ${s.unit}, in stock ${s.available} ${s.unit}, need production for ${s.shortfall} ${s.unit}`,
      );
      notes = `${notes}\n\nAWAITING_STOCK:\n${lines.join('\n')}`;
    }

    const order = await this.salesService.createOrder({
      customerId,
      orderDate,
      delivery,
      items: dto.items.map((i) => ({
        productId: i.productId,
        qty: Number(i.qty),
        rate: Number(i.rate),
      })),
      notes,
      sourceMessage: `${customer.name} placed a new order via Kedar Foundation website`,
    });

    // Keep the address on a customer record that has none; ERP-entered details are not overwritten
    const { address, city, pincode } = delivery;
    const remember: { address?: string; city?: string } = {};
    if (!customer.address?.trim()) remember.address = `${address}, ${city} - ${pincode}`;
    if (!customer.city?.trim()) remember.city = city;
    if (Object.keys(remember).length) {
      await this.prisma.customer.update({ where: { id: customerId }, data: remember });
    }

    await this.notifications.notifyByModule({
      module: 'payments',
      type: 'WEBSITE_ORDER_RECEIVED',
      title: 'New Website Order',
      message: awaitingStock.length
        ? `Draft order from ${customer.name} — awaiting stock before confirmation`
        : `Draft order from ${customer.name} — review in Sales & Billing`,
      refId: order.id,
      link: '/sales',
    });

    if (awaitingStock.length) {
      for (const s of awaitingStock) {
        await this.notifications.notifyByModule({
          module: 'manufacturing',
          type: 'PRODUCTION_NEEDED',
          title: 'Production Required for Website Order',
          message: `${customer.name} ordered ${s.ordered} ${s.unit} of ${s.productName}. Only ${s.available} ${s.unit} in stock — produce ${s.shortfall} ${s.unit} before order can be confirmed.`,
          refId: order.id,
          link: '/manufacturing',
        });
        await this.notifications.notifyByModule({
          module: 'inventory',
          type: 'STOCK_SHORTFALL',
          title: 'Stock Shortfall on Website Order',
          message: `${s.productName}: ${s.available} ${s.unit} available, ${s.ordered} ${s.unit} ordered. Reserve existing stock and plan replenishment.`,
          refId: order.id,
          link: '/inventory',
        });
      }

      await this.customerNotifications.notifyCustomer(customerId, {
        type: 'ORDER_AWAITING_STOCK',
        title: 'Order Received — Awaiting Stock',
        message: 'Your order has been received. Some items need production before we can confirm. We will notify you once ready.',
        refId: order.id,
      });
    } else {
      await this.customerNotifications.notifyCustomer(customerId, {
        type: 'ORDER_RECEIVED',
        title: 'Order Received',
        message: 'Your order has been received and is pending confirmation by our team.',
        refId: order.id,
      });
    }

    return { ...order, awaitingStock: awaitingStock.length > 0, stockChecks };
  }

  getNotifications(customerId: string) {

    return this.customerNotifications.getForCustomer(customerId);

  }

  getUnreadCount(customerId: string) {

    return this.customerNotifications.getUnreadCount(customerId);

  }

  markNotificationRead(customerId: string, id: string) {

    return this.customerNotifications.markRead(customerId, id);

  }

  markAllNotificationsRead(customerId: string) {

    return this.customerNotifications.markAllRead(customerId);

  }

  getOrders(customerId: string) {
    return this.prisma.salesOrder.findMany({

      where: { customerId },

      include: {

        items: { include: { product: { include: { unit: true } } } },

        invoice: {
          include: {
            deliveries: true,
            items: { include: { product: true } },
          },
        },

      },

      orderBy: { createdAt: 'desc' },

    }).then((orders) => orders.map((order) => ({
      ...order,
      items: order.items.map((i) => ({
        ...i,
        qty: Number(i.qty),
        rate: Number(i.rate),
      })),
      invoice: order.invoice
        ? {
            id: order.invoice.id,
            invoiceNo: order.invoice.invoiceNo,
            subtotal: Number(order.invoice.subtotal),
            cgstAmount: Number(order.invoice.cgstAmount),
            sgstAmount: Number(order.invoice.sgstAmount),
            igstAmount: Number(order.invoice.igstAmount),
            gstAmount: Number(order.invoice.gstAmount),
            total: Number(order.invoice.total),
            issuedAt: order.invoice.issuedAt,
            deliveries: order.invoice.deliveries,
            items: order.invoice.items.map((ii) => ({
              ...ii,
              qty: Number(ii.qty),
              rate: Number(ii.rate),
              gstRate: Number(ii.gstRate),
              taxable: Number(ii.taxable),
              cgst: Number(ii.cgst),
              sgst: Number(ii.sgst),
              igst: Number(ii.igst),
              lineTotal: Number(ii.lineTotal),
            })),
          }
        : null,
    })));
  }

  async getInvoicePdf(customerId: string, invoiceId: string, res: Response) {
    const invoice = await this.prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        isDeleted: false,
        order: { customerId },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return this.salesService.generateInvoicePdf(invoiceId, res);
  }

}


