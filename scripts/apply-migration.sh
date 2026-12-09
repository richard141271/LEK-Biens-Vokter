#!/usr/bin/env bash
#
# apply-migration.sh — kjør én (eller alle) SQL-migrasjon(er) mot staging eller prod,
# med sporing i tabellen public.schema_migrations.
#
# Allerede kjørte migrasjoner hoppes over (idempotent).
#
# Bruk:
#   ./scripts/apply-migration.sh staging 90_add_honnycoin_balance_rpc.sql
#   ./scripts/apply-migration.sh prod    90_add_honnycoin_balance_rpc.sql
#   ./scripts/apply-migration.sh staging --all          # kjør alle ubrukte
#
# Krever SSH-tilgang til serveren (se SSH_KEY / SSH_HOST nedenfor).
set -euo pipefail

# ── Konfigurasjon ──────────────────────────────────────────────
SSH_KEY="${SSH_KEY:-$HOME/.ssh/lek_infra}"
SSH_HOST="${SSH_HOST:-root@37.27.216.67}"
MIGRATIONS_DIR="$(cd "$(dirname "$0")/../src/db/migrations" && pwd)"

# Docker-container navn per miljø
STAGING_DB_CONTAINER="supabase-db"
PROD_DB_CONTAINER="lek-biens-prod-db-1"

usage() {
  echo "Bruk: $0 {staging|prod} <migrasjonsfil.sql | --all>"
  exit 1
}

if [ $# -lt 2 ]; then usage; fi

ENV="$1"
TARGET="$2"

case "$ENV" in
  staging) DB_CONTAINER="$STAGING_DB_CONTAINER" ;;
  prod)    DB_CONTAINER="$PROD_DB_CONTAINER" ;;
  *) echo "Feil: miljø må være 'staging' eller 'prod'."; usage ;;
esac

if [ ! -f "$SSH_KEY" ]; then
  echo "Feil: SSH-nøkkel finnes ikke: $SSH_KEY"
  exit 1
fi

# Kjør en SQL-setning mot DB via SSH + docker psql.
psql_run() {
  local sql="$1"
  ssh -i "$SSH_KEY" "$SSH_HOST" \
    "docker exec $DB_CONTAINER psql -U postgres -d postgres -tAc \"$sql\""
}

# Sjekk om en migrasjon allerede er kjørt.
is_applied() {
  local version="$1"
  local result
  result="$(psql_run "SELECT count(*) FROM public.schema_migrations WHERE version = '$version';")"
  [ "$result" = "1" ]
}

# Marker en migrasjon som kjørt.
mark_applied() {
  local version="$1"
  psql_run "INSERT INTO public.schema_migrations (version) VALUES ('$version') ON CONFLICT (version) DO NOTHING;" >/dev/null
}

# Kjør én migrasjonsfil hvis den ikke allerede er brukt.
apply_one() {
  local file="$1"
  local version
  version="$(basename "$file")"

  if is_applied "$version"; then
    echo "  [SKIP] $version (allerede brukt)"
    return 0
  fi

  echo "  [RUN]  $version"
  # Kopier fil til serveren og kjør den.
  scp -q -i "$SSH_KEY" "$file" "$SSH_HOST:/tmp/migration_$version"
  if ssh -i "$SSH_KEY" "$SSH_HOST" \
    "docker cp /tmp/migration_$version $DB_CONTAINER:/tmp/migration_$version && \
     docker exec $DB_CONTAINER psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/migration_$version"; then
    mark_applied "$version"
    echo "  [OK]   $version"
  else
    echo "  [FAIL] $version"
    return 1
  fi
}

echo "Miljø: $ENV (container: $DB_CONTAINER)"

if [ "$TARGET" = "--all" ]; then
  # Sørg for at tracking-tabellen finnes først.
  if [ -f "$MIGRATIONS_DIR/92_create_schema_migrations_table.sql" ]; then
    apply_one "$MIGRATIONS_DIR/92_create_schema_migrations_table.sql"
  fi
  # Kjør alle migrasjoner i rekkefølge (sortert på filnavn).
  for file in $(ls "$MIGRATIONS_DIR"/*.sql | sort); do
    apply_one "$file"
  done
else
  file="$MIGRATIONS_DIR/$TARGET"
  if [ ! -f "$file" ]; then
    echo "Feil: finner ikke migrasjonen: $file"
    exit 1
  fi
  apply_one "$file"
fi

echo "Ferdig."
