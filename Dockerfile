# --- build ---
FROM node:20-bookworm-slim AS build
WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY prisma ./prisma
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src

RUN npx prisma generate && npm run build && npm prune --omit=dev

# --- runtime ---
FROM node:20-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001

RUN apt-get update -y && apt-get install -y openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY scripts/bootstrap-admin.mjs ./scripts/bootstrap-admin.mjs
COPY scripts/seed-catalog.mjs ./scripts/seed-catalog.mjs
COPY scripts/e2e-erp-flow.mjs ./scripts/e2e-erp-flow.mjs
COPY scripts/clean-production-data.mjs ./scripts/clean-production-data.mjs
COPY scripts/seed-delivery-areas.mjs ./scripts/seed-delivery-areas.mjs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3001/api/health || exit 1

# migrate then start
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]
