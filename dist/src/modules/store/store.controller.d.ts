import { Response } from 'express';
import { StoreService } from './store.service';
import { StoreAddressesService } from './store-addresses.service';
import { ProductsService } from '../products/products.service';
import { StoreAddressDto, StorePlaceOrderDto, StoreRequestOtpDto, StoreVerifyOtpDto } from './store.dto';
interface FoundationRequest {
    user: {
        sub: string;
        customerId: string;
        type: string;
    };
}
export declare class StoreController {
    private storeService;
    private addressesService;
    private productsService;
    constructor(storeService: StoreService, addressesService: StoreAddressesService, productsService: ProductsService);
    findProducts(): Promise<{
        id: string;
        slug: string;
        name: string;
        category: string;
        unit: string;
        unitName: string;
        price: number;
        hsnCode: string;
        gstRate: number;
        imageUrl: string | null;
        inStock: boolean;
        stock: number;
    }[]>;
    findProduct(id: string): Promise<{
        id: string;
        slug: string;
        name: string;
        category: string;
        unit: string;
        unitName: string;
        price: number;
        hsnCode: string;
        gstRate: number;
        imageUrl: string | null;
        inStock: boolean;
        stock: number;
    }>;
    requestOtp(dto: StoreRequestOtpDto): Promise<{
        otpSent: boolean;
        alreadySent: boolean;
        expiresAt: Date | null;
        resendInSec: number;
        phoneHint: string;
    } | {
        devCode?: string | undefined;
        otpSent: boolean;
        alreadySent: boolean;
        expiresAt: Date;
        resendInSec: number;
        phoneHint: string;
    }>;
    verifyOtp(dto: StoreVerifyOtpDto): Promise<{
        needsProfile: true;
        accessToken?: undefined;
        user?: undefined;
        isNewCustomer?: undefined;
        linkedExistingCustomer?: undefined;
    } | {
        accessToken: string;
        user: {
            id: string;
            customerId: string;
            name: string;
            email: string | null;
            phone: string | null;
            city: string | null;
            state: string;
            type: "foundation";
        };
        isNewCustomer: boolean;
        linkedExistingCustomer: boolean;
        needsProfile?: undefined;
    }>;
    me(req: FoundationRequest): Promise<{
        id: string;
        customerId: string;
        name: string;
        email: string | null;
        phone: string | null;
        city: string | null;
        state: string;
        type: "foundation";
    }>;
    listAddresses(req: FoundationRequest): import(".prisma/client").Prisma.PrismaPromise<{
        id: string;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        phone: string;
        city: string;
        state: string;
        customerId: string;
        label: string;
        pincode: string;
        line1: string;
        line2: string;
        landmark: string | null;
        isDefault: boolean;
    }[]>;
    createAddress(req: FoundationRequest, dto: StoreAddressDto): Promise<{
        id: string;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        phone: string;
        city: string;
        state: string;
        customerId: string;
        label: string;
        pincode: string;
        line1: string;
        line2: string;
        landmark: string | null;
        isDefault: boolean;
    }>;
    updateAddress(req: FoundationRequest, id: string, dto: StoreAddressDto): Promise<{
        id: string;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        phone: string;
        city: string;
        state: string;
        customerId: string;
        label: string;
        pincode: string;
        line1: string;
        line2: string;
        landmark: string | null;
        isDefault: boolean;
    }>;
    removeAddress(req: FoundationRequest, id: string): Promise<{
        deleted: boolean;
    }>;
    placeOrder(req: FoundationRequest, dto: StorePlaceOrderDto): Promise<{
        awaitingStock: boolean;
        stockChecks: {
            productId: string;
            productName: string;
            unit: string;
            ordered: number;
            available: number;
            shortfall: number;
        }[];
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
    getOrders(req: FoundationRequest): Promise<{
        items: {
            qty: number;
            rate: number;
            product: {
                unit: {
                    symbol: string;
                    id: string;
                    name: string;
                    createdAt: Date;
                };
            } & {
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
            id: string;
            productId: string;
            orderId: string;
        }[];
        invoice: {
            id: string;
            invoiceNo: string;
            subtotal: number;
            cgstAmount: number;
            sgstAmount: number;
            igstAmount: number;
            gstAmount: number;
            total: number;
            issuedAt: Date;
            deliveries: {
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
            }[];
            items: {
                qty: number;
                rate: number;
                gstRate: number;
                taxable: number;
                cgst: number;
                sgst: number;
                igst: number;
                lineTotal: number;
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
                id: string;
                hsnCode: string;
                productId: string;
                invoiceId: string;
            }[];
        } | null;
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
    }[]>;
    getInvoicePdf(req: FoundationRequest, id: string, res: Response): Promise<void>;
    getNotifications(req: FoundationRequest): import(".prisma/client").Prisma.PrismaPromise<{
        id: string;
        createdAt: Date;
        refId: string | null;
        customerId: string;
        type: string;
        title: string;
        message: string;
        isRead: boolean;
    }[]>;
    getUnreadCount(req: FoundationRequest): Promise<{
        count: number;
    }>;
    markAllRead(req: FoundationRequest): import(".prisma/client").Prisma.PrismaPromise<import(".prisma/client").Prisma.BatchPayload>;
    markRead(req: FoundationRequest, id: string): import(".prisma/client").Prisma.PrismaPromise<import(".prisma/client").Prisma.BatchPayload>;
}
export {};
