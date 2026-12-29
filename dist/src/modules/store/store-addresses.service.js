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
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreAddressesService = void 0;
exports.addressStreetLine = addressStreetLine;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma/prisma.service");
const MAX_ADDRESSES = 10;
function addressStreetLine(a) {
    return [a.line1, a.line2, a.landmark ? `Landmark: ${a.landmark}` : '']
        .map((part) => part.trim())
        .filter(Boolean)
        .join(', ');
}
let StoreAddressesService = class StoreAddressesService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    list(customerId) {
        return this.prisma.customerAddress.findMany({
            where: { customerId },
            orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
        });
    }
    async getOwned(customerId, id) {
        const address = await this.prisma.customerAddress.findFirst({
            where: { id, customerId },
        });
        if (!address)
            throw new common_1.NotFoundException('Address not found');
        return address;
    }
    async create(customerId, dto) {
        const count = await this.prisma.customerAddress.count({
            where: { customerId },
        });
        if (count >= MAX_ADDRESSES) {
            throw new common_1.BadRequestException(`You can save up to ${MAX_ADDRESSES} addresses. Please delete one you no longer use.`);
        }
        const isDefault = count === 0 || dto.isDefault === true;
        return this.prisma.$transaction(async (tx) => {
            if (isDefault) {
                await tx.customerAddress.updateMany({
                    where: { customerId, isDefault: true },
                    data: { isDefault: false },
                });
            }
            return tx.customerAddress.create({
                data: { ...this.fields(dto), customerId, isDefault },
            });
        });
    }
    async update(customerId, id, dto) {
        const existing = await this.getOwned(customerId, id);
        const isDefault = existing.isDefault || dto.isDefault === true;
        return this.prisma.$transaction(async (tx) => {
            if (isDefault && !existing.isDefault) {
                await tx.customerAddress.updateMany({
                    where: { customerId, isDefault: true },
                    data: { isDefault: false },
                });
            }
            return tx.customerAddress.update({
                where: { id },
                data: { ...this.fields(dto), isDefault },
            });
        });
    }
    async remove(customerId, id) {
        const existing = await this.getOwned(customerId, id);
        await this.prisma.$transaction(async (tx) => {
            await tx.customerAddress.delete({ where: { id } });
            if (!existing.isDefault)
                return;
            const next = await tx.customerAddress.findFirst({
                where: { customerId },
                orderBy: { updatedAt: 'desc' },
            });
            if (next) {
                await tx.customerAddress.update({
                    where: { id: next.id },
                    data: { isDefault: true },
                });
            }
        });
        return { deleted: true };
    }
    fields(dto) {
        return {
            label: dto.label ?? 'Home',
            name: dto.name,
            phone: dto.phone,
            line1: dto.line1,
            line2: dto.line2,
            landmark: dto.landmark || null,
            city: dto.city,
            state: dto.state,
            pincode: dto.pincode,
        };
    }
};
exports.StoreAddressesService = StoreAddressesService;
exports.StoreAddressesService = StoreAddressesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], StoreAddressesService);
//# sourceMappingURL=store-addresses.service.js.map