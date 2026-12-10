# Pilot-modul + Honningbørsen slipp – Implementeringsplan

## Repository Research

### Eksisterende byggesteiner vi gjenbruker (IKKE bygge nytt)

1. **Tilgangsflagg finnes allerede** i `profiles`-tabellen (migrasjon `20260627_subscription_architecture.sql`):
   - `is_pilot_user boolean` (default `true` i dag – må snus til `false`)
   - `feature_overrides jsonb` (default `{}`) – en mapping `{ funksjonsnøkkel: true/false }`
   - `src/lib/subscriptions.ts` har allerede `getFeatureAccess(profile, feature)` og `getProfileSubscriptionState(profile)` som leser disse.

2. **E-postsystem** finnes i `src/services/mail/`:
   - Felles grensesnitt `getMailService(...).sendMail(...)`
   - Støtter Resend, Nodemailer (SMTP), og Mock-fallback
   - Allerede brukt for signeringer, gründerinvitasjoner, Mattilsynet-varsler

3. **War Room-mønsteret** for tilgang: `is_course_friend`-boks i admin → gir tilgang. Vi gjenbruker dette nøyaktige mønsteret for pilot (P-boks).

4. **Wallet/HC-økonomi**: `add_honnycoin_balance`-RPC (migrasjon 90) er atomisk men brukes IKKE av honningbørsens kjøp-flow ennå. Honningbørsen bruker read-then-update (race condition-risiko).

### Honningbørsens nåværende tilstand (fra analyse)

| Side | Ferdig | Hovedproblemer |
|------|--------|----------------|
| Markedsplass (`page.tsx`) | ~60% | Hardkodet tilgangskode (`BIE`/`1234`), mock-indekser/aktivitet, ingen paginering |
| Selg (`sell/page.tsx`) | ~75% | Motstridende min-volum (JS: 20kg, input: 1kg, DB: 1kg), demo-fallback |
| Kjøp (`[id]/page.tsx`) | ~50% | Ikke-atomær HC-betaling, falsk bankkonto + tilfeldig KID for NOK, ingen varsel til selger, RLS-sperre for listing-oppdatering |
| Videresalg (`resell/page.tsx`) | ~65% | Ikke-atomær, `resold` mangler i `transaction_status`-enum |
| Transaksjoner (`transactions/page.tsx`) | ~10% | **Fullstendig mock** – ingen Supabase-kall |

**Skjema-mismatch**: `honey_listings.currency`, `keeper_id`, `original_listing_id` og `honey_transactions.currency` finnes i `src/db/*.sql` men IKKE i `migrations/` – må migreres. `transaction_status` mangler `'resold'`.

### Brukerbeslutninger tatt

- **Per-funksjon tilgang**: ulike piloter tester ulike ting → bruker `feature_overrides`
- **Varsler når noen vil teste**: rød prikk i app (helst) + e-post til admin
- **Åpent marked for honningbørsen**: IKKE 100% åpen. Anbefalt minimum: registrering med **e-post + navn + telefon** (trenger å kontakte motpart for levering/betaling). Gjenbruker Supabase auth + profil, men non-members får bare tilgang til børsen.

---

## Files and Modules

### Nye filer
- `src/lib/pilot.ts` – ren logikk: `PILOT_FEATURES`-config, `isPilotFeatureEnabled()`, `listPilotFeatures()`, `getPilotRequests()`
- `src/components/PilotGate.tsx` – `<PilotGate feature="...">` som viser/skjuler barn
- `src/app/api/pilot/request/route.ts` – POST: bruker melder interesse for pilot (setter `pilot_requested_at`, sender e-post + oppretter varsel)
- `src/app/api/pilot/approve/route.ts` – POST: admin godkjenner (setter `is_pilot_user=true`, legger til features i `feature_overrides`)
- `src/components/PilotRequestBadge.tsx` – rød prikk-varsel i nav for admins

### Endrede filer
- `src/db/migrations/93_pilot_system_and_honey_market.sql` – DB-endringer (se under)
- `src/lib/subscriptions.ts` – utvid med pilot-funksjonalitet (eller hold pilot i `pilot.ts` og importer derfra)
- `src/app/actions/user-management.ts` – `togglePilotStatus(userId, enabled)`, `getPilotRequests()`
- `src/app/dashboard/admin/users/page.tsx` – legg til P-kolonne + [Pilottestere]-filter-fane + pilot-forespørselskø
- `src/app/settings/page.tsx` – "Vil du teste nye funksjoner før de slippes?"-seksjon
- `src/components/DesktopNav.tsx` + `BottomNav.tsx` – rød prikk-varsel for admins
- `src/app/honey-exchange/page.tsx` – erstatt hardkodet lås med `<PilotGate feature="honey_exchange">`
- `src/app/honey-exchange/[id]/page.tsx` – atomisk HC-betaling via RPC, ekte KID/konto for NOK, varsel til selger
- `src/app/honey-exchange/transactions/page.tsx` – erstatt mock med ekte Supabase-lesing
- `src/app/honey-exchange/sell/page.tsx` – fikse min-volum (1kg overalt), fjerne demo-fallback
- `src/app/honey-exchange/resell/page.tsx` – gjør atomisk (RPC), sikre `resold`-status
- `src/middleware.ts` – valgfri: beskytt `/honey-exchange` mot ikke-pilot (når den er i pilot)
- `src/app/honey-exchange/layout.tsx` (ny) – gate for pilot-tilgang på hele børsen

---

## Implementation Steps

### Fase 1: Databasen (migrasjon 93)

```sql
-- 1. Snu default på is_pilot_user til false
alter table public.profiles alter column is_pilot_user set default false;

-- 2. Legg til felt for pilot-forespørsel
alter table public.profiles add column if not exists pilot_requested_at timestamptz;
alter table public.profiles add column if not exists pilot_requested_features text[] default '{}';

-- 3. Sikre at honey_exchange-feltene finnes (migrer fra src/db/*.sql)
alter table public.honey_listings add column if not exists currency text default 'NOK';
alter table public.honey_listings add column if not exists keeper_id uuid references auth.users(id);
alter table public.honey_listings add column if not exists original_listing_id uuid references honey_listings(id);
alter table public.honey_listings add column if not exists min_purchase_kg numeric default 1;
alter table public.honey_transactions add column if not exists currency text default 'NOK';

-- 4. Legg til 'resold' i transaction_status-enum
-- (Postgres enum: CREATE TYPE ... AS ENUM kan ikke endres direkte, bruker workaround)
alter type transaction_status add value if not exists 'resold';

-- 5. Atomisk RPC for kjøp av honning med HC (erstatter read-then-update)
create or replace function buy_honey_with_hc(...) returns ...;
```

### Fase 2: Pilot-tilgangssystem

1. Lag `src/lib/pilot.ts`:
   - `PILOT_FEATURES = [{ key: 'honey_exchange', label: 'Honningbørsen', description: '...' }]`
   - `isPilotFeatureEnabled(profile, featureKey)`: sjekker `is_pilot_user && feature_overrides[featureKey] === true`
   - `getPilotAccess(profile)`: returnerer `{ isPilot, features: [...] }`
2. Lag `src/components/PilotGate.tsx`:
   - Tar `feature`, viser barn hvis tilgang, ellers viser "Krever pilottilgang"-kort
3. Koble `honey_exchange`-featureet:
   - Legg `<PilotGate feature="honey_exchange">` rundt innholdet i `honey-exchange/page.tsx`
   - (Middleware-beskyttelse er ekstra sikkerhet, men PilotGate holder for GUI)

### Fase 3: Admin – P-boks + filter + forespørselskø

1. `togglePilotStatus(userId, enabled)` i `user-management.ts`:
   - Setter `is_pilot_user`, legger til/fjerner feature-nøkler i `feature_overrides`
2. I `users/page.tsx`:
   - Legg til P-kolonne (samme mønster som V/F og K/V)
   - Legg til [Alle] [Pilottestere] [Venter] faner øverst
   - Legg til "Venter på godkjenning"-seksjon som viser brukere med `pilot_requested_at` satt
3. `getPilotRequests()` – returnerer brukere som har bedt om pilot-tilgang

### Fase 4: Selvbetjening i Innstillinger + Varsler

1. I `settings/page.tsx`:
   - Seksjon: "Vil du teste nye funksjoner før de slippes?"
   - Knapp "Meld interesse" → POST `/api/pilot/request` med valgte funksjoner
2. `api/pilot/request/route.ts`:
   - Setter `pilot_requested_at = now()`, `pilot_requested_features`
   - Oppretter et varsel (ny tabell `admin_notifications` eller bruk `mail_messages`)
   - Sender e-post til admin (Jørn) via `getMailService().sendMail(...)`
3. Rød prikk-varsel:
   - `PilotRequestBadge`-komponent i `DesktopNav`/`BottomNav` som viser rød prikk for admins når det er ubehandlede forespørsler
   - Lest-status: admin klikker prikk → markerer som sett

### Fase 5: Honningbørsen – klar for slipp

1. **`transactions/page.tsx`**: erstatt `MOCK_TRADES` med ekte `select * from honey_transactions where buyer_id = me or seller_id = me`
2. **`[id]/page.tsx` (kjøp)**:
   - Erstatt read-then-update HC-betaling med `buy_honey_with_hc`-RPC
   - For NOK: bruk ekte bankkonto (fra env) + generer ekte KID (basert på transaksjons-ID), ikke `Math.random`
   - Send e-post varsel til selger når noe kjøpes
3. **`sell/page.tsx`**: sett min-volum til 1kg overalt (JS-validering, input `min`, hjelpetekst)
4. **`resell/page.tsx`**: gjør atomisk via RPC (eller min én transaksjon), sikre `resold`-status
5. **`page.tsx` (markedsplass)**: fjern hardkodet tilgangskode, erstatt med `<PilotGate>`; gjør `MARKET_INDICES` ekte (beregnet fra listings) eller fjern dem

### Fase 6: Åpent marked – enkel registrering

1. **Registreringsflyt for non-members**:
   - Registreringsside for børsen: e-post, navn, telefon
   - Oppretter Supabase-bruker (auth) + profil med `role = 'market_visitor'` (eller lignende)
   - Bruker får tilgang til `/honey-exchange` men ikke resten av appen
2. **Tilgangsstyring**:
   - `market_visitor`-rolle kan lese/skrive i `honey_listings` og `honey_transactions`
   - Kan IKKE aksessere `/apiaries`, `/hives`, `/dashboard` (utenom børsen)
3. **Profil-felter**: legg til `phone` i `profiles` (hvis mangler)

---

## Dependencies and Considerations

- **Gjenbruk, ikke duplikat**: Bruk `is_pilot_user` + `feature_overrides` som det sanne pilot-systemet. IKKE bygg et tredje flagg-system.
- **`is_pilot_user` default**: Nå `true` (alle er pilot). Må endres til `false` – men alle eksisterende brukere har allerede `true`. Må bestemme: skal vi resette alle til `false` og la dem søke på nytt, eller la eksisterende være `true`? **Anbefaling: la eksisterende være `true` (de var "pilot" i beta), men nye brukere får `false`.** Da endrer vi bare default, ikke eksisterende rader.
- **RLS**: Må sjekke at `honey_listings`-oppdatering ved kjøp tillates av kjøper (RLS-policy). Hvis ikke, må kjøpet gå via en RPC (som `security definer`) – noe vi uansett skal gjøre for atomiskhet.
- **E-post til admin**: Hvor får vi admin-e-posten? Enten hardkodet (Jørns e-post), eller lese fra `profiles where role = 'admin'`. **Anbefaling: les alle admins' e-poster fra DB**, ikke hardkod.
- **Varsel-tabell**: Bruk `mail_messages` (eksisterer) for å lagre varsler, eller opprett `admin_notifications`. **Anbefaling: opprett enkel `admin_notifications`-tabell** for å ikke blande med brukermeldinger.
- **Kjøpsbekreftelse for NOK**: For MVP er manuell bankoverføring med ekte KID + konto akseptabelt. Full betalingsintegrasjon (Stripe) er utenfor denne planens omfang.
- **`market_visitor`-rolle**: Må legges til i `role`-checken i `subscriptions.ts` og andre steder som sjekker roller.

---

## Validation

1. `npm run lint` – ingen feil
2. `npm run build` – OK (inkl. TypeScript)
3. Manuell sjekk:
   - Admin kan huke av P-boks på bruker → bruker ser Honningbørsen
   - Bruker melder interesse → admin får rød prikk + e-post
   - Admin godkjenner → bruker får tilgang
   - Kjøp med HC: saldo oppdateres atomisk, ingen race condition
   - Transaksjoner-siden viser ekte data
   - Non-member kan registrere seg og bruke børsen men ikke resten av appen
4. `git push origin staging`

---

## Risks

- **Race condition i kjøp**: Løst ved å flytte til atomisk RPC. Risiko: RPC må testes godt.
- **RLS-blokker for kjøper som oppdaterer selgerens listing**: Løst ved at kjøpet går via `security definer`-RPC.
- **`transaction_status` enum-endring**: `alter type ... add value` kan ikke kjøres i en transaksjon i PostgreSQL < 12. Supabase kjører vanligvis PG 15+, så det skal gå. Hvis ikke, må enum omgjøres via midlertidig type.
- **Eksisterende brukere har `is_pilot_user = true`**: Hvis vi vil ha streng kontroll, må vi resette. Anbefalt: ikke resett (de var beta-brukere).
- **`market_visitor` trenger auth-oppsett**: Supabase auth-signup må tillate denne rollen. Sjekk at ingen middleware blokkerer dem fra `/honey-exchange`.
