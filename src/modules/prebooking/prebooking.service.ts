import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomInt } from 'crypto';
import { PreBookingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomerNotificationsService } from '../customer-notifications/customer-notifications.service';
import { CustomersService } from '../customers/customers.service';
import { SalesService } from '../sales/sales.service';
import { PaymentsService } from '../payments/payments.service';
import { SmsService } from '../sms/sms.service';
import {
  getCustomerOutstanding,
  getFinancialYear,
  getProductStock,
} from '../../common/utils/gst.util';
import { normalizePhone } from '../../common/utils/phone.util';
import {
  DELIVERY_EXECUTIVE,
  DELIVERY_SUPERVISOR,
  canManageDeliveryAreas,
} from '../../common/permissions';
import { CreatePreBookingDto } from './prebooking.dto';

const MAX_OPEN_BOOKINGS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const round2 = (n: number) => Math.round(n * 100) / 100;

const BOOKING_INCLUDE = {
  items: { orderBy: { productName: 'asc' } },
  area: { select: { id: true, name: true } },
  supervisor: { select: { id: true, name: true } },
  executive: { select: { id: true, name: true } },
  salesOrder: {
    select: {
      id: true,
      status: true,
      invoice: {
        select: { id: true, invoiceNo: true, total: true, withGst: true },
      },
    },
  },
} satisfies Prisma.PreBookingInclude;

type BookingWithItems = Prisma.PreBookingGetPayload<{
  include: typeof BOOKING_INCLUDE;
}>;

interface DeliveryActor {
  sub: string;
  role: string;
}

@Injectable()
export class PreBookingService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private customerNotifications: CustomerNotificationsService,
    private customersService: CustomersService,
    private salesService: SalesService,
    private paymentsService: PaymentsService,
    private sms: SmsService,
  ) {}

  private hashDeliveryOtp(bookingId: string, code: string) {
    const pepper = process.env.OTP_PEPPER || process.env.JWT_SECRET || 'otp';
    return createHash('sha256')
      .update(`${bookingId}:${code}:${pepper}`)
      .digest('hex');
  }

  private generateOtpCode() {
    return String(randomInt(100000, 1000000));
  }

  /** Public catalogue: products flagged for website pre-booking. */
  async findProducts() {
    const products = await this.prisma.product.findMany({
      where: { prebookEnabled: true, isActive: true, isDeleted: false },
      include: { unit: true, category: true },
      orderBy: [{ category: { name: 'desc' } }, { name: 'asc' }],
    });
    return Promise.all(
      products.map(async (p) => {
        const stock = await getProductStock(this.prisma, p.id);
        const gstRate = Number(p.gstRate);
        return {
          id: p.id,
          name: p.name,
          category: p.category.name,
          packSize: p.packSize,
          description: p.description,
          price: Number(p.price),
          unit: p.unit.symbol,
          unitName: p.unit.name,
          imageUrl: p.imageUrl,
          gstRate: Number.isFinite(gstRate) ? gstRate : 5,
          stock,
          inStock: stock > 0,
        };
      }),
    );
  }

  /** Only pincodes listed on an active delivery area are serviceable. */
  async checkPincode(pincode: string) {
    const area = await this.prisma.deliveryArea.findFirst({
      where: { isActive: true, pincodes: { has: pincode ?? '' } },
      select: { id: true, name: true, supervisorId: true },
    });
    if (area) return { serviceable: true, area: area.name, areaRecord: area };
    return { serviceable: false, area: null, areaRecord: null };
  }

  async create(customerId: string, dto: CreatePreBookingDto) {
    if (dto.website)
      throw new BadRequestException('Unable to submit pre-booking');

    const accountCustomer = await this.prisma.customer.findFirst({
      where: { id: customerId, isDeleted: false, isActive: true },
      select: { id: true, phone: true },
    });
    if (!accountCustomer) {
      throw new BadRequestException('Customer account not found');
    }

    const phone = normalizePhone(dto.phone);
    if (!phone) {
      throw new BadRequestException('Enter a valid 10-digit mobile number.');
    }
    if (
      accountCustomer.phone &&
      normalizePhone(accountCustomer.phone) !== phone
    ) {
      throw new BadRequestException(
        'Phone number must match the mobile number on your account.',
      );
    }

    // Merge duplicate lines for the same product
    const qtyByProduct = new Map<string, number>();
    for (const item of dto.items) {
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.qty,
      );
    }

    const products = await this.prisma.product.findMany({
      where: {
        id: { in: [...qtyByProduct.keys()] },
        prebookEnabled: true,
        isActive: true,
        isDeleted: false,
      },
    });
    if (products.length !== qtyByProduct.size) {
      throw new BadRequestException(
        'One or more selected products are no longer available for pre-booking',
      );
    }

    for (const p of products) {
      const qty = qtyByProduct.get(p.id)!;
      const stock = await getProductStock(this.prisma, p.id);
      if (stock < qty) {
        throw new BadRequestException(
          `${p.name} has only ${Math.max(0, Math.floor(stock))} in stock. Please reduce the quantity.`,
        );
      }
    }

    // Prices always come from the ERP (shelf price includes GST)
    const items = products.map((p) => {
      const qty = qtyByProduct.get(p.id)!;
      const rate = Number(p.price);
      return {
        productId: p.id,
        productName: p.name,
        packSize: p.packSize,
        qty,
        rate,
        lineTotal: round2(qty * rate),
      };
    });
    const subtotal = round2(items.reduce((sum, i) => sum + i.lineTotal, 0));

    // Route to the delivery area that covers this pincode
    const { serviceable, areaRecord: area } = await this.checkPincode(
      dto.pincode,
    );
    if (!serviceable) {
      throw new BadRequestException(
        `Sorry, we do not deliver to pincode ${dto.pincode} yet`,
      );
    }

    const booking = await this.prisma.$transaction(async (tx) => {
      const openBookings = await tx.preBooking.count({
        where: { customerId, status: { in: ['PENDING', 'CONFIRMED'] } },
      });
      if (openBookings >= MAX_OPEN_BOOKINGS) {
        throw new BadRequestException(
          'You already have several open pre-bookings. Please wait for delivery or call us.',
        );
      }

      const fy = getFinancialYear();
      let nextNum: number;
      const seq = await tx.$queryRaw<{ last_number: number }[]>`
        SELECT last_number FROM pre_booking_sequences WHERE financial_year = ${fy} FOR UPDATE
      `;

      if (!seq.length) {
        try {
          await tx.preBookingSequence.create({
            data: { financialYear: fy, lastNumber: 1 },
          });
          nextNum = 1;
        } catch (err) {
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2002'
          ) {
            const again = await tx.$queryRaw<{ last_number: number }[]>`
              SELECT last_number FROM pre_booking_sequences WHERE financial_year = ${fy} FOR UPDATE
            `;
            nextNum = (again[0]?.last_number ?? 0) + 1;
            await tx.preBookingSequence.update({
              where: { financialYear: fy },
              data: { lastNumber: nextNum },
            });
          } else {
            throw err;
          }
        }
      } else {
        nextNum = seq[0].last_number + 1;
        await tx.preBookingSequence.update({
          where: { financialYear: fy },
          data: { lastNumber: nextNum },
        });
      }

      return tx.preBooking.create({
        data: {
          bookingNo: `PB/${fy}/${String(nextNum).padStart(4, '0')}`,
          name: dto.name,
          phone,
          // Kept only when the receiver is reached on another number
          contactPhone:
            dto.contactPhone && dto.contactPhone !== phone
              ? dto.contactPhone
              : null,
          email: dto.email,
          address: dto.address,
          city: dto.city,
          state: dto.state,
          pincode: dto.pincode,
          notes: dto.notes || null,
          customerId,
          areaId: area?.id,
          supervisorId: area?.supervisorId,
          subtotal,
          total: subtotal,
          items: { create: items },
        },
        include: BOOKING_INCLUDE,
      });
    });

    await this.notifications.notifyByModule({
      module: 'sales',
      type: 'PREBOOKING_RECEIVED',
      title: 'New Website Pre-booking',
      message: `${booking.bookingNo}: ${booking.name} (${booking.city} ${booking.pincode}) pre-booked ₹${subtotal.toLocaleString('en-IN')} — cash on delivery (GST included)`,
      refId: booking.id,
      link: `/sales/pre-bookings?highlight=${booking.id}`,
    });

    return this.toReceipt(booking);
  }

  async findMine(customerId: string) {
    const bookings = await this.prisma.preBooking.findMany({
      where: { customerId },
      include: BOOKING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return bookings.map((b) => this.toReceipt(b));
  }

  /** Public receipt lookup — requires the phone used on the booking. */
  async getReceipt(bookingNo: string, phone: string) {
    const booking = await this.prisma.preBooking.findUnique({
      where: { bookingNo },
      include: BOOKING_INCLUDE,
    });
    if (!booking || !phone || normalizePhone(phone) !== booking.phone) {
      throw new NotFoundException('Pre-booking not found');
    }
    return this.toReceipt(booking);
  }

  private toReceipt(b: BookingWithItems) {
    return {
      bookingNo: b.bookingNo,
      createdAt: b.createdAt,
      status: b.status,
      name: b.name,
      phone: b.phone,
      contactPhone: b.contactPhone,
      email: b.email,
      address: b.address,
      city: b.city,
      state: b.state,
      pincode: b.pincode,
      notes: b.notes,
      paymentMode: b.paymentMode,
      paymentReceived: b.paymentReceived,
      confirmedAt: b.confirmedAt,
      assignedAt: b.assignedAt,
      outForDeliveryAt: b.outForDeliveryAt,
      deliveredAt: b.deliveredAt,
      failedAttempts: b.failedAttempts,
      lastFailReason: b.lastFailReason,
      executiveName: b.executive?.name.split(' ')[0] ?? null,
      items: b.items.map((i) => ({
        productName: i.productName,
        packSize: i.packSize,
        qty: Number(i.qty),
        rate: Number(i.rate),
        lineTotal: Number(i.lineTotal),
      })),
      subtotal: Number(b.subtotal),
      total: Number(b.total),
    };
  }

  // ─── ERP admin ───────────────────────────────────────────────

  findAll(status?: string) {
    const where: Prisma.PreBookingWhereInput = {};
    if (status && status in PreBookingStatus)
      where.status = status as PreBookingStatus;
    return this.prisma.preBooking.findMany({
      where,
      include: BOOKING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  private async getOrThrow(id: string) {
    const booking = await this.prisma.preBooking.findUnique({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    if (!booking) throw new NotFoundException('Pre-booking not found');
    return booking;
  }

  /** Find the ERP customer by mobile number, or create one from the booking details. */
  private async resolveCustomer(booking: BookingWithItems, userId: string) {
    const candidates = await this.prisma.customer.findMany({
      where: { isDeleted: false, phone: { not: null } },
      select: { id: true, phone: true },
    });
    const match = candidates.find(
      (c) => c.phone && normalizePhone(c.phone) === booking.phone,
    );
    if (match) return match.id;

    const customer = await this.customersService.create({
      name: booking.name,
      phone: booking.phone,
      email: booking.email ?? undefined,
      address: `${booking.address}, ${booking.city} - ${booking.pincode}`,
      city: booking.city,
      state: booking.state,
      createdBy: userId,
    });
    return customer.id;
  }

  private async tellCustomer(
    booking: Pick<BookingWithItems, 'id' | 'customerId'>,
    type: string,
    title: string,
    message: string,
  ) {
    if (!booking.customerId) return;
    await this.customerNotifications.notifyCustomer(booking.customerId, {
      type,
      title,
      message,
      refId: booking.id,
    });
  }

  /** Office confirmation: the order is real, so it goes to the area's supervisor. */
  async confirm(id: string, userId: string) {
    const booking = await this.getOrThrow(id);
    if (booking.status !== 'PENDING') {
      throw new BadRequestException(
        `Pre-booking is already ${booking.status.toLowerCase()}`,
      );
    }
    const customerId =
      booking.customerId ?? (await this.resolveCustomer(booking, userId));

    await this.prisma.preBooking.update({
      where: { id },
      data: { status: 'CONFIRMED', confirmedAt: new Date(), customerId },
    });
    await this.notifySupervisor(booking, userId);
    await this.tellCustomer(
      { ...booking, customerId },
      'PREBOOKING_CONFIRMED',
      'Pre-booking Confirmed',
      `Your pre-booking ${booking.bookingNo} is confirmed. We will arrange delivery soon.`,
    );
    return { bookingNo: booking.bookingNo, status: 'CONFIRMED' };
  }

  /** Paperwork only: delivery has already handled stock and the customer ledger. */
  async generateInvoice(id: string, userId: string, withGst: boolean = true) {
    // Serialize concurrent "Generate invoice" clicks for the same booking.
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;

      const booking = await tx.preBooking.findUnique({
        where: { id },
        include: BOOKING_INCLUDE,
      });
      if (!booking) throw new NotFoundException('Pre-booking not found');

      if (booking.salesOrder?.invoice) {
        return {
          invoiceId: booking.salesOrder.invoice.id,
          invoiceNo: booking.salesOrder.invoice.invoiceNo,
          total: Number(booking.salesOrder.invoice.total),
        };
      }
      if (booking.status !== 'DELIVERED') {
        throw new BadRequestException(
          'Invoices are generated after the order is delivered',
        );
      }

      const customerId =
        booking.customerId ?? (await this.resolveCustomer(booking, userId));

      let orderId = booking.salesOrderId;
      if (!orderId) {
        const order = await this.salesService.createOrder({
          customerId,
          orderDate: new Date().toISOString().slice(0, 10),
          notes: `Pre-booking ${booking.bookingNo} — cash on delivery${booking.notes ? `\n${booking.notes}` : ''}`,
          items: booking.items.map((i) => ({
            productId: i.productId,
            qty: Number(i.qty),
            rate: Number(i.rate),
          })),
          delivery: {
            name: booking.name,
            phone: booking.contactPhone ?? booking.phone,
            address: booking.address,
            city: booking.city,
            state: booking.state,
            pincode: booking.pincode,
          },
          createdBy: userId,
          sourceMessage: `Invoice raised for pre-booking ${booking.bookingNo} (${booking.name})`,
        });
        orderId = order.id;
        await tx.preBooking.update({
          where: { id },
          data: { customerId, salesOrderId: orderId },
        });
      }

      const fresh = await tx.preBooking.findUnique({
        where: { id },
        include: BOOKING_INCLUDE,
      });
      if (fresh?.salesOrder?.invoice) {
        return {
          invoiceId: fresh.salesOrder.invoice.id,
          invoiceNo: fresh.salesOrder.invoice.invoiceNo,
          total: Number(fresh.salesOrder.invoice.total),
        };
      }

      const invoice = await this.salesService.confirmOrder(orderId, userId, {
        withGst,
        taxInclusive: true,
        buyerState: booking.state,
        fulfilled: Boolean(booking.stockDeductedAt),
      });

      // Older bookings delivered before delivery handled the ledger
      if (!booking.stockDeductedAt && booking.paymentReceived) {
        await this.recordCash(
          { ...booking, customerId },
          userId,
          invoice.invoiceNo,
        );
      }

      return {
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        total: Number(invoice.total),
      };
    });
  }

  private async recordCash(
    booking: Pick<
      BookingWithItems,
      'bookingNo' | 'total' | 'paymentMode' | 'customerId'
    >,
    userId: string,
    reference?: string,
  ) {
    if (!booking.customerId) return;
    const existing = await this.prisma.payment.findFirst({
      where: {
        customerId: booking.customerId,
        reference: booking.bookingNo,
      },
      select: { id: true },
    });
    if (existing) return;

    const outstanding = await getCustomerOutstanding(
      this.prisma,
      booking.customerId,
    );
    const amount = round2(Math.min(Number(booking.total), outstanding));
    if (amount <= 0) return;
    await this.paymentsService.create({
      customerId: booking.customerId,
      amount,
      mode: booking.paymentMode,
      reference: booking.bookingNo,
      receivedAt: new Date().toISOString(),
      notes: `Cash on delivery — ${reference ?? booking.bookingNo}`,
      createdBy: userId,
    });
  }

  /**
   * Delivery moves stock and bills the customer once.
   * Caller must already hold the booking claim (status flipped or stock claim).
   */
  private async fulfilOnce(
    booking: BookingWithItems,
    userId: string,
    customerId: string,
  ) {
    if (booking.stockDeductedAt || booking.salesOrder?.invoice) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const claim = await tx.preBooking.updateMany({
        where: { id: booking.id, stockDeductedAt: null },
        data: { customerId, stockDeductedAt: new Date() },
      });
      if (claim.count === 0) return;

      await tx.stockLedger.createMany({
        data: booking.items.map((i) => ({
          productId: i.productId,
          qtyChange: -Number(i.qty),
          reason: 'SALE' as const,
          refId: booking.id,
          notes: `Delivered ${booking.bookingNo}`,
          createdBy: userId,
        })),
      });
      await tx.customerLedger.create({
        data: {
          customerId,
          amount: booking.total,
          type: 'DEBIT',
          refId: booking.id,
          notes: `Pre-booking ${booking.bookingNo} delivered`,
        },
      });
    });
  }

  async markDelivered(id: string, userId: string, paymentReceived: boolean) {
    const existing = await this.getOrThrow(id);
    if (existing.status === 'DELIVERED') {
      return existing;
    }
    if (existing.status !== 'CONFIRMED') {
      throw new BadRequestException(
        'Only confirmed pre-bookings can be marked delivered',
      );
    }

    const customerId =
      existing.customerId ?? (await this.resolveCustomer(existing, userId));

    const claim = await this.prisma.preBooking.updateMany({
      where: { id, status: 'CONFIRMED' },
      data: {
        status: 'DELIVERED',
        deliveredAt: new Date(),
        paymentReceived,
        lastFailReason: null,
        customerId,
      },
    });
    if (claim.count === 0) {
      return this.getOrThrow(id);
    }

    const booking = await this.getOrThrow(id);
    await this.fulfilOnce(booking, userId, customerId);
    if (paymentReceived) {
      await this.recordCash({ ...booking, customerId }, userId);
    }

    const updated = await this.getOrThrow(id);
    await this.tellCustomer(
      updated,
      'PREBOOKING_DELIVERED',
      'Order Delivered',
      `Your pre-booking ${booking.bookingNo} has been delivered. Thank you!`,
    );
    return updated;
  }

  // ─── Area-wise delivery ──────────────────────────────────────

  private async notifySupervisor(
    booking: Pick<
      BookingWithItems,
      'id' | 'bookingNo' | 'name' | 'city' | 'pincode' | 'supervisorId'
    >,
    actorId?: string,
  ) {
    if (!booking.supervisorId || booking.supervisorId === actorId) return;
    await this.notifications.notifyUser(booking.supervisorId, {
      module: 'delivery',
      type: 'PREBOOKING_FOR_ASSIGNMENT',
      title: 'Assign Delivery Executive',
      message: `${booking.bookingNo}: ${booking.name} (${booking.city} ${booking.pincode}) is confirmed — assign an executive`,
      refId: booking.id,
      link: '/delivery/board',
      actorId,
    });
  }

  /** Field staff see only their own work; office roles see everything. */
  private scopeFor(actor: DeliveryActor): Prisma.PreBookingWhereInput {
    if (actor.role === DELIVERY_SUPERVISOR) return { supervisorId: actor.sub };
    if (actor.role === DELIVERY_EXECUTIVE) return { executiveId: actor.sub };
    return {};
  }

  async findDeliveryBoard(actor: DeliveryActor) {
    const rows = await this.prisma.preBooking.findMany({
      where: {
        ...this.scopeFor(actor),
        status: { in: ['CONFIRMED', 'DELIVERED'] },
      },
      include: BOOKING_INCLUDE,
      orderBy: { confirmedAt: 'desc' },
    });
    const now = Date.now();
    return rows.map((b) => ({
      ...b,
      deliveryOtpSentAt: b.deliveryOtpSentAt,
      deliveryVerifiedAt: b.deliveryVerifiedAt,
      deliveryOtpActive: Boolean(
        b.deliveryOtpHash &&
          b.deliveryOtpExpiresAt &&
          b.deliveryOtpExpiresAt.getTime() > now &&
          !b.deliveryVerifiedAt,
      ),
    }));
  }

  findExecutives(actor: DeliveryActor) {
    return this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { name: DELIVERY_EXECUTIVE },
        ...(actor.role === DELIVERY_SUPERVISOR
          ? { supervisorId: actor.sub }
          : {}),
      },
      select: { id: true, name: true, supervisorId: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Bookings outside every area are routed by hand. */
  async setArea(id: string, areaId: string, actor: DeliveryActor) {
    if (!canManageDeliveryAreas(actor.role)) {
      throw new ForbiddenException(
        'Only Owner, Admin or Manager can change the area',
      );
    }
    const booking = await this.getOrThrow(id);
    if (booking.status === 'DELIVERED' || booking.status === 'CANCELLED') {
      throw new BadRequestException(
        `Pre-booking is already ${booking.status.toLowerCase()}`,
      );
    }
    const area = await this.prisma.deliveryArea.findUnique({
      where: { id: areaId },
    });
    if (!area) throw new NotFoundException('Delivery area not found');

    const updated = await this.prisma.preBooking.update({
      where: { id },
      data: {
        areaId,
        supervisorId: area.supervisorId,
        executiveId: null,
        assignedAt: null,
        outForDeliveryAt: null,
      },
      include: BOOKING_INCLUDE,
    });
    if (updated.status === 'CONFIRMED') {
      await this.notifySupervisor(updated, actor.sub);
    }
    return updated;
  }

  async assignExecutive(id: string, executiveId: string, actor: DeliveryActor) {
    const booking = await this.getOrThrow(id);
    const isOwnSupervisor =
      actor.role === DELIVERY_SUPERVISOR && booking.supervisorId === actor.sub;
    if (!isOwnSupervisor && !canManageDeliveryAreas(actor.role)) {
      throw new ForbiddenException('This pre-booking is not in your area');
    }
    if (booking.status !== 'CONFIRMED') {
      throw new BadRequestException(
        'Only confirmed pre-bookings can be assigned',
      );
    }
    if (!booking.supervisorId) {
      throw new BadRequestException(
        'Set a delivery area with a supervisor before assigning an executive',
      );
    }

    const executive = await this.prisma.user.findFirst({
      where: {
        id: executiveId,
        isActive: true,
        role: { name: DELIVERY_EXECUTIVE },
      },
    });
    if (!executive) throw new NotFoundException('Delivery executive not found');
    if (executive.supervisorId !== booking.supervisorId) {
      throw new BadRequestException(
        `${executive.name} is not in this supervisor's team`,
      );
    }

    const updated = await this.prisma.preBooking.update({
      where: { id },
      data: { executiveId, assignedAt: new Date(), outForDeliveryAt: null },
      include: BOOKING_INCLUDE,
    });
    await this.notifications.notifyUser(executiveId, {
      module: 'delivery',
      type: 'PREBOOKING_ASSIGNED',
      title: 'New Delivery Assigned',
      message: `${updated.bookingNo}: deliver to ${updated.name}, ${updated.city} ${updated.pincode}`,
      refId: updated.id,
      link: '/delivery/board',
      actorId: actor.sub,
    });
    return updated;
  }

  /** The assigned executive, their supervisor, or a manager may update progress. */
  private async getForFieldUpdate(id: string, actor: DeliveryActor) {
    const booking = await this.getOrThrow(id);
    const allowed =
      canManageDeliveryAreas(actor.role) ||
      (actor.role === DELIVERY_EXECUTIVE &&
        booking.executiveId === actor.sub) ||
      (actor.role === DELIVERY_SUPERVISOR &&
        booking.supervisorId === actor.sub);
    if (!allowed) {
      throw new ForbiddenException('This delivery is not assigned to you');
    }
    if (!booking.executiveId) {
      throw new BadRequestException('Assign a delivery executive first');
    }
    return booking;
  }

  async markOutForDelivery(id: string, actor: DeliveryActor) {
    const booking = await this.getForFieldUpdate(id, actor);
    if (booking.status !== 'CONFIRMED') {
      throw new BadRequestException('Only confirmed pre-bookings can go out');
    }
    const updated = await this.prisma.preBooking.update({
      where: { id },
      data: { outForDeliveryAt: booking.outForDeliveryAt ?? new Date() },
      include: BOOKING_INCLUDE,
    });
    await this.tellCustomer(
      updated,
      'PREBOOKING_OUT_FOR_DELIVERY',
      'Out for Delivery',
      `Your pre-booking ${booking.bookingNo} is on the way. Please keep ₹${Number(booking.total).toLocaleString('en-IN')} cash ready.`,
    );
    // Customer must share this OTP with the executive at the door.
    const otp = await this.issueDeliveryOtp(updated);
    return { ...updated, ...otp };
  }

  /**
   * Sends (or resends) a 6-digit OTP to the booking phone.
   * Required before field delivery can be confirmed.
   */
  async sendDeliveryOtp(id: string, actor: DeliveryActor) {
    const booking = await this.getForFieldUpdate(id, actor);
    if (booking.status !== 'CONFIRMED') {
      throw new BadRequestException('OTP can only be sent for open deliveries');
    }
    if (!booking.outForDeliveryAt) {
      await this.prisma.preBooking.update({
        where: { id },
        data: { outForDeliveryAt: new Date() },
      });
    }
    return this.issueDeliveryOtp(await this.getOrThrow(id));
  }

  private async issueDeliveryOtp(booking: BookingWithItems) {
    if (
      booking.deliveryOtpSentAt &&
      Date.now() - booking.deliveryOtpSentAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      const waitSec = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS -
          (Date.now() - booking.deliveryOtpSentAt.getTime())) /
          1000,
      );
      throw new BadRequestException(
        `Please wait ${waitSec}s before resending the OTP`,
      );
    }

    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await this.prisma.preBooking.update({
      where: { id: booking.id },
      data: {
        deliveryOtpHash: this.hashDeliveryOtp(booking.id, code),
        deliveryOtpExpiresAt: expiresAt,
        deliveryOtpSentAt: new Date(),
        deliveryOtpAttempts: 0,
        deliveryVerifiedAt: null,
      },
    });

    const message = `Kedar Foundation: OTP ${code} for delivery of ${booking.bookingNo}. Share only with our delivery executive. Valid 10 min.`;
    await this.sms.sendSms(booking.phone, message, {
      templateId: process.env.SNS_TEMPLATE_ID_DELIVERY_OTP || undefined,
    });
    await this.tellCustomer(
      booking,
      'PREBOOKING_DELIVERY_OTP',
      'Delivery OTP Sent',
      `An OTP was sent to your phone for ${booking.bookingNo}. Share it only with our delivery executive to confirm delivery.`,
    );

    return {
      otpSent: true,
      expiresAt,
      phoneHint: `******${normalizePhone(booking.phone).slice(-4)}`,
      // Local/dev only — never returned when SNS is the live provider
      ...(this.sms.isProdSms() ? {} : { devCode: code }),
    };
  }

  private async assertDeliveryOtp(booking: BookingWithItems, otp: string) {
    if (booking.deliveryVerifiedAt) return;

    if (!booking.deliveryOtpHash || !booking.deliveryOtpExpiresAt) {
      throw new BadRequestException(
        'Send the delivery OTP to the customer first',
      );
    }
    if (booking.deliveryOtpExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException('OTP expired. Please resend a new code.');
    }
    if (booking.deliveryOtpAttempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException(
        'Too many incorrect OTP attempts. Resend a new code.',
      );
    }

    const ok =
      this.hashDeliveryOtp(booking.id, otp) === booking.deliveryOtpHash;
    if (!ok) {
      await this.prisma.preBooking.update({
        where: { id: booking.id },
        data: { deliveryOtpAttempts: { increment: 1 } },
      });
      throw new BadRequestException('Incorrect OTP. Ask the customer again.');
    }

    await this.prisma.preBooking.update({
      where: { id: booking.id },
      data: {
        deliveryVerifiedAt: new Date(),
        deliveryOtpHash: null,
        deliveryOtpExpiresAt: null,
      },
    });
  }

  /** Customer not home, refused, etc: the order stays open for another attempt. */
  async failDelivery(id: string, actor: DeliveryActor, reason?: string) {
    const booking = await this.getForFieldUpdate(id, actor);
    if (booking.status !== 'CONFIRMED') {
      throw new BadRequestException(
        'Only open deliveries can be marked failed',
      );
    }
    const updated = await this.prisma.preBooking.update({
      where: { id },
      data: {
        outForDeliveryAt: null,
        failedAttempts: { increment: 1 },
        lastFailReason: reason?.trim() || 'Not delivered',
        deliveryOtpHash: null,
        deliveryOtpExpiresAt: null,
        deliveryOtpSentAt: null,
        deliveryOtpAttempts: 0,
        deliveryVerifiedAt: null,
      },
      include: BOOKING_INCLUDE,
    });
    if (updated.supervisorId && updated.supervisorId !== actor.sub) {
      await this.notifications.notifyUser(updated.supervisorId, {
        module: 'delivery',
        type: 'PREBOOKING_DELIVERY_FAILED',
        title: 'Delivery Failed',
        message: `${updated.bookingNo}: ${updated.lastFailReason}`,
        refId: updated.id,
        link: '/delivery/board',
        actorId: actor.sub,
      });
    }
    await this.tellCustomer(
      updated,
      'PREBOOKING_DELIVERY_FAILED',
      'Delivery Attempt Missed',
      `We could not deliver ${booking.bookingNo}. Our team will contact you to reschedule.`,
    );
    return updated;
  }

  /** Delivered on credit earlier; cash has now come in. */
  async collectCash(id: string, actor: DeliveryActor) {
    const booking = await this.getForFieldUpdate(id, actor);
    if (booking.status !== 'DELIVERED' || booking.paymentReceived) {
      throw new BadRequestException('No cash is pending on this order');
    }
    await this.recordCash(booking, actor.sub);
    return this.prisma.preBooking.update({
      where: { id },
      data: { paymentReceived: true },
      include: BOOKING_INCLUDE,
    });
  }

  /** The supervisor or office has physically received the executive's cash. */
  async confirmCashHandover(id: string, actor: DeliveryActor) {
    const booking = await this.getOrThrow(id);
    const allowed =
      canManageDeliveryAreas(actor.role) ||
      (actor.role === DELIVERY_SUPERVISOR &&
        booking.supervisorId === actor.sub);
    if (!allowed) {
      throw new ForbiddenException(
        'Only the supervisor or office can receive cash',
      );
    }
    if (!booking.paymentReceived) {
      throw new BadRequestException('No cash has been collected on this order');
    }
    return this.prisma.preBooking.update({
      where: { id },
      data: { cashHandedOverAt: booking.cashHandedOverAt ?? new Date() },
      include: BOOKING_INCLUDE,
    });
  }

  async fieldDeliver(
    id: string,
    actor: DeliveryActor,
    paymentReceived: boolean,
    otp: string,
  ) {
    const booking = await this.getForFieldUpdate(id, actor);
    if (!booking.outForDeliveryAt) {
      await this.prisma.preBooking.update({
        where: { id },
        data: { outForDeliveryAt: new Date() },
      });
    }
    const fresh = await this.getOrThrow(id);
    await this.assertDeliveryOtp(fresh, otp);
    return this.markDelivered(id, actor.sub, paymentReceived);
  }

  async cancel(id: string, reason?: string) {
    const booking = await this.getOrThrow(id);
    if (booking.status !== 'PENDING' && booking.status !== 'CONFIRMED') {
      throw new BadRequestException(
        `Pre-booking is already ${booking.status.toLowerCase()}`,
      );
    }
    if (booking.stockDeductedAt) {
      throw new BadRequestException(
        'Stock has already been deducted for this order. Reverse stock and the ledger before cancelling.',
      );
    }
    if (booking.salesOrder?.invoice) {
      throw new BadRequestException(
        'An invoice exists for this order. Cancel the invoice first.',
      );
    }
    if (booking.salesOrder?.status === 'DRAFT') {
      await this.salesService.cancelOrder(booking.salesOrder.id);
    }
    const updated = await this.prisma.preBooking.update({
      where: { id },
      data: { status: 'CANCELLED', cancelReason: reason?.trim() || null },
      include: BOOKING_INCLUDE,
    });
    await this.tellCustomer(
      updated,
      'PREBOOKING_CANCELLED',
      'Pre-booking Cancelled',
      `Your pre-booking ${booking.bookingNo} has been cancelled.`,
    );
    return updated;
  }

  /** Customers may cancel until an executive has the order. */
  async cancelByCustomer(customerId: string, bookingNo: string) {
    const booking = await this.prisma.preBooking.findUnique({
      where: { bookingNo },
    });
    if (!booking || booking.customerId !== customerId) {
      throw new NotFoundException('Pre-booking not found');
    }
    if (booking.executiveId) {
      throw new BadRequestException(
        'Your order is already with our delivery team. Please call us to cancel.',
      );
    }
    await this.cancel(booking.id, 'Cancelled by customer');
    await this.notifications.notifyByModule({
      module: 'sales',
      type: 'PREBOOKING_CANCELLED',
      title: 'Pre-booking Cancelled by Customer',
      message: `${booking.bookingNo}: ${booking.name} cancelled their pre-booking`,
      refId: booking.id,
      link: `/sales/pre-bookings?highlight=${booking.id}`,
    });
    return { bookingNo, status: 'CANCELLED' };
  }

  /** Dashboard and production view: open orders, value, and what must be made. */
  async getSummary() {
    const open: PreBookingStatus[] = ['PENDING', 'CONFIRMED'];
    const [byStatus, cash, demand] = await Promise.all([
      this.prisma.preBooking.groupBy({
        by: ['status'],
        _count: true,
        _sum: { total: true },
      }),
      this.prisma.preBooking.aggregate({
        where: { paymentReceived: true, cashHandedOverAt: null },
        _sum: { total: true },
      }),
      this.prisma.preBookingItem.groupBy({
        by: ['productId', 'productName'],
        where: { preBooking: { status: { in: open } } },
        _sum: { qty: true },
      }),
    ]);
    const rows = await Promise.all(
      demand.map(async (d) => {
        const required = Number(d._sum.qty ?? 0);
        const stock = await getProductStock(this.prisma, d.productId);
        return {
          productId: d.productId,
          productName: d.productName,
          required,
          stock,
          shortfall: Math.max(0, required - stock),
        };
      }),
    );
    const find = (status: PreBookingStatus) =>
      byStatus.find((s) => s.status === status);
    return {
      pending: find('PENDING')?._count ?? 0,
      confirmed: find('CONFIRMED')?._count ?? 0,
      delivered: find('DELIVERED')?._count ?? 0,
      openValue:
        Number(find('PENDING')?._sum.total ?? 0) +
        Number(find('CONFIRMED')?._sum.total ?? 0),
      cashWithStaff: Number(cash._sum.total ?? 0),
      demand: rows.sort((a, b) => b.shortfall - a.shortfall),
    };
  }
}
