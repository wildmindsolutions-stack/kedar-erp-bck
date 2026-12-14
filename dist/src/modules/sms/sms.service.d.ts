import { ConfigService } from '@nestjs/config';
export declare class SmsService {
    private config;
    private readonly logger;
    private readonly client;
    private readonly provider;
    private readonly senderId?;
    constructor(config: ConfigService);
    sendSms(phone: string, message: string): Promise<void>;
    isProdSms(): boolean;
}
