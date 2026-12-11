#!/usr/bin/env bash
# ============================================================
# backup.sh - Daglig sikkerhetskopi av LEK-Biens Vokter
#   - Database (prod + staging)
#   - Storage-bilder
# Kjøres av cron hver natt kl 03:00. Beholder 14 dager.
#
# PÅ SERVEREN:
#   chmod +x /opt/lek-apps/scripts/backup.sh
#   crontab -e
#   0 3 * * * /opt/lek-apps/scripts/backup.sh >> /var/log/lek-backup.log 2>&1
# ============================================================
set -euo pipefail

BACKUP_DIR="/root/lek-backups/files"
STAMP="$(date +%Y-%m-%d_%H%M)"
KEEP_DAYS=14

# --- Før første kjøring: bekreft navnene under ---
#   docker ps          -> finn container-navn (f.eks. supabase-db)
#   docker volume ls   -> finn storage-volum-navn
DB_CONTAINER="supabase-db"
STORAGE_VOLUME="supabase_storage-data"

mkdir -p "$BACKUP_DIR"

# 1) DATABASE: prod + staging
echo "[$(date)] Starter DB-backup..."
for DB in postgres postgres_staging; do
  docker exec "$DB_CONTAINER" pg_dump -U postgres -d "$DB" --no-owner \
    | gzip > "$BACKUP_DIR/db_${DB}_${STAMP}.sql.gz"
  echo "  -> db_${DB}_${STAMP}.sql.gz"
done

# 2) BILDER / storage
echo "[$(date)] Starter storage-backup..."
docker run --rm \
  -v "${STORAGE_VOLUME}:/data:ro" \
  -v "$BACKUP_DIR:/backup" \
  alpine tar czf "/backup/storage_${STAMP}.tar.gz" -C /data .
echo "  -> storage_${STAMP}.tar.gz"

# 3) RYDD opp - slett eldre enn KEEP_DAYS
find "$BACKUP_DIR" -type f -mtime +"$KEEP_DAYS" -delete

echo "[$(date)] Backup ferdig: $STAMP"
ls -lh "$BACKUP_DIR" | tail -n +2
