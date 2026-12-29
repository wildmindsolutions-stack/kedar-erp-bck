import { PrismaService } from '../../prisma/prisma.service';
import { StoreAddressDto } from './store.dto';
export declare function addressStreetLine(a: {
    line1: string;
    line2: string;
    landmark?: string | null;
}): string;
export declare class StoreAddressesService {
    private prisma;
    constructor(prisma: PrismaService);
    list(customerId: string): import(".prisma/client").Prisma.PrismaPromise<{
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
    getOwned(customerId: string, id: string): Promise<{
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
    create(customerId: string, dto: StoreAddressDto): Promise<{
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
    update(customerId: string, id: string, dto: StoreAddressDto): Promise<{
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
    remove(customerId: string, id: string): Promise<{
        deleted: boolean;
    }>;
    private fields;
}
