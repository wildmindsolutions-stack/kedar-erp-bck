import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StoreAddressDto } from './store.dto';

/** A customer rarely needs more than a few places; the cap stops the list being abused. */
const MAX_ADDRESSES = 10;

/** Street part of a saved address as one line, the way it is copied onto an order. */
export function addressStreetLine(a: {
  line1: string;
  line2: string;
  landmark?: string | null;
}) {
  return [a.line1, a.line2, a.landmark ? `Landmark: ${a.landmark}` : '']
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

/** The saved delivery addresses of a website customer. */
@Injectable()
export class StoreAddressesService {
  constructor(private prisma: PrismaService) {}

  list(customerId: string) {
    return this.prisma.customerAddress.findMany({
      where: { customerId },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    });
  }

  /** The address, only if it belongs to this customer. */
  async getOwned(customerId: string, id: string) {
    const address = await this.prisma.customerAddress.findFirst({
      where: { id, customerId },
    });
    if (!address) throw new NotFoundException('Address not found');
    return address;
  }

  async create(customerId: string, dto: StoreAddressDto) {
    const count = await this.prisma.customerAddress.count({
      where: { customerId },
    });
    if (count >= MAX_ADDRESSES) {
      throw new BadRequestException(
        `You can save up to ${MAX_ADDRESSES} addresses. Please delete one you no longer use.`,
      );
    }
    // The first address is the default; later ones only when asked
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

  async update(customerId: string, id: string, dto: StoreAddressDto) {
    const existing = await this.getOwned(customerId, id);
    // There is always one default, so it can be moved but not switched off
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

  async remove(customerId: string, id: string) {
    const existing = await this.getOwned(customerId, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.customerAddress.delete({ where: { id } });
      if (!existing.isDefault) return;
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

  private fields(dto: StoreAddressDto) {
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
}
