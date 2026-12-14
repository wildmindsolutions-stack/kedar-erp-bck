import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { normalizePhone } from '../../common/utils/phone.util';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly client: SNSClient | null;
  private readonly provider: string;
  private readonly senderId?: string;

  constructor(private config: ConfigService) {
    this.provider = (this.config.get<string>('SMS_PROVIDER') || 'console').toLowerCase();
    this.senderId = this.config.get<string>('SNS_SENDER_ID') || undefined;

    if (this.provider === 'sns') {
      const region = this.config.get<string>('AWS_REGION') || 'ap-south-1';
      this.client = new SNSClient({
        region,
        credentials: {
          accessKeyId: this.config.getOrThrow<string>('AWS_ACCESS_KEY_ID'),
          secretAccessKey: this.config.getOrThrow<string>('AWS_SECRET_ACCESS_KEY'),
        },
      });
    } else {
      this.client = null;
    }
  }

  /** Sends an SMS to an Indian 10-digit mobile (E.164 +91). */
  async sendSms(phone: string, message: string): Promise<void> {
    const mobile = normalizePhone(phone);
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new Error('Invalid mobile number for SMS');
    }
    const e164 = `+91${mobile}`;

    if (this.provider !== 'sns' || !this.client) {
      this.logger.warn(`[SMS:${this.provider}] to ${e164}: ${message}`);
      return;
    }

    await this.client.send(
      new PublishCommand({
        PhoneNumber: e164,
        Message: message,
        MessageAttributes: this.senderId
          ? {
              'AWS.SNS.SMS.SenderID': {
                DataType: 'String',
                StringValue: this.senderId,
              },
              'AWS.SNS.SMS.SMSType': {
                DataType: 'String',
                StringValue: 'Transactional',
              },
            }
          : {
              'AWS.SNS.SMS.SMSType': {
                DataType: 'String',
                StringValue: 'Transactional',
              },
            },
      }),
    );
  }

  isProdSms(): boolean {
    return this.provider === 'sns';
  }
}
