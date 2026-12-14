# Deploy Kedar on AWS Lightsail + Vercel

Target stack for early production (1–2 ERP users):

| Piece | Host | Cost band |
|-------|------|-----------|
| Foundation site | Vercel (Hobby/free) | $0 |
| ERP staff UI | Vercel (Hobby/free) | $0 |
| Nest API + Postgres | **AWS Lightsail 2 GB** (Docker Compose) | ~$10–12/mo |
| Delivery OTP SMS | **Amazon SNS** | pay per SMS |

Total without OTP usage: about **$12–18/month**.

---

## 1. Create Lightsail instance

1. AWS Console → **Lightsail** → Create instance  
2. Platform: **Linux/Unix** · Blueprint: **OS Only → Ubuntu 22.04/24.04**  
3. Plan: **$12 (2 GB RAM)** recommended (API + Postgres together)  
4. Region: **Mumbai (ap-south-1)** if customers are in India  
5. Name: `kedar-api`  
6. Networking → open firewall ports: **22** (SSH), **80**, **443**, and **3001** (API; later you can put Nginx on 80/443 only)

Attach a **static IP** and note the public IP / hostname.

### Optional: HTTPS with Caddy

Simplest first step: call the API at `http://STATIC_IP:3001/api`.  
For production domains, put **Caddy** on 443 and proxy to `127.0.0.1:3001`.

---

## 2. Install Docker on the instance

SSH in, then:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
# log out / in
docker --version
docker compose version
```

---

## 3. Deploy the API + Postgres

On the instance:

```bash
git clone https://github.com/wildmindsolutions-stack/kedar-erp-bck.git
cd kedar-erp-bck

cp .env.production.example .env.production
nano .env.production   # set passwords, JWT_SECRET, FRONTEND_URL, SNS keys
```

Generate secrets:

```bash
openssl rand -hex 32   # JWT_SECRET
openssl rand -hex 24   # POSTGRES_PASSWORD
```

Start:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml ps
curl -s http://127.0.0.1:3001/api/health
```

Expected: `{"status":"ok",...}`

Migrations run automatically on container start (`prisma migrate deploy`).

### Create the first admin user

`prisma db seed` is **blocked in production** on purpose. Use the bootstrap script once:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec api \
  sh -c 'BOOTSTRAP_PASSWORD="YourStrongPasswordHere" node scripts/bootstrap-admin.mjs'
```

### Seed delivery areas

After you have an Owner/Admin login working, open ERP → Delivery Areas and add real pincodes **before** public pre-booking.

---

## 4. Amazon SNS (delivery OTP)

1. IAM user with permission `sns:Publish`  
2. In `.env.production`:

```env
SMS_PROVIDER=sns
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
SNS_SENDER_ID=KEDAR
```

3. For **India**, complete SNS / DLT sender registration. Until approved, set `SMS_PROVIDER=console` so OTP is logged (not for real customers).

Restart API after env changes:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

---

## 5. Deploy frontends on Vercel (free)

Create **two** Vercel projects:

### Foundation (`kedar-foundation`)
- Repo: `wildmindsolutions-stack/kedar-foundation`
- Env:

```env
NEXT_PUBLIC_API_URL=http://YOUR_STATIC_IP:3001/api
```

(Use `https://api.yourdomain.com/api` once HTTPS proxy is set.)

### ERP (`kedar-erp-fr`)
- Repo: `wildmindsolutions-stack/kedar-erp-fr`
- Same `NEXT_PUBLIC_API_URL`

Redeploy after changing env (Next bakes this in at build time).

### CORS
Set `FRONTEND_URL` on Lightsail to the exact Vercel URLs + custom domains (comma-separated, no trailing slash). Then recreate the API container.

---

## 6. Smoke checklist

```bash
curl http://YOUR_STATIC_IP:3001/api/health
curl http://YOUR_STATIC_IP:3001/api/prebook/products
curl http://YOUR_STATIC_IP:3001/api/store/products
```

Then in the browser:

1. Foundation: register / login / prebook (live prices)  
2. ERP: confirm → assign → Out for Delivery (OTP SMS) → Mark Delivered with OTP  
3. Confirm CORS has no console errors  

---

## 7. Backups (required)

Postgres data is in Docker volume `kedar_pgdata`.

Weekly minimum:

```bash
docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U kedar kedar_erp | gzip > backup-$(date +%F).sql.gz
```

Also enable **Lightsail automatic snapshots** of the instance.

---

## 8. Updates

```bash
cd kedar-erp-bck
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

---

## Cost reminder

| Item | ~USD/mo |
|------|---------|
| Lightsail 2 GB | 10–12 |
| Snapshots | 1–3 |
| Domain | ~1 |
| Vercel Hobby | 0 |
| SNS OTP | usage |
| **Total** | **~12–18** |
