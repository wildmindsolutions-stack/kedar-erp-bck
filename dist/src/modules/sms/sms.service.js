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
var SmsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SmsService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const client_sns_1 = require("@aws-sdk/client-sns");
const phone_util_1 = require("../../common/utils/phone.util");
let SmsService = SmsService_1 = class SmsService {
    constructor(config) {
        this.config = config;
        this.logger = new common_1.Logger(SmsService_1.name);
        this.provider = (this.config.get('SMS_PROVIDER') || 'console').toLowerCase();
        this.senderId = this.config.get('SNS_SENDER_ID') || undefined;
        this.entityId = this.config.get('SNS_ENTITY_ID') || undefined;
        if (this.provider === 'sns') {
            const region = this.config.get('AWS_REGION') || 'ap-south-1';
            this.client = new client_sns_1.SNSClient({
                region,
                credentials: {
                    accessKeyId: this.config.getOrThrow('AWS_ACCESS_KEY_ID'),
                    secretAccessKey: this.config.getOrThrow('AWS_SECRET_ACCESS_KEY'),
                },
            });
        }
        else {
            this.client = null;
        }
    }
    async sendSms(phone, message, options) {
        const mobile = (0, phone_util_1.normalizePhone)(phone);
        if (!/^[6-9]\d{9}$/.test(mobile)) {
            throw new Error('Invalid mobile number for SMS');
        }
        const e164 = `+91${mobile}`;
        if (this.provider !== 'sns' || !this.client) {
            this.logger.warn(`[SMS:${this.provider}] to ${e164}: ${message}`);
            return;
        }
        const attributes = {
            'AWS.SNS.SMS.SMSType': {
                DataType: 'String',
                StringValue: 'Transactional',
            },
        };
        if (this.senderId) {
            attributes['AWS.SNS.SMS.SenderID'] = {
                DataType: 'String',
                StringValue: this.senderId,
            };
        }
        if (this.entityId && options?.templateId) {
            attributes['AWS.MM.SMS.EntityId'] = {
                DataType: 'String',
                StringValue: this.entityId,
            };
            attributes['AWS.MM.SMS.TemplateId'] = {
                DataType: 'String',
                StringValue: options.templateId,
            };
        }
        await this.client.send(new client_sns_1.PublishCommand({
            PhoneNumber: e164,
            Message: message,
            MessageAttributes: attributes,
        }));
    }
    isProdSms() {
        return this.provider === 'sns';
    }
};
exports.SmsService = SmsService;
exports.SmsService = SmsService = SmsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], SmsService);
//# sourceMappingURL=sms.service.js.map