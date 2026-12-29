import {
  Controller,
  Delete,
  Get,
  Post,
  Body,
  UseGuards,
  Req,
  Param,
  NotFoundException,
  Patch,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { StoreService } from './store.service';
import { StoreAddressesService } from './store-addresses.service';
import { ProductsService } from '../products/products.service';
import {
  StoreAddressDto,
  StorePlaceOrderDto,
  StoreRequestOtpDto,
  StoreVerifyOtpDto,
} from './store.dto';
import { FoundationAuthGuard } from '../../common/guards/foundation-auth.guard';
import {
  RateLimit,
  RateLimitGuard,
} from '../../common/guards/rate-limit.guard';

interface FoundationRequest {
  user: { sub: string; customerId: string; type: string };
}

/** Public catalogue + foundation customer auth & orders. */
@Controller('store')
export class StoreController {
  constructor(
    private storeService: StoreService,
    private addressesService: StoreAddressesService,
    private productsService: ProductsService,
  ) {}

  @Get('products')
  findProducts() {
    return this.productsService.findStoreCatalog();
  }

  @Get('products/:id')
  async findProduct(@Param('id') id: string) {
    const product = await this.productsService.findStoreProduct(id);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  /** Website login is by mobile number and a one-time SMS code; there are no passwords. */
  @Post('auth/otp/request')
  @UseGuards(RateLimitGuard)
  @RateLimit(5)
  requestOtp(@Body() dto: StoreRequestOtpDto) {
    return this.storeService.requestLoginOtp(dto);
  }

  @Post('auth/otp/verify')
  @UseGuards(RateLimitGuard)
  @RateLimit(10)
  verifyOtp(@Body() dto: StoreVerifyOtpDto) {
    return this.storeService.verifyLoginOtp(dto);
  }

  @Get('auth/me')
  @UseGuards(FoundationAuthGuard)
  me(@Req() req: FoundationRequest) {
    return this.storeService.getProfile(req.user.sub);
  }

  /** The customer's saved delivery addresses (their own only). */
  @Get('addresses')
  @UseGuards(FoundationAuthGuard)
  listAddresses(@Req() req: FoundationRequest) {
    return this.addressesService.list(req.user.customerId);
  }

  @Post('addresses')
  @UseGuards(FoundationAuthGuard)
  createAddress(@Req() req: FoundationRequest, @Body() dto: StoreAddressDto) {
    return this.addressesService.create(req.user.customerId, dto);
  }

  @Patch('addresses/:id')
  @UseGuards(FoundationAuthGuard)
  updateAddress(
    @Req() req: FoundationRequest,
    @Param('id') id: string,
    @Body() dto: StoreAddressDto,
  ) {
    return this.addressesService.update(req.user.customerId, id, dto);
  }

  @Delete('addresses/:id')
  @UseGuards(FoundationAuthGuard)
  removeAddress(@Req() req: FoundationRequest, @Param('id') id: string) {
    return this.addressesService.remove(req.user.customerId, id);
  }

  @Post('orders')
  @UseGuards(FoundationAuthGuard)
  placeOrder(@Req() req: FoundationRequest, @Body() dto: StorePlaceOrderDto) {
    return this.storeService.placeOrder(req.user.customerId, dto);
  }

  @Get('orders')
  @UseGuards(FoundationAuthGuard)
  getOrders(@Req() req: FoundationRequest) {
    return this.storeService.getOrders(req.user.customerId);
  }

  @Get('invoices/:id/pdf')
  @UseGuards(FoundationAuthGuard)
  getInvoicePdf(
    @Req() req: FoundationRequest,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    return this.storeService.getInvoicePdf(req.user.customerId, id, res);
  }

  @Get('notifications')
  @UseGuards(FoundationAuthGuard)
  getNotifications(@Req() req: FoundationRequest) {
    return this.storeService.getNotifications(req.user.customerId);
  }

  @Get('notifications/unread-count')
  @UseGuards(FoundationAuthGuard)
  async getUnreadCount(@Req() req: FoundationRequest) {
    const count = await this.storeService.getUnreadCount(req.user.customerId);
    return { count };
  }

  @Patch('notifications/read-all')
  @UseGuards(FoundationAuthGuard)
  markAllRead(@Req() req: FoundationRequest) {
    return this.storeService.markAllNotificationsRead(req.user.customerId);
  }

  @Patch('notifications/:id/read')
  @UseGuards(FoundationAuthGuard)
  markRead(@Req() req: FoundationRequest, @Param('id') id: string) {
    return this.storeService.markNotificationRead(req.user.customerId, id);
  }
}
