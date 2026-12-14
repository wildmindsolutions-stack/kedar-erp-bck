-- Delivery OTP verification for cash-on-delivery handoff
ALTER TABLE "pre_bookings" ADD COLUMN "delivery_otp_hash" TEXT;
ALTER TABLE "pre_bookings" ADD COLUMN "delivery_otp_expires_at" TIMESTAMP(3);
ALTER TABLE "pre_bookings" ADD COLUMN "delivery_otp_sent_at" TIMESTAMP(3);
ALTER TABLE "pre_bookings" ADD COLUMN "delivery_otp_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "pre_bookings" ADD COLUMN "delivery_verified_at" TIMESTAMP(3);
