# LEK-Biens Vokter — Self-host oppsett

Denne mappen inneholder alt som trengs for å kjøre **alle tre apper** (BV prod, BV staging, Rwanda) på egen server (Hetzner) — istedenfor Vercel.

## Oversikt

```
Server (37.27.216.67)
  /opt/lek-apps/
    ├── bv-prod/          ← klonet LEK-Biens-Vokter (branch: main)
    ├── bv-staging/       ← klonet LEK-Biens-Vokter (branch: staging)
    ├── rwanda-staging/   ← klonet rwanda_LEK-Biens-Vokter (branch: main)
    ├── bv-prod.env       ← hemmeligheter (IKKE i git)
    ├── bv-staging.env    ← hemmeligheter (IKKE i git)
    ├── rwanda-staging.env ← hemmeligheter (IKKE i git)
    ├── Caddyfile
    ├── docker-compose.yml
    └── scripts/
        └── backup.sh
```

## Før du begynner

1. **DNS:** Sørg for at disse A-recordsene peker til `37.27.216.67`:
   - `lekbie.no`
   - `staging.lekbie.no`
   - `rwanda-staging.lekbie.no`

> **Viktig (staging-først-regelen):** Rwanda-utgaven KJØRES KUN PÅ STAGING (`rwanda-staging.lekbie.no`) og peker mot **staging-databasen**. Den skal **aldri** legges på et prod-domene eller prod-database uten eksplisitt godkjenning.

2. **Porter åpne i brannmur:** `80`, `443`, `9443` (Portainer).

## Steg-for-steg (på serveren)

### 1. Klon repoene

```bash
mkdir -p /opt/lek-apps && cd /opt/lek-apps

git clone https://github.com/richard141271/LEK-Biens-Vokter.git bv-prod
git clone -b staging https://github.com/richard141271/LEK-Biens-Vokter.git bv-staging
git clone https://github.com/richard141271/rwanda_LEK-Biens-Vokter.git rwanda-staging
```

### 2. Kopier deploy-filene til rot

```bash
cp bv-prod/deploy/docker-compose.yml .
cp bv-prod/deploy/Caddyfile .
cp -r bv-prod/deploy/scripts .
```

### 3. Lag `.env`-filer for hver app

```bash
cp bv-prod/.env.example bv-prod.env
cp bv-prod/.env.example bv-staging.env
cp bv-prod/.env.example rwanda-staging.env
```

Rediger hver fil og fyll inn reelle verdier:

**`bv-prod.env`** — pek mot prod-database:
```
NEXT_PUBLIC_SUPABASE_URL=https://api.lekbie.no
NEXT_PUBLIC_SUPABASE_ANON_KEY=<prod-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<prod-service-key>
ROBOFLOW_INFERENCE_KEY=<din-nøkkel>
```

**`bv-staging.env`** — pek mot staging-database:
```
NEXT_PUBLIC_SUPABASE_URL=https://api-staging.lekbie.no
NEXT_PUBLIC_SUPABASE_ANON_KEY=<staging-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<staging-service-key>
ROBOFLOW_INFERENCE_KEY=<din-nøkkel>
```

**`rwanda-staging.env`** — pek mot STAGING-database med region=RW:
```
NEXT_PUBLIC_SUPABASE_URL=https://api-staging.lekbie.no
NEXT_PUBLIC_SUPABASE_ANON_KEY=<staging-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<staging-service-key>
ROBOFLOW_INFERENCE_KEY=<din-nøkkel>
NEXT_PUBLIC_APP_REGION=RW
```

### 4. Start alt

```bash
cd /opt/lek-apps
docker compose up -d --build
```

### 5. Sjekk at det virker

```bash
# Status på alle containere
docker compose ps

# Logger for en app
docker compose logs -f bv-prod

# Sjekk at domenene svarer
curl -I https://lekbie.no
curl -I https://staging.lekbie.no
curl -I https://rwanda-staging.lekbie.no
```

### 6. Portainer (dashbord)

Åpne: `https://37.27.216.67:9443`

Første gang: opprett admin-bruker. Her ser du alle containere, logger, og kan endre miljøvariabler (erstatter Vercel-dashbordet).

### 7. Backup

```bash
chmod +x /opt/lek-apps/scripts/backup.sh
/opt/lek-apps/scripts/backup.sh          # test én gang

# Legg til i cron (kjører 03:00 hver natt)
crontab -e
0 3 * * * /opt/lek-apps/scripts/backup.sh >> /var/log/lek-backup.log 2>&1
```

**Gjenopprett database:**
```bash
gunzip -c /root/lek-backups/files/db_postgres_YYYY-MM-DD_HHMM.sql.gz \
  | docker exec -i supabase-db psql -U postgres -d postgres
```

## Oppdatere en app (etter at det er deployet)

### Manuelt:
```bash
cd /opt/lek-apps/bv-prod
git pull origin main
cd /opt/lek-apps
docker compose up -d --build bv-prod
```

### Automatisk (GitHub Actions):
Hvert repo har workflows i `.github/workflows/`. Sett disse Secrets i GitHub:
- `HOST` = `37.27.216.67`
- `SSH_USER` = ditt SSH-brukernavn
- `SSH_KEY` = innholdet i din private SSH-nøkkel

Da deployes appen automatisk ved push til riktig branch.

## Overgang fra Vercel (ingen nedetid)

1. Sett opp alt ovenfor på serveren.
2. Test at alle tre domenene fungerer direkte på serveren.
3. **Når du er sikker:** bytt DNS (hvis den ikke allerede peker til serveren).
4. La Vercel-ligge i et par dager som reserve.
5. Skru av Vercel når alt er bekreftet.
