import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ProductsModule } from './modules/products/products.module';
import { CustomersModule } from './modules/customers/customers.module';
import { ManufacturingModule } from './modules/manufacturing/manufacturing.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { SalesModule } from './modules/sales/sales.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { DeliveryModule } from './modules/delivery/delivery.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { CustomerNotificationsModule } from './modules/customer-notifications/customer-notifications.module';
import { StoreModule } from './modules/store/store.module';
import { PreBookingModule } from './modules/prebooking/prebooking.module';
import { DeliveryAreasModule } from './modules/delivery-areas/delivery-areas.module';
import { SmsModule } from './modules/sms/sms.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    SmsModule,
    NotificationsModule,
    CustomerNotificationsModule,
    AuthModule,
    UsersModule,
    ProductsModule,
    CustomersModule,
    ManufacturingModule,
    InventoryModule,
    SalesModule,
    PaymentsModule,
    DeliveryModule,
    DashboardModule,
    StoreModule,
    PreBookingModule,
    DeliveryAreasModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
