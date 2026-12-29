import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomerNotificationsService } from '../customer-notifications/customer-notifications.service';
export declare class DeliveryService {
    private prisma;
    private notifications;
    private customerNotifications;
    constructor(prisma: PrismaService, notifications: NotificationsService, customerNotifications: CustomerNotificationsService);
    getAvailableInvoices(): Promise<({
        order: {
            customer: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                email: string | null;
                isDeleted: boolean;
                gstin: string | null;
                phone: string | null;
                address: string | null;
                city: string | null;
                state: string;
                creditLimit: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            notes: string | null;
            createdBy: string | null;
            customerId: string;
            status: import(".prisma/client").$Enums.OrderStatus;
            orderDate: Date;
            deliveryName: string | null;
            deliveryPhone: string | null;
            deliveryAddress: string | null;
            deliveryCity: string | null;
            deliveryState: string | null;
            deliveryPincode: string | null;
        };
    } & {
        id: string;
        createdAt: Date;
        isDeleted: boolean;
        financialYear: string;
        status: import(".prisma/client").$Enums.InvoiceStatus;
        orderId: string;
        invoiceNo: string;
        withGst: boolean;
        subtotal: import("@prisma/client/runtime/library").Decimal;
        cgstAmount: import("@prisma/client/runtime/library").Decimal;
        sgstAmount: import("@prisma/client/runtime/library").Decimal;
        igstAmount: import("@prisma/client/runtime/library").Decimal;
        gstAmount: import("@prisma/client/runtime/library").Decimal;
        total: import("@prisma/client/runtime/library").Decimal;
        sellerGstin: string;
        buyerGstin: string | null;
        issuedAt: Date;
    })[]>;
    findAll(): import(".prisma/client").Prisma.PrismaPromise<({
        invoice: {
            order: {
                customer: {
                    id: string;
                    name: string;
                    isActive: boolean;
                    createdAt: Date;
                    updatedAt: Date;
                    email: string | null;
                    isDeleted: boolean;
                    gstin: string | null;
                    phone: string | null;
                    address: string | null;
                    city: string | null;
                    state: string;
                    creditLimit: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                notes: string | null;
                createdBy: string | null;
                customerId: string;
                status: import(".prisma/client").$Enums.OrderStatus;
                orderDate: Date;
                deliveryName: string | null;
                deliveryPhone: string | null;
                deliveryAddress: string | null;
                deliveryCity: string | null;
                deliveryState: string | null;
                deliveryPincode: string | null;
            };
        } & {
            id: string;
            createdAt: Date;
            isDeleted: boolean;
            financialYear: string;
            status: import(".prisma/client").$Enums.InvoiceStatus;
            orderId: string;
            invoiceNo: string;
            withGst: boolean;
            subtotal: import("@prisma/client/runtime/library").Decimal;
            cgstAmount: import("@prisma/client/runtime/library").Decimal;
            sgstAmount: import("@prisma/client/runtime/library").Decimal;
            igstAmount: import("@prisma/client/runtime/library").Decimal;
            gstAmount: import("@prisma/client/runtime/library").Decimal;
            total: import("@prisma/client/runtime/library").Decimal;
            sellerGstin: string;
            buyerGstin: string | null;
            issuedAt: Date;
        };
    } & {
        id: string;
        createdAt: Date;
        notes: string | null;
        status: import(".prisma/client").$Enums.DeliveryStatus;
        invoiceId: string;
        deliveredAt: Date | null;
        challanNo: string;
        vehicle: string | null;
        driverName: string | null;
        dispatchedAt: Date | null;
    })[]>;
    create(data: {
        invoiceId: string;
        vehicle?: string;
        driverName?: string;
        notes?: string;
        createdBy?: string;
    }): Promise<{
        invoice: {
            order: {
                customer: {
                    id: string;
                    name: string;
                    isActive: boolean;
                    createdAt: Date;
                    updatedAt: Date;
                    email: string | null;
                    isDeleted: boolean;
                    gstin: string | null;
                    phone: string | null;
                    address: string | null;
                    city: string | null;
                    state: string;
                    creditLimit: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                notes: string | null;
                createdBy: string | null;
                customerId: string;
                status: import(".prisma/client").$Enums.OrderStatus;
                orderDate: Date;
                deliveryName: string | null;
                deliveryPhone: string | null;
                deliveryAddress: string | null;
                deliveryCity: string | null;
                deliveryState: string | null;
                deliveryPincode: string | null;
            };
        } & {
            id: string;
            createdAt: Date;
            isDeleted: boolean;
            financialYear: string;
            status: import(".prisma/client").$Enums.InvoiceStatus;
            orderId: string;
            invoiceNo: string;
            withGst: boolean;
            subtotal: import("@prisma/client/runtime/library").Decimal;
            cgstAmount: import("@prisma/client/runtime/library").Decimal;
            sgstAmount: import("@prisma/client/runtime/library").Decimal;
            igstAmount: import("@prisma/client/runtime/library").Decimal;
            gstAmount: import("@prisma/client/runtime/library").Decimal;
            total: import("@prisma/client/runtime/library").Decimal;
            sellerGstin: string;
            buyerGstin: string | null;
            issuedAt: Date;
        };
    } & {
        id: string;
        createdAt: Date;
        notes: string | null;
        status: import(".prisma/client").$Enums.DeliveryStatus;
        invoiceId: string;
        deliveredAt: Date | null;
        challanNo: string;
        vehicle: string | null;
        driverName: string | null;
        dispatchedAt: Date | null;
    }>;
    dispatch(id: string, data: {
        vehicle?: string;
        driverName?: string;
        actorId?: string;
    }): Promise<{
        invoice: {
            order: {
                customer: {
                    id: string;
                    name: string;
                    isActive: boolean;
                    createdAt: Date;
                    updatedAt: Date;
                    email: string | null;
                    isDeleted: boolean;
                    gstin: string | null;
                    phone: string | null;
                    address: string | null;
                    city: string | null;
                    state: string;
                    creditLimit: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                notes: string | null;
                createdBy: string | null;
                customerId: string;
                status: import(".prisma/client").$Enums.OrderStatus;
                orderDate: Date;
                deliveryName: string | null;
                deliveryPhone: string | null;
                deliveryAddress: string | null;
                deliveryCity: string | null;
                deliveryState: string | null;
                deliveryPincode: string | null;
            };
        } & {
            id: string;
            createdAt: Date;
            isDeleted: boolean;
            financialYear: string;
            status: import(".prisma/client").$Enums.InvoiceStatus;
            orderId: string;
            invoiceNo: string;
            withGst: boolean;
            subtotal: import("@prisma/client/runtime/library").Decimal;
            cgstAmount: import("@prisma/client/runtime/library").Decimal;
            sgstAmount: import("@prisma/client/runtime/library").Decimal;
            igstAmount: import("@prisma/client/runtime/library").Decimal;
            gstAmount: import("@prisma/client/runtime/library").Decimal;
            total: import("@prisma/client/runtime/library").Decimal;
            sellerGstin: string;
            buyerGstin: string | null;
            issuedAt: Date;
        };
    } & {
        id: string;
        createdAt: Date;
        notes: string | null;
        status: import(".prisma/client").$Enums.DeliveryStatus;
        invoiceId: string;
        deliveredAt: Date | null;
        challanNo: string;
        vehicle: string | null;
        driverName: string | null;
        dispatchedAt: Date | null;
    }>;
    markDelivered(id: string, actorId?: string): Promise<{
        invoice: {
            order: {
                customer: {
                    id: string;
                    name: string;
                    isActive: boolean;
                    createdAt: Date;
                    updatedAt: Date;
                    email: string | null;
                    isDeleted: boolean;
                    gstin: string | null;
                    phone: string | null;
                    address: string | null;
                    city: string | null;
                    state: string;
                    creditLimit: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                notes: string | null;
                createdBy: string | null;
                customerId: string;
                status: import(".prisma/client").$Enums.OrderStatus;
                orderDate: Date;
                deliveryName: string | null;
                deliveryPhone: string | null;
                deliveryAddress: string | null;
                deliveryCity: string | null;
                deliveryState: string | null;
                deliveryPincode: string | null;
            };
        } & {
            id: string;
            createdAt: Date;
            isDeleted: boolean;
            financialYear: string;
            status: import(".prisma/client").$Enums.InvoiceStatus;
            orderId: string;
            invoiceNo: string;
            withGst: boolean;
            subtotal: import("@prisma/client/runtime/library").Decimal;
            cgstAmount: import("@prisma/client/runtime/library").Decimal;
            sgstAmount: import("@prisma/client/runtime/library").Decimal;
            igstAmount: import("@prisma/client/runtime/library").Decimal;
            gstAmount: import("@prisma/client/runtime/library").Decimal;
            total: import("@prisma/client/runtime/library").Decimal;
            sellerGstin: string;
            buyerGstin: string | null;
            issuedAt: Date;
        };
    } & {
        id: string;
        createdAt: Date;
        notes: string | null;
        status: import(".prisma/client").$Enums.DeliveryStatus;
        invoiceId: string;
        deliveredAt: Date | null;
        challanNo: string;
        vehicle: string | null;
        driverName: string | null;
        dispatchedAt: Date | null;
    }>;
}
