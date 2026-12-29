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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreController = void 0;
const common_1 = require("@nestjs/common");
const store_service_1 = require("./store.service");
const store_addresses_service_1 = require("./store-addresses.service");
const products_service_1 = require("../products/products.service");
const store_dto_1 = require("./store.dto");
const foundation_auth_guard_1 = require("../../common/guards/foundation-auth.guard");
const rate_limit_guard_1 = require("../../common/guards/rate-limit.guard");
let StoreController = class StoreController {
    constructor(storeService, addressesService, productsService) {
        this.storeService = storeService;
        this.addressesService = addressesService;
        this.productsService = productsService;
    }
    findProducts() {
        return this.productsService.findStoreCatalog();
    }
    async findProduct(id) {
        const product = await this.productsService.findStoreProduct(id);
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        return product;
    }
    requestOtp(dto) {
        return this.storeService.requestLoginOtp(dto);
    }
    verifyOtp(dto) {
        return this.storeService.verifyLoginOtp(dto);
    }
    me(req) {
        return this.storeService.getProfile(req.user.sub);
    }
    listAddresses(req) {
        return this.addressesService.list(req.user.customerId);
    }
    createAddress(req, dto) {
        return this.addressesService.create(req.user.customerId, dto);
    }
    updateAddress(req, id, dto) {
        return this.addressesService.update(req.user.customerId, id, dto);
    }
    removeAddress(req, id) {
        return this.addressesService.remove(req.user.customerId, id);
    }
    placeOrder(req, dto) {
        return this.storeService.placeOrder(req.user.customerId, dto);
    }
    getOrders(req) {
        return this.storeService.getOrders(req.user.customerId);
    }
    getInvoicePdf(req, id, res) {
        return this.storeService.getInvoicePdf(req.user.customerId, id, res);
    }
    getNotifications(req) {
        return this.storeService.getNotifications(req.user.customerId);
    }
    async getUnreadCount(req) {
        const count = await this.storeService.getUnreadCount(req.user.customerId);
        return { count };
    }
    markAllRead(req) {
        return this.storeService.markAllNotificationsRead(req.user.customerId);
    }
    markRead(req, id) {
        return this.storeService.markNotificationRead(req.user.customerId, id);
    }
};
exports.StoreController = StoreController;
__decorate([
    (0, common_1.Get)('products'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "findProducts", null);
__decorate([
    (0, common_1.Get)('products/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], StoreController.prototype, "findProduct", null);
__decorate([
    (0, common_1.Post)('auth/otp/request'),
    (0, common_1.UseGuards)(rate_limit_guard_1.RateLimitGuard),
    (0, rate_limit_guard_1.RateLimit)(5),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [store_dto_1.StoreRequestOtpDto]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "requestOtp", null);
__decorate([
    (0, common_1.Post)('auth/otp/verify'),
    (0, common_1.UseGuards)(rate_limit_guard_1.RateLimitGuard),
    (0, rate_limit_guard_1.RateLimit)(10),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [store_dto_1.StoreVerifyOtpDto]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "verifyOtp", null);
__decorate([
    (0, common_1.Get)('auth/me'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "me", null);
__decorate([
    (0, common_1.Get)('addresses'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "listAddresses", null);
__decorate([
    (0, common_1.Post)('addresses'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, store_dto_1.StoreAddressDto]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "createAddress", null);
__decorate([
    (0, common_1.Patch)('addresses/:id'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, store_dto_1.StoreAddressDto]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "updateAddress", null);
__decorate([
    (0, common_1.Delete)('addresses/:id'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "removeAddress", null);
__decorate([
    (0, common_1.Post)('orders'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, store_dto_1.StorePlaceOrderDto]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "placeOrder", null);
__decorate([
    (0, common_1.Get)('orders'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "getOrders", null);
__decorate([
    (0, common_1.Get)('invoices/:id/pdf'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "getInvoicePdf", null);
__decorate([
    (0, common_1.Get)('notifications'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "getNotifications", null);
__decorate([
    (0, common_1.Get)('notifications/unread-count'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], StoreController.prototype, "getUnreadCount", null);
__decorate([
    (0, common_1.Patch)('notifications/read-all'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "markAllRead", null);
__decorate([
    (0, common_1.Patch)('notifications/:id/read'),
    (0, common_1.UseGuards)(foundation_auth_guard_1.FoundationAuthGuard),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], StoreController.prototype, "markRead", null);
exports.StoreController = StoreController = __decorate([
    (0, common_1.Controller)('store'),
    __metadata("design:paramtypes", [store_service_1.StoreService,
        store_addresses_service_1.StoreAddressesService,
        products_service_1.ProductsService])
], StoreController);
//# sourceMappingURL=store.controller.js.map