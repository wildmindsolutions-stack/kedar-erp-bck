export declare class StoreRequestOtpDto {
    phone: string;
}
export declare class StoreVerifyOtpDto {
    phone: string;
    otp: string;
    name?: string;
    city?: string;
    state?: string;
}
export declare class StoreOrderItemDto {
    productId: string;
    qty: number;
    rate: number;
}
export declare class StoreAddressDto {
    label?: string;
    name: string;
    phone: string;
    line1: string;
    line2: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
    isDefault?: boolean;
}
export declare class StorePlaceOrderDto {
    items: StoreOrderItemDto[];
    addressId: string;
    notes?: string;
}
