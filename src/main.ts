import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

function assertJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET must be set (generate with: openssl rand -hex 32)');
  }
  const weak = new Set(['kedar-erp-secret', 'change-this-secret', 'secret', 'jwt-secret']);
  if (process.env.NODE_ENV === 'production') {
    if (secret.length < 32 || weak.has(secret)) {
      throw new Error('JWT_SECRET must be a strong random value (32+ chars) in production');
    }
  }
}

async function bootstrap() {
  assertJwtSecret();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // One proxy in front (Render): req.ip is the real client, not a spoofable header
  app.set('trust proxy', 1);

  const rawOrigins =
    process.env.FRONTEND_URL ||
    'http://localhost:3000,http://localhost:3002,http://localhost:3010';
  const origins = rawOrigins.split(',').map((o) => o.trim()).filter(Boolean);

  app.enableCors({
    origin: origins.length === 1 ? origins[0] : origins,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  app.setGlobalPrefix('api');
  const port = Number(process.env.PORT || 3001);
  // Bind all interfaces so Docker / Lightsail can reach the process
  await app.listen(port, '0.0.0.0');
  console.log(`Kedar ERP API running on http://0.0.0.0:${port}`);
}
bootstrap();
