# Backend deployment

**Preferred for this project:** AWS Lightsail (API + Postgres in Docker) + Vercel frontends.  
See **[deploy/AWS-LIGHTSAIL.md](deploy/AWS-LIGHTSAIL.md)** for the full step-by-step.

Quick start on a Docker host:

```bash
cp .env.production.example .env.production
# edit secrets
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
curl http://127.0.0.1:3001/api/health
```

Bootstrap first admin (from a machine that can reach the DB, or `docker compose exec api`):

```bash
BOOTSTRAP_PASSWORD='your-strong-password' node scripts/bootstrap-admin.mjs
```

---

## Legacy: Render

## Root cause of `Cannot POST /api/store/auth/login` (404)

The live API at `https://kedar-erp-bck.onrender.com` may be running an **older build** that does not include the **Store** or **Pre-booking** modules. CORS can look fine (`/api/health` responds) while `/api/store/*` and `/api/prebook/*` return 404 until you redeploy this repo.

## Fix: redeploy latest backend

### Render settings

| Setting | Value |
|---------|--------|
| **Root Directory** | `kedar-erp-bck` (monorepo) or `.` (backend-only repo) |
| **Build Command** | `npm ci && npx prisma generate && npm run build` |
| **Start Command** | `npm run start:prod` |
| **Instance** | Paid always-on (Starter or higher). Free tier sleeps and breaks pre-booking + the delivery board. |

`start:prod` runs `prisma migrate deploy` then `node dist/src/main.js`.

Do **not** set `REDIS_URL` — Redis/Bull are unused. Do **not** use `prisma db push` in production.

### Required env vars

```
DATABASE_URL=...          # Neon pooled URL (?sslmode=require)
DIRECT_URL=...            # Neon direct URL for migrations
JWT_SECRET=...            # openssl rand -hex 32  (required; no default)
JWT_EXPIRES_IN=7d
FRONTEND_URL=https://kedar-erp.vercel.app,https://kedar-foundation.vercel.app,https://www.kedarfoundation.com,https://kedarfoundation.com
COMPANY_GSTIN=...
COMPANY_NAME=Kedar Enterprise
COMPANY_STATE=Gujarat
NODE_ENV=production
```

`FRONTEND_URL` is a comma-separated list of browser origins (no trailing slashes). Include every ERP and Foundation domain (apex + www + Vercel previews you care about).

Leave `PORT` to Render. Local default is `3001`.

### After deploy — verify routes

```bash
curl https://kedar-erp-bck.onrender.com/api/health
curl https://kedar-erp-bck.onrender.com/api/store/products
curl https://kedar-erp-bck.onrender.com/api/prebook/products
```

All three should return JSON (not 404).

### Foundation + ERP sites (Vercel)

Two Vercel projects, each with Root Directory set to its folder:

```
NEXT_PUBLIC_API_URL=https://kedar-erp-bck.onrender.com/api
```

Redeploy Vercel after changing env vars (the value is baked in at build time).

### Delivery OTP (AWS SNS)

Field delivery requires a **6-digit SMS OTP** sent to the customer phone:

1. Executive taps **Out for Delivery** → OTP SMS is sent.
2. At the door, customer shares the OTP.
3. Executive enters OTP on **Mark Delivered** (Resend available).

On Lightsail / AWS set:

```
SMS_PROVIDER=sns
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
SNS_SENDER_ID=KEDAR   # sender ID registered for India (DLT), 3-6 letters
SNS_ENTITY_ID=...                  # Principal Entity ID from the DLT portal
SNS_TEMPLATE_ID_LOGIN_OTP=...      # DLT template ID of the website login OTP
SNS_TEMPLATE_ID_DELIVERY_OTP=...   # DLT template ID of the delivery OTP
```

Locally use `SMS_PROVIDER=console` — the code is logged in the API console and returned as `devCode` for testing.
`devCode` is never returned when `SMS_PROVIDER=sns` or `NODE_ENV=production`.

### Website login (mobile number + OTP)

Customers have no password. The storefront calls:

1. `POST /api/store/auth/otp/request { phone }` → SMS with a 6-digit code (valid 10 min, resend after 60s, max 5 SMS per number per hour, 5 wrong attempts).
2. `POST /api/store/auth/otp/verify { phone, otp }` → signs in an existing customer. A new number gets `{ needsProfile: true }`; the storefront then sends the same code again with `name` and `city` to create the account.

The delivery address is not asked at login. It is entered in the cart (`delivery` on `POST /api/store/orders`) or on the pre-book form.

**AWS checklist for India before going live**

- The AWS account must be out of the SMS sandbox, with a monthly SMS spend limit high enough for your volume.
- Register the company and both OTP messages on a DLT portal (TRAI), then register the sender ID with AWS.
- Set `SNS_ENTITY_ID` and the two template IDs above. The registered template text must match the message the API sends **exactly**, with the code as the variable:
  - Login: `Kedar Foundation: {#var#} is your OTP to log in. Do not share it with anyone. Valid 10 min.`
  - Delivery: see `issueDeliveryOtp` in `src/modules/prebooking/prebooking.service.ts`.
- The IAM user needs `sns:Publish`.

### Before first real orders

1. Seed at least one active **delivery area** with real pincodes (empty areas → every pincode is rejected).
2. Rotate any demo / seed passwords.
3. Confirm migrations through `20261210120000_delivery_otp` are applied (`npx prisma migrate status`).
4. For production SMS, complete SNS / India sender registration before relying on OTP delivery.

## Migrations of note

| Migration | Purpose |
|-----------|---------|
| `20260711100000_add_foundation_store` | Website login + customer notifications |
| `20261027100000_add_prebooking` | Pre-booking tables |
| `20261031100000_add_delivery_areas` | Delivery areas / supervisors |
| `20261031120000_prebooking_fulfilment` | Delivery fulfilment fields |
