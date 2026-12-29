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
exports.StorePlaceOrderDto = exports.StoreAddressDto = exports.StoreOrderItemDto = exports.StoreVerifyOtpDto = exports.StoreRequestOtpDto = void 0;
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const phone_util_1 = require("../../common/utils/phone.util");
const indian_states_1 = require("../../common/constants/indian-states");
const trim = ({ value }) => typeof value === 'string' ? value.trim() : value;
const toPhone = ({ value }) => typeof value === 'string' ? (0, phone_util_1.normalizePhone)(value) : value;
const blankToUndefined = ({ value }) => typeof value === 'string' && value.trim() === ''
    ? undefined
    : trim({ value });
class StoreRequestOtpDto {
}
exports.StoreRequestOtpDto = StoreRequestOtpDto;
__decorate([
    (0, class_transformer_1.Transform)(toPhone),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[6-9]\d{9}$/, {
        message: 'Please enter a valid 10-digit mobile number',
    }),
    __metadata("design:type", String)
], StoreRequestOtpDto.prototype, "phone", void 0);
class StoreVerifyOtpDto {
}
exports.StoreVerifyOtpDto = StoreVerifyOtpDto;
__decorate([
    (0, class_transformer_1.Transform)(toPhone),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[6-9]\d{9}$/, {
        message: 'Please enter a valid 10-digit mobile number',
    }),
    __metadata("design:type", String)
], StoreVerifyOtpDto.prototype, "phone", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{6}$/, { message: 'Enter the 6-digit OTP sent to your mobile' }),
    __metadata("design:type", String)
], StoreVerifyOtpDto.prototype, "otp", void 0);
__decorate([
    (0, class_transformer_1.Transform)(blankToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 80, { message: 'Please enter your full name' }),
    __metadata("design:type", String)
], StoreVerifyOtpDto.prototype, "name", void 0);
__decorate([
    (0, class_transformer_1.Transform)(blankToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 60, { message: 'Please enter your city' }),
    __metadata("design:type", String)
], StoreVerifyOtpDto.prototype, "city", void 0);
__decorate([
    (0, class_transformer_1.Transform)(blankToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(indian_states_1.INDIAN_STATES, { message: 'Please select your state' }),
    __metadata("design:type", String)
], StoreVerifyOtpDto.prototype, "state", void 0);
class StoreOrderItemDto {
}
exports.StoreOrderItemDto = StoreOrderItemDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], StoreOrderItemDto.prototype, "productId", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], StoreOrderItemDto.prototype, "qty", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], StoreOrderItemDto.prototype, "rate", void 0);
class StoreAddressDto {
}
exports.StoreAddressDto = StoreAddressDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['Home', 'Work', 'Other'], {
        message: 'Please choose Home, Work or Other',
    }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "label", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 80, { message: "Please enter the receiver's full name" }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "name", void 0);
__decorate([
    (0, class_transformer_1.Transform)(toPhone),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[6-9]\d{9}$/, {
        message: 'Please enter a valid 10-digit mobile number for delivery',
    }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "phone", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 120, {
        message: 'Please enter the house / flat number and building name',
    }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "line1", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 120, { message: 'Please enter the street, area or village' }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "line2", void 0);
__decorate([
    (0, class_transformer_1.Transform)(blankToUndefined),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "landmark", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 60, { message: 'Please enter your city' }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "city", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsIn)(indian_states_1.INDIAN_STATES, { message: 'Please select your state' }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "state", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.Matches)(/^[1-9]\d{5}$/, { message: 'Please enter a valid 6-digit pincode' }),
    __metadata("design:type", String)
], StoreAddressDto.prototype, "pincode", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], StoreAddressDto.prototype, "isDefault", void 0);
class StorePlaceOrderDto {
}
exports.StorePlaceOrderDto = StorePlaceOrderDto;
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => StoreOrderItemDto),
    __metadata("design:type", Array)
], StorePlaceOrderDto.prototype, "items", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)({ message: 'Please choose a delivery address' }),
    __metadata("design:type", String)
], StorePlaceOrderDto.prototype, "addressId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], StorePlaceOrderDto.prototype, "notes", void 0);
//# sourceMappingURL=store.dto.js.map