#!/usr/bin/env bash
# Daily Postgres backup for Kedar ERP on Lightsail.
# Keeps the last 14 dumps in ~/backups
set -euo pipefail

ROOT="${ROOT:-$HOME/kedar-erp-bck}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
KEEP="${KEEP:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/kedar-erp-$STAMP.dump"

mkdir -p "$BACKUP_DIR"
cd "$ROOT"

docker compose -f docker-compose.prod.yml --env-file .env.production exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "$OUT"

# Drop oldest dumps beyond KEEP
ls -1t "$BACKUP_DIR"/kedar-erp-*.dump 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f

echo "Backup OK: $OUT ($(du -h "$OUT" | cut -f1))"
