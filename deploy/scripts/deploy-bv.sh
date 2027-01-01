#!/usr/bin/env bash
# deploy-bv.sh — Bygg og deploy BV prod + staging.
#
# Henter alltid den FAKTISKE git-HEAD-en til hvert repo og sender den
# som GITHUB_SHA (→ NEXT_PUBLIC_BUILD_REVISION) ved bygg.
# Slik at commit-nummeret i footeren ALLTID er riktig.
#
set -euo pipefail

cd "$(dirname "$0")/../.."

PROD_DIR="./bv-prod"
STAGING_DIR="./bv-staging"

echo "→ Henter git-HEAD fra hvert repo..."
PROD_SHA="$(cd "$PROD_DIR" && git rev-parse HEAD)"
STAGING_SHA="$(cd "$STAGING_DIR" && git rev-parse HEAD)"
echo "  prod:    $PROD_SHA"
echo "  staging: $STAGING_SHA"

# Oppdater .env slik at det også stemmer hvis noen kjører compose manuelt.
sed -i "s|^BV_PROD_SHA=.*|BV_PROD_SHA=$PROD_SHA|" .env
sed -i "s|^BV_STAGING_SHA=.*|BV_STAGING_SHA=$STAGING_SHA|" .env

echo "→ Bygger containere (med korrekt SHA)..."
BV_PROD_SHA="$PROD_SHA" BV_STAGING_SHA="$STAGING_SHA" \
  docker compose build bv-prod bv-staging

echo "→ Starter containere på nytt..."
BV_PROD_SHA="$PROD_SHA" BV_STAGING_SHA="$STAGING_SHA" \
  docker compose up -d bv-prod bv-staging

echo "✅ Ferdig. prod=$PROD_SHA staging=$STAGING_SHA"
