"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var StoreService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../prisma/prisma.service");
const customers_service_1 = require("../customers/customers.service");
const sales_service_1 = require("../sales/sales.service");
const notifications_service_1 = require("../notifications/notifications.service");
const customer_notifications_service_1 = require("../customer-notifications/customer-notifications.service");
const sms_service_1 = require("../sms/sms.service");
const store_addresses_service_1 = require("./store-addresses.service");
const gst_util_1 = require("../../common/utils/gst.util");
const phone_util_1 = require("../../common/utils/phone.util");
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_SEND_WINDOW_MS = 60 * 60 * 1000;
const OTP_MAX_SENDS_PER_WINDOW = 5;
let StoreService = StoreService_1 = class StoreService {
    constructor(prisma, jwt, customersService, salesService, notifications, customerNotifications, sms, addresses) {
        this.prisma = prisma;
        this.jwt = jwt;
        this.customersService = customersService;
        this.salesService = salesService;
        this.notifications = notifications;
        this.customerNotifications = customerNotifications;
        this.sms = sms;
        this.addresses = addresses;
        this.logger = new common_1.Logger(StoreService_1.name);
    }
    async findCustomerByPhone(phone) {
        const normalized = (0, phone_util_1.normalizePhone)(phone);
        if (normalized.length < 10)
            return null;
        const customers = await this.prisma.customer.findMany({
            where: { isDeleted: false, phone: { not: null } },
            include: { foundationAccount: true },
        });
        const matches = customers.filter((c) => c.phone && (0, phone_util_1.normalizePhone)(c.phone) === normalized);
        return matches.find((c) => c.foundationAccount) ?? matches[0] ?? null;
    }
    toProfile(account) {
        return {
            id: account.id,
            customerId: account.customer.id,
            name: account.customer.name,
            email: account.email,
            phone: account.customer.phone,
            city: account.customer.city,
            state: account.customer.state,
            type: 'foundation',
        };
    }
    signToken(accountId, customerId) {
        return this.jwt.sign({ sub: accountId, type: 'foundation', customerId }, { expiresIn: '30d' });
    }
    hashLoginOtp(phone, code) {
        const pepper = process.env.OTP_PEPPER || process.env.JWT_SECRET || 'otp';
        return (0, crypto_1.createHash)('sha256')
            .update(`login:${phone}:${code}:${pepper}`)
            .digest('hex');
    }
    canExposeOtp() {
        return !this.sms.isProdSms() && process.env.NODE_ENV !== 'production';
    }
    async requestLoginOtp(dto) {
        const phone = dto.phone;
        const now = Date.now();
        const existing = await this.prisma.loginOtp.findUnique({ where: { phone } });
        const realSms = !this.canExposeOtp();
        const cooldownLeftMs = existing?.sentAt
            ? OTP_RESEND_COOLDOWN_MS - (now - existing.sentAt.getTime())
            : 0;
        if (realSms && existing && cooldownLeftMs > 0) {
            const waitSec = Math.ceil(cooldownLeftMs / 1000);
            const codeStillUsable = Boolean(existing.codeHash) &&
                Boolean(existing.expiresAt && existing.expiresAt.getTime() > now) &&
                existing.attempts < OTP_MAX_ATTEMPTS;
            if (!codeStillUsable) {
                throw new common_1.HttpException(`Please wait ${waitSec}s before requesting a new OTP`, common_1.HttpStatus.TOO_MANY_REQUESTS);
            }
            return {
                otpSent: true,
                alreadySent: true,
                expiresAt: existing.expiresAt,
                resendInSec: waitSec,
                phoneHint: `******${phone.slice(-4)}`,
            };
        }
        const inWindow = Boolean(existing && now - existing.windowStart.getTime() < OTP_SEND_WINDOW_MS);
        const sentInWindow = inWindow && existing ? existing.sendCount : 0;
        if (realSms && sentInWindow >= OTP_MAX_SENDS_PER_WINDOW) {
            throw new common_1.HttpException('Too many OTP requests for this number. Please try again after some time or call us.', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const code = String((0, crypto_1.randomInt)(100000, 1000000));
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
            await this.sms.sendSms(phone, `Kedar Foundation: ${code} is your OTP to log in. Do not share it with anyone. Valid 10 min.`, { templateId: process.env.SNS_TEMPLATE_ID_LOGIN_OTP || undefined });
        }
        catch (err) {
            this.logger.error(`Login OTP SMS failed for ******${phone.slice(-4)}: ${err instanceof Error ? err.message : err}`);
            await this.prisma.loginOtp.update({
                where: { phone },
                data: {
                    codeHash: null,
                    expiresAt: null,
                    sentAt: null,
                    sendCount: sentInWindow,
                },
            });
            throw new common_1.ServiceUnavailableException('We could not send the OTP right now. Please try again in a moment.');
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
    async verifyLoginOtp(dto) {
        const phone = dto.phone;
        const record = await this.prisma.loginOtp.findUnique({ where: { phone } });
        if (!record?.codeHash || !record.expiresAt) {
            throw new common_1.BadRequestException('Please request an OTP first');
        }
        if (record.expiresAt.getTime() < Date.now()) {
            throw new common_1.BadRequestException('OTP expired. Please request a new one.');
        }
        if (record.attempts >= OTP_MAX_ATTEMPTS) {
            throw new common_1.BadRequestException('Too many incorrect attempts. Please request a new OTP.');
        }
        const hash = this.hashLoginOtp(phone, dto.otp);
        const matches = (0, crypto_1.timingSafeEqual)(Buffer.from(hash, 'hex'), Buffer.from(record.codeHash, 'hex'));
        if (!matches) {
            await this.prisma.loginOtp.update({
                where: { phone },
                data: { attempts: { increment: 1 } },
            });
            throw new common_1.BadRequestException('Incorrect OTP. Please check and try again.');
        }
        const customer = await this.findCustomerByPhone(phone);
        if (customer &&
            (!customer.isActive || customer.foundationAccount?.isActive === false)) {
            throw new common_1.UnauthorizedException('This account is disabled. Please call us for help.');
        }
        if (!customer && !dto.name) {
            return { needsProfile: true };
        }
        const claim = await this.prisma.loginOtp.updateMany({
            where: { phone, codeHash: hash },
            data: { codeHash: null, expiresAt: null, attempts: 0, sentAt: null },
        });
        if (claim.count === 0) {
            throw new common_1.BadRequestException('This OTP was already used. Please request a new one.');
        }
        let account;
        if (customer?.foundationAccount) {
            account = {
                id: customer.foundationAccount.id,
                email: customer.foundationAccount.email,
                customer,
            };
        }
        else {
            const target = customer ??
                (await this.customersService.create({
                    name: dto.name,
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
    async getProfile(accountId) {
        const account = await this.prisma.foundationAccount.findUnique({
            where: { id: accountId },
            include: { customer: true },
        });
        if (!account || !account.isActive)
            throw new common_1.UnauthorizedException();
        return this.toProfile(account);
    }
    async placeOrder(customerId, dto) {
        if (!dto.items?.length) {
            throw new common_1.BadRequestException('Order must have at least one item');
        }
        const customer = await this.prisma.customer.findFirst({
            where: { id: customerId, isDeleted: false, isActive: true },
        });
        if (!customer)
            throw new common_1.UnauthorizedException('Customer account not found');
        const saved = await this.addresses
            .getOwned(customerId, dto.addressId)
            .catch(() => null);
        if (!saved) {
            throw new common_1.BadRequestException('Please choose a delivery address');
        }
        const delivery = {
            name: saved.name,
            phone: saved.phone,
            address: (0, store_addresses_service_1.addressStreetLine)(saved),
            city: saved.city,
            state: saved.state,
            pincode: saved.pincode,
        };
        const stockChecks = [];
        for (const item of dto.items) {
            const product = await this.prisma.product.findFirst({
                where: { id: item.productId, isDeleted: false, isActive: true },
                include: { unit: true },
            });
            if (!product) {
                throw new common_1.BadRequestException(`Product not found: ${item.productId}`);
            }
            const available = await (0, gst_util_1.getProductStock)(this.prisma, item.productId);
            const ordered = Number(item.qty);
            if (ordered < 1) {
                throw new common_1.BadRequestException(`Invalid quantity for ${product.name}`);
            }
            if (available < 1 && ordered > 0) {
                throw new common_1.BadRequestException(`${product.name} is out of stock.`);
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
            const lines = awaitingStock.map((s) => `${s.productName}: ordered ${s.ordered} ${s.unit}, in stock ${s.available} ${s.unit}, need production for ${s.shortfall} ${s.unit}`);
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
        const { address, city, pincode } = delivery;
        const remember = {};
        if (!customer.address?.trim())
            remember.address = `${address}, ${city} - ${pincode}`;
        if (!customer.city?.trim())
            remember.city = city;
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
        }
        else {
            await this.customerNotifications.notifyCustomer(customerId, {
                type: 'ORDER_RECEIVED',
                title: 'Order Received',
                message: 'Your order has been received and is pending confirmation by our team.',
                refId: order.id,
            });
        }
        return { ...order, awaitingStock: awaitingStock.length > 0, stockChecks };
    }
    getNotifications(customerId) {
        return this.customerNotifications.getForCustomer(customerId);
    }
    getUnreadCount(customerId) {
        return this.customerNotifications.getUnreadCount(customerId);
    }
    markNotificationRead(customerId, id) {
        return this.customerNotifications.markRead(customerId, id);
    }
    markAllNotificationsRead(customerId) {
        return this.customerNotifications.markAllRead(customerId);
    }
    getOrders(customerId) {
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
    async getInvoicePdf(customerId, invoiceId, res) {
        const invoice = await this.prisma.invoice.findFirst({
            where: {
                id: invoiceId,
                isDeleted: false,
                order: { customerId },
            },
        });
        if (!invoice)
            throw new common_1.NotFoundException('Invoice not found');
        return this.salesService.generateInvoicePdf(invoiceId, res);
    }
};
exports.StoreService = StoreService;
exports.StoreService = StoreService = StoreService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        customers_service_1.CustomersService,
        sales_service_1.SalesService,
        notifications_service_1.NotificationsService,
        customer_notifications_service_1.CustomerNotificationsService,
        sms_service_1.SmsService,
        store_addresses_service_1.StoreAddressesService])
], StoreService);
//# sourceMappingURL=store.service.js.map