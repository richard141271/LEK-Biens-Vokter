#!/usr/bin/env bash
#
# deploy.sh — Sikker deploy av Biens Vokter til staging eller prod.
#
# Sikkerhet: verifiserer at kildekoden i /opt/lek-apps/bv-<env> faktisk
# peker på den forventede committen FØR docker build starter. Dette
# forhindrer at .env-SHA og faktisk kilde-kode går fra hverandre.
#
# Bruk:
#   ./scripts/deploy.sh staging [--no-cache]
#   ./scripts/deploy.sh prod    [--no-cache]
#
# Prod krever at miljøvariabelen LEK_DEPLOY_PROD=1 er satt,
# ellers avsluttes scriptet (beskyttelse mot utilsiktet prod-deploy).
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/lek_infra}"
SSH_HOST="${SSH_HOST:-root@37.27.216.67}"

usage() {
  echo "Bruk: $0 {staging|prod} [--no-cache]"
  exit 1
}

if [ $# -lt 1 ]; then usage; fi

ENV="$1"
shift

NO_CACHE=""
for arg in "$@"; do
  case "$arg" in
    --no-cache) NO_CACHE="--no-cache" ;;
    *) echo "Ukjent argument: $arg"; usage ;;
  esac
done

case "$ENV" in
  staging)
    SERVICE="bv-staging"
    SHA_VAR="BV_STAGING_SHA"
    ;;
  prod)
    if [ "${LEK_DEPLOY_PROD:-0}" != "1" ]; then
      echo "FEIL: Prod-deploy krever LEK_DEPLOY_PROD=1."
      echo "Dette er en beskyttelse mot utilsiktet prod-deploy."
      exit 1
    fi
    SERVICE="bv-prod"
    SHA_VAR="BV_PROD_SHA"
    ;;
  *)
    echo "Feil: miljø må være 'staging' eller 'prod'."
    usage
    ;;
esac

# 1. Hent lokal HEAD-SHA (dette er sannheten vi skal deploye)
LOCAL_SHA="$(git rev-parse HEAD)"
echo "Lokal commit: $LOCAL_SHA"

# 2. Sikker deploy på serveren
echo "Deployer til $ENV ($SERVICE)..."
ssh -i "$SSH_KEY" "$SSH_HOST" bash -s -- "$SERVICE" "$SHA_VAR" "$LOCAL_SHA" "$NO_CACHE" <<'REMOTE'
set -euo pipefail

SERVICE="$1"
SHA_VAR="$2"
TARGET_SHA="$3"
NO_CACHE="${4:-}"

cd /opt/lek-apps

# 2a. Oppdater kildekoden til nøyaktig denne committen
cd "/opt/lek-apps/$SERVICE"
git fetch origin -q
git checkout "$TARGET_SHA" -q

# 2b. VERIFISER at kildekoden faktisk peker på riktig SHA
ACTUAL_SHA="$(git rev-parse HEAD)"
if [ "$ACTUAL_SHA" != "$TARGET_SHA" ]; then
  echo "FEIL: Kilde-SHA matcher ikke!"
  echo "  Forventet: $TARGET_SHA"
  echo "  Faktisk:   $ACTUAL_SHA"
  echo "Avbryter deploy."
  exit 1
fi
echo "Kilde-SHA verifisert: $ACTUAL_SHA ✓"

# 2c. Oppdater .env med riktig SHA
cd /opt/lek-apps
sed -i "s/^${SHA_VAR}=.*/${SHA_VAR}=${TARGET_SHA}/" .env
ENV_SHA="$(grep "^${SHA_VAR}=" .env | cut -d= -f2)"
if [ "$ENV_SHA" != "$TARGET_SHA" ]; then
  echo "FEIL: .env-SHA matcher ikke!"
  echo "  Forventet: $TARGET_SHA"
  echo "  Faktisk:   $ENV_SHA"
  exit 1
fi
echo ".env-SHA verifisert: $ENV_SHA ✓"

# 2d. Bygg og start
echo "Bygger $SERVICE..."
docker compose build $NO_CACHE "$SERVICE" 2>&1 | tail -3

echo "Starter $SERVICE..."
docker compose up -d "$SERVICE" 2>&1 | tail -2

echo "Deploy $SERVICE fullført."
REMOTE

echo "Deploy til $ENV fullført."
