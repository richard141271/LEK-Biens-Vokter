# Ryddingsplan — LEK-Biens Vokter™️

**Dato:** 2026-12-27
**Mål:** Fjerne teknisk gjeld, konsolidere til én sannhetskilde, og lage et stabilt grunnlag for videre bygging (kurs, gamifisering, betaling, MLM, franchise).

---

## 🔴 MÅ (blockers — må til før videre bygging)

### 1. Fjern `lek_core` — konsolider til `public` (én sannhet)

**Hvorfor:** `lek_core` var bygd for en "delt kjerne på tvers av produkter" som aldri har skjedd. I dag lever den i samme database som `public` og speiler bare kuber/bigårder med egne numre (`KUBE-<apiary>-NNN`, `sequence_no`). Dette skaper to numre på samme kube og forvirring (se BG-283/284-feilen). Mattilsynet er det eneste som bruker det, og det kan like gjerne bruke `public` direkte.

**Arbeid:**
1. **Backup** (3-2-1) før noe begynner.
2. **Mattilsynet-registeret** (`src/app/api/mattilsynet/registry/route.ts`): bytt fra `lek_core.hives` til `public.hives` + `public.apiaries`. Generer `KUBE-NNN` fra en stabil DB-sekvens (per eier) i stedet for `sequence_no`.
3. **Fjern speilingen**: slett `/api/lek-core/create-apiary` og `/api/lek-core/create-hive` routes.
4. **Fjern kolonner**: `core_hive_id` (public.hives), `core_apiary_id` (public.apiaries).
5. **Fjern lek_core-skjemaet** (migrasjon som dropper `lek_core.beekeepers/apiaries/hives/cases`).
6. **Oppdater `member_number`** i `public.profiles`: det utledes fra `lek_core.beekeepers.beekeeper_id` i dag. Erstatt med egen sekvens i `public`.
7. **Fjern migrasjonene 65–70** (de lager lek_core) — eller la dem være men legg til en "drop"-migrasjon bakerst (tryggere).

**Risiko:** Mattilsynet-registeret må fungere etter overgangen. Må testes grundig.

### 2. Nummerering av kuber og bigårder (én kilde, redigerbart)

**Hvorfor:** Nummerene genereres klient-side med `maks+1` og en bug som blander prefikser (BG/OS/LG) og teller slettede. Resultat: BG-283 for brukeren som har 2 bigårder. Brukeren ønsker også redigerbare numre.

**Arbeid:**
1. Legg til en **DB-sekvens per eier** for kuber og bigårder (f.eks. `next_hive_seq(owner_id)`-funksjon).
2. Bytt autogenerering fra klient-side (`maks+1`) til denne sekvensen.
3. **Fiks prefiksblandingen**: filtrer på riktig prefix når det telles.
4. Gjør `hive_number` og `apiary_number` **redigerbare** (klikk på tallet i headeren → modal → lagre). Sporbarheten er 100 % på `hive.id`/`apiary.id`, så redigering er trygt.
5. **Sortering**: bytt fra `hive_number`/`apiary_number` til `created_at` (eller sekvensnummeret), slik at redigerte navn ikke roterer listen.
6. **Mattilsynet**: viser fortsatt det auto-genererte `KUBE-NNN` (fra sekvensen), ikke det redigerte navnet.

### 3. Konsolider inspeksjonsmodellene (`inspections` = sannhet, `hive_logs` = aktivitet)

**Hvorfor:** To parallelle systemer:
- `InspectionModal` (dashboard) skriver KUN til `hive_logs` (JSONB-blob)
- `QuickInspectionModal` skriver KUN til `inspections`
- `new-inspection` skriver til BEGGE (ulike detaljgrader)

Konsekvens: inspeksjonshistorikken (fra `inspections`) mangler dashboard-inspeksjoner, og aktivitetsloggen mangler hurtiginspeksjoner.

**Arbeid:**
1. Gjør `inspections` til **den eneste kilden** for inspeksjonsdata.
2. Migrer `InspectionModal` til å skrive til `inspections` (ikke blob).
3. Få `QuickInspectionModal` til også å skrive en tynn `hive_logs`-oppføring (aktivitetspår, med `inspection_id`-peker).
4. Backfille eksisterende `hive_logs`-inspeksjoner (JSONB) til `inspections`.
5. Ikke skriv inspeksjonsdata i `hive_logs.data` lenger — bruk `hive_logs` kun som aktivitetslogg.

### 4. RLS på kritiske tabeller (`users`, `companies`, `stock_settings`)

**Hvorfor:** Disse tabellene har RLS **påslått men ingen policies**. Betyr at bare `service_role` kan aksessere dem. Hvis service_role-nøkkelen lekker, er all data eksponert — RLS står ikke i veien.

**Arbeid:**
- `users`: legg til SELECT-policy `auth.uid() = id` (egen rad).
- `companies`: hvis `company-by-slug` er offentlig → SELECT `USING (true)`. Ellers restriktiv.
- `stock_settings`: admin-only for write, authenticated read for `fee_rate`.
- `warroom_daily_focus`: bytt `FOR ALL USING (true)` til restriktiv (lar alle slette i dag).

---

## 🟡 BØR (viktig teknisk gjeld)

### 5. Rydde V1 stemme-system (død kode)

**Hva:** V1 (`voice-parser.ts`, `handleVoiceCommand` ~330 linjer, V1 API-ruter, V1 admin-sider) er erstattet av V2 (`src/voice2/`).

**Arbeid:**
- Slett `src/utils/voice-parser.ts`.
- Slett `handleVoiceCommand` i `new-inspection/page.tsx`.
- Migrer `WordTraining` og `SicknessRegistrationModal` til V2-motoren, så `useVoiceRecognition` (V1) kan slettes.
- Slett V1 API-ruter (`api/voice/aliases`, `api/voice/log`, admin/voice/*).
- Slett duplikat admin-sider (`admin/voice` + `dashboard/admin/voice`).
- Behold: `src/voice2/`, `api/voice2/aliases`, `api/voice/tts` (deles med V2), innstillingsfunksjonene i `voice-diagnostics.ts`.

### 6. Fjerne generell død kode

- `src/utils/print-to-pdf.ts` (erstattet av `print-system.ts`)
- `src/types/supabase.ts` (tom fil)
- `src/app/dashboard/Treningsapp` (tom fil uten type)
- `src/db/legacy/*` (12 gamle schema-filer)
- `src/db/honnycoin_schema.sql`, `mlm_schema.sql`, `honey_exchange_schema.sql`, `apply_mlm_complete.sql` (flyttes til migrations/ eller slettes)
- `.dbg/`, `.trae/rules/project_rules.md.bak`, `supabase/.temp/`

### 7. NOK-betalingsbekreftelse i Honningbørsen

**Hvorfor:** `buy_honey_nok` setter transaksjon til `pending_payment`, men det finnes **ingen måte å markere den som `paid`**. Følge: MLM-provisjon (trigger på `paid`) utløses aldri for NOK-salg. Kun HC-salg fungerer.

**Arbeid:**
- Legg til admin-side eller betalings-webhook som markerer NOK-transaksjoner som `paid`.
- (Forberedelse for fremtidig Vipps/Stripe-integrasjon.)

### 8. Franchise nettbutikk — ordre-persistering

**Hvorfor:** `shop/checkout` er simulert (`setTimeout`, ingen DB-skriving). Ingen `orders`-tabell for butikken.

**Arbeid:**
- Opprett `shop_orders`-tabell.
- Bytt ut mock-checkout med ekte lagring.
- Koble til MLM-provisjonstrigger hvis salget skal telle.

### 9. `console.log` i produksjonskode

Fjern eller erstatt med riktig logging i ~10 filer (mattilsynet.ts, OfflineContext, bbClassifier, mail-services, hives/[id], honey-exchange, network).

### 10. service_role overbruk

~100 filer bruker `createAdminClient()`. Vurder å bytte til autentisert klient der RLS-policies tillater det (f.eks. `stock_settings` read, `wallet_transactions`). Mål: redusere overflødig service_role-bruk.

---

## 🟢 BEST (idealtilstand / fremtidig forberedelse)

### 11. Database-skjema i migrations kun

Flytt `honnycoin_schema.sql`, `mlm_schema.sql`, `honey_exchange_schema.sql` inn i `migrations/` slik at `apply-migration.sh` dekker alt. Ingen skjema utenfor migrations-systemet.

### 12. Dobbelte migrasjonsnumre

Rydd opp i dobbelte numre (`60_`, `61_`, `62_`, `63_`, `81_` har hver 2–3 filer). Renummerer for klarhet.

### 13. Gamifisering-grunnlag

I dag finnes kun HonnyCoin (valuta for børs). **Mangler:** badges/achievements, XP, streaks, leaderboard, daily rewards. Dette må bygges fra bunnen. Trenger en `gamification`-modell med tabeller for achievements, user_progress, streaks.

### 14. Birøkterkurs for voksne

Eksisterer bare barnas kurs (`kids-beekeeper`) og franchise-salgsopplæring. Trenger en modulbasert kursløype for voksne med temaer, quizzes, fremdriftssporing, sertifisering.

### 15. Betalingsintegrasjon (Stripe/Vipps)

Abonnementsarkitekturen (`subscriptions.ts`, planer, feature-matrise) er klar, men ingen faktisk betaling. Trenger: Stripe eller Vipps-integrasjon, webhooks for betalingsbekreftelse, fakturering, oppgradering/nedgradering.

### 16. MLM utbetaling (payout)

Commissions-tabellen og provisjonstriggere finnes, men **ingen utbetalingsflyt**. Trenger: admin-side for godkjenning/utbetaling, transaksjonslogg, kanskje integrasjon mot lommebok eller ekstern utbetaling.

### 17. `membership_tier` håndhevelse

`membership_tier` (free/bronze/gold) er definert men håndheves ikke i payout-triggeren (kun vist i UI). Skal enten håndheves eller fjernes.

---

## Rekkefølge / faser

### Fase 1 — Backup (1 dag)
- 3-2-1 backup av database + kode.

### Fase 2 — Én sannhet (3–5 dager)
- #1 Fjern lek_core + #2 Nummerering (disse hører sammen).
- #3 Konsolider inspeksjoner.
- #4 RLS-rettelser.

### Fase 3 — Teknisk gjeld (2–3 dager)
- #5 V1 stemme-rydding.
- #6 Død kode.
- #9 console.log.

### Fase 4 — Forretningskritiske mangler (2–3 dager)
- #7 NOK-betaling honningbørs.
- #8 Franchise butikk ordre.

### Fase 5 — Fremtidig forberedelse (løpende)
- #10 service_role reduksjon.
- #11–12 DB-hygiene.
- #13–17 Nye funksjoner (gamifisering, kurs, betaling, MLM-payout).

---

## Notater

- Alt testes i **staging** først. Prod røres kun med eksplisitt "Push til prod".
- Ingen maskering av feil — rotårsaker fikses.
- Én oppgave om gangen, med plan og godkjenning før hver.
