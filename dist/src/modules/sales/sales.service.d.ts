import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Response } from 'express';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomerNotificationsService } from '../customer-notifications/customer-notifications.service';
export declare class SalesService {
    private prisma;
    private config;
    private notifications;
    private customerNotifications;
    constructor(prisma: PrismaService, config: ConfigService, notifications: NotificationsService, customerNotifications: CustomerNotificationsService);
    findAll(): import(".prisma/client").Prisma.PrismaPromise<({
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
        invoice: {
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
        } | null;
        items: ({
            product: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                unitId: string;
                price: import("@prisma/client/runtime/library").Decimal;
                hsnCode: string;
                gstRate: import("@prisma/client/runtime/library").Decimal;
                imageUrl: string | null;
                description: string | null;
                packSize: string | null;
                prebookEnabled: boolean;
                lowStockThreshold: import("@prisma/client/runtime/library").Decimal;
                isDeleted: boolean;
            };
        } & {
            id: string;
            productId: string;
            orderId: string;
            qty: import("@prisma/client/runtime/library").Decimal;
            rate: import("@prisma/client/runtime/library").Decimal;
        })[];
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
    })[]>;
    findInvoices(): import(".prisma/client").Prisma.PrismaPromise<({
        items: ({
            product: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                unitId: string;
                price: import("@prisma/client/runtime/library").Decimal;
                hsnCode: string;
                gstRate: import("@prisma/client/runtime/library").Decimal;
                imageUrl: string | null;
                description: string | null;
                packSize: string | null;
                prebookEnabled: boolean;
                lowStockThreshold: import("@prisma/client/runtime/library").Decimal;
                isDeleted: boolean;
            };
        } & {
            id: string;
            hsnCode: string;
            gstRate: import("@prisma/client/runtime/library").Decimal;
            productId: string;
            qty: import("@prisma/client/runtime/library").Decimal;
            rate: import("@prisma/client/runtime/library").Decimal;
            taxable: import("@prisma/client/runtime/library").Decimal;
            cgst: import("@prisma/client/runtime/library").Decimal;
            sgst: import("@prisma/client/runtime/library").Decimal;
            igst: import("@prisma/client/runtime/library").Decimal;
            lineTotal: import("@prisma/client/runtime/library").Decimal;
            invoiceId: string;
        })[];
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
    createOrder(data: {
        customerId: string;
        orderDate: string;
        notes?: string;
        items: {
            productId: string;
            qty: number;
            rate: number;
        }[];
        createdBy?: string;
        sourceMessage?: string;
        delivery?: {
            name?: string;
            phone?: string;
            address: string;
            city: string;
            state: string;
            pincode: string;
        };
    }): Promise<{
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
        items: ({
            product: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                unitId: string;
                price: import("@prisma/client/runtime/library").Decimal;
                hsnCode: string;
                gstRate: import("@prisma/client/runtime/library").Decimal;
                imageUrl: string | null;
                description: string | null;
                packSize: string | null;
                prebookEnabled: boolean;
                lowStockThreshold: import("@prisma/client/runtime/library").Decimal;
                isDeleted: boolean;
            };
        } & {
            id: string;
            productId: string;
            orderId: string;
            qty: import("@prisma/client/runtime/library").Decimal;
            rate: import("@prisma/client/runtime/library").Decimal;
        })[];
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
    }>;
    confirmOrder(orderId: string, userId: string, options?: {
        withGst?: boolean;
        taxInclusive?: boolean;
        buyerState?: string;
        fulfilled?: boolean;
    }): Promise<{
        items: ({
            product: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                unitId: string;
                price: import("@prisma/client/runtime/library").Decimal;
                hsnCode: string;
                gstRate: import("@prisma/client/runtime/library").Decimal;
                imageUrl: string | null;
                description: string | null;
                packSize: string | null;
                prebookEnabled: boolean;
                lowStockThreshold: import("@prisma/client/runtime/library").Decimal;
                isDeleted: boolean;
            };
        } & {
            id: string;
            hsnCode: string;
            gstRate: import("@prisma/client/runtime/library").Decimal;
            productId: string;
            qty: import("@prisma/client/runtime/library").Decimal;
            rate: import("@prisma/client/runtime/library").Decimal;
            taxable: import("@prisma/client/runtime/library").Decimal;
            cgst: import("@prisma/client/runtime/library").Decimal;
            sgst: import("@prisma/client/runtime/library").Decimal;
            igst: import("@prisma/client/runtime/library").Decimal;
            lineTotal: import("@prisma/client/runtime/library").Decimal;
            invoiceId: string;
        })[];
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
    }>;
    cancelOrder(orderId: string): Promise<{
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
    }>;
    generateInvoicePdf(invoiceId: string, res: Response): Promise<void>;
}
