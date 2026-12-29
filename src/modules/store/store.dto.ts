import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { normalizePhone } from '../../common/utils/phone.util';
import { INDIAN_STATES } from '../../common/constants/indian-states';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const toPhone = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? normalizePhone(value) : value;

const blankToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : trim({ value });

/** Step 1 of website login: send a one-time code to this mobile. */
export class StoreRequestOtpDto {
  @Transform(toPhone)
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Please enter a valid 10-digit mobile number',
  })
  phone: string;
}

/**
 * Step 2 of website login. Name and city are only needed the first time a
 * mobile number is seen (new customer); they are ignored for existing customers.
 */
export class StoreVerifyOtpDto {
  @Transform(toPhone)
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Please enter a valid 10-digit mobile number',
  })
  phone: string;

  @Transform(trim)
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit OTP sent to your mobile' })
  otp: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @Length(2, 80, { message: 'Please enter your full name' })
  name?: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @Length(2, 60, { message: 'Please enter your city' })
  city?: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsIn(INDIAN_STATES, { message: 'Please select your state' })
  state?: string;
}

export class StoreOrderItemDto {
  @IsString()
  @IsNotEmpty()
  productId: string;

  @IsNumber()
  qty: number;

  @IsNumber()
  rate: number;
}

/** A delivery address the customer saves: everything the delivery person needs. */
export class StoreAddressDto {
  @IsOptional()
  @IsIn(['Home', 'Work', 'Other'], {
    message: 'Please choose Home, Work or Other',
  })
  label?: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80, { message: "Please enter the receiver's full name" })
  name: string;

  @Transform(toPhone)
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Please enter a valid 10-digit mobile number for delivery',
  })
  phone: string;

  @Transform(trim)
  @IsString()
  @Length(3, 120, {
    message: 'Please enter the house / flat number and building name',
  })
  line1: string;

  @Transform(trim)
  @IsString()
  @Length(3, 120, { message: 'Please enter the street, area or village' })
  line2: string;

  @Transform(blankToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  landmark?: string;

  @Transform(trim)
  @IsString()
  @Length(2, 60, { message: 'Please enter your city' })
  city: string;

  @Transform(trim)
  @IsIn(INDIAN_STATES, { message: 'Please select your state' })
  state: string;

  @Transform(trim)
  @Matches(/^[1-9]\d{5}$/, { message: 'Please enter a valid 6-digit pincode' })
  pincode: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class StorePlaceOrderDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StoreOrderItemDto)
  items: StoreOrderItemDto[];

  /** One of the customer's saved addresses; the order keeps its own copy of it */
  @IsString()
  @IsNotEmpty({ message: 'Please choose a delivery address' })
  addressId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
