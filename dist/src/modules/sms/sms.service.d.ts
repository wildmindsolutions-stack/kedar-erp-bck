import { ConfigService } from '@nestjs/config';
export declare class SmsService {
    private config;
    private readonly logger;
    private readonly client;
    private readonly provider;
    private readonly senderId?;
    private readonly entityId?;
    constructor(config: ConfigService);
    sendSms(phone: string, message: string, options?: {
        templateId?: string;
    }): Promise<void>;
    isProdSms(): boolean;
}
