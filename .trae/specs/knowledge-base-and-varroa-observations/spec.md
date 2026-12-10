# Spec: Kunnskapsdatabase + Varroa-observasjonslag + LEK-VarroaScan™ som modul

## Formål

Bygge én sannhet for birøktkunnskap og observasjoner i LEK-Biens Vokter™:

1. **Observasjonslag** — append-only, kontekst-rikt (`kube + bigård + geo + uke + kube-tilstand + behandling`), født inne i kube-inspeksjon.
2. **Kunnskapsdatabase (KB)** — kuratert kunnskap med proveniens (`myndighet | forskning | fellesskap | personlig`).
3. **Fellesskapsaggregat** — anonymisert rollup: kube → bigård → birøkter → by → kommune → fylke → land.
4. **LEK-VarroaScan™ som modul** — bilde → Roboflow → observasjon, uten egen DB/sannhet.

Hovedprinsipp: **skill observasjon (fakta), aggregat (mønster) og kunnskap (tolkning/autoritet).** De tre skal aldri blandes i ett svar.

## Grunnprinsipper

- **Én observasjon, én database, én sannhet.** Ingen API-bro mellom adskilte DB-er.
- **Append-only.** Observasjoner muteres aldri. Korreksjon = ny rad med `supersedes_id`.
- **Kontekst ved fødsel.** Observasjonen arver kube/bigård/geo fra inspeksjonskonteksten.
- **Personvern i aggregat.** `user_id`, navn, `device_info` strippes før enhver rollup. k-anonymitet: vis ikke fellesskapsstatistikk før `n >= 15`.
- **Aurora er ærlig.** Svar merker alltid kilde og skiller autoritativ KB fra fellesskapstrend.
- **Feature flags fra dag én.** Alt bak `PilotGate`/pilot-nøkler til det er godkjent.

## Plattform-oppgradering (pågående)

LEK-Biens Vokter™ oppgraderes fra Next 14/React 18/Tailwind 3 → Next 16/React 19/Tailwind 4
for å kunne gjenbruke Torgeirs (studentenes) arbeid direkte. Se `tasks.md` for fasen.

## Fase 1 — Observasjons-/hendelseslag (BYGGES FØRST)

Ny app-modul: `src/lib/observations/` (ren logikk) + `src/db/migrations/94_*.sql`.

### 1.1 Domene-hendelseslogg (generisk, gjenbrukbar)

Append-only kjerne som ALLE moduler kan skrive til (varroa, foring, høsting, behandling, skattekasse):

```
domain_events (
  id uuid pk,
  hive_id uuid null fk -> hives(id),
  apiary_id uuid null fk -> apiaries(id),
  owner_id uuid,              -- birøkter (account owner)
  actor_id uuid,              -- hvem utførte
  event_type text not null,   -- 'varroa.observation', 'feeding', 'harvest', 'treatment', 'super.added'
  payload jsonb not null,     -- hendelsesspesifikke data
  observed_at timestamptz not null,
  iso_year int not null,
  iso_week int not null,
  geo_lat numeric null,
  geo_lng numeric null,
  geo_municipality text null,
  geo_county text null,
  geo_zone text null,         -- klima/herdighetssone
  created_at timestamptz default now()
)
-- Index: (hive_id, observed_at desc), (apiary_id, iso_year, iso_week), (owner_id, event_type)
-- RLS: kun eier/medlem via account_access. Ingen update/delete-policy.
```

### 1.2 Varroa-observasjon (spesialisert, lesbar/indekserbar)

```
varroa_observations (
  id uuid pk,
  event_id uuid fk -> domain_events(id),
  hive_id uuid fk -> hives(id),
  apiary_id uuid fk -> apiaries(id),
  owner_id uuid,
  observed_by uuid,
  submission_id uuid null,    -- ref til VarroaScan-modulens jobb
  supersedes_id uuid null,    -- korreksjonskjede
  method text not null,       -- bunnbrett | alcohol_wash | sugar_roll | visual
  mite_count numeric null,    -- AI
  mite_count_manual numeric null,
  confidence numeric null,
  bees_estimate int null,     -- bistyrke (avgjørende for tolkning)
  brood_frames numeric null,  -- yngelrammer
  hive_state_snapshot jsonb,  -- tilstand ved måling
  treatment_context jsonb,    -- aktive/nylige behandlinger
  observed_at timestamptz not null,
  iso_year int not null,
  iso_week int not null,
  geo_lat numeric null,
  geo_lng numeric null,
  geo_municipality text null,
  geo_county text null,
  geo_zone text null,
  images jsonb null,
  created_at timestamptz default now()
)
```

### 1.3 Aggregerings-/rollup-modell

Én tabell for alle nivåer, oppdatert ved skriv (lavnivå) + schedulert jobb (høyere nivå):

```
observation_rollups (
  id uuid pk,
  metric text not null,        -- 'varroa.mite_count'
  scope_level text not null,   -- hive | apiary | beekeeper | municipality | county | country
  scope_key text not null,     -- id/navn/'NO'
  iso_year int not null,
  iso_week int not null,
  n int not null,              -- antall observasjoner
  mean numeric, median numeric, p25 numeric, p75 numeric, min numeric, max numeric,
  updated_at timestamptz default now(),
  unique (metric, scope_level, scope_key, iso_year, iso_week)
)
```

Regler: oppdateres via trigger for `hive`/`apiary`, via nattlig jobb for `municipality`+. k-anonymitet (`n >= 15`) håndheves ved *lesing*, ikke lagring.

### 1.4 Terskler flyttes ut av koden

De hardkodede 10/30 i `varroa/page.tsx` erstattes av KB-oppslag (se Fase 2). Ingen magiske tall i UI.

## Fase 2 — Kunnskapsdatabase

```
kb_topics (id, slug, title, category, difficulty, valid_from)
kb_entries (
  id, topic_id,
  statement text,            -- spørsmål eller påstand
  answer text, body text, media jsonb,
  evidence_level text,       -- juridisk | fagfellevurdert | erfaring | trend
  source_type text,          -- myndighet | forskning | fellesskap | personlig
  source_ref text,           -- "Mattilsynet 2025" | "n=47" | "egen bigård"
  geo_scope text,            -- nasjon | sone | lokal
  valid_from date,           -- kunnskap endres
  valid_to date null
)
kb_relations (from_entry, to_entry, relation_type)   -- avhenger av | motsier | erstatter
kb_review (entry_id, reviewed_by, status, reviewed_at)
```

- Fyll først med varroa (avgrenset, tidskritisk), Mattilsynet + forskning.
- Flytt `sykdomsveileder`-innholdet fra JSX inn i `kb_entries`.
- Aurora leser KB via søk/RAG — svarer kun fra KB + aggregat, med kildemerking.

## Fase 3 — LEK-VarroaScan™ som modul

- **Behold som motor:** `varroa-infer` med smal kontrakt: inn `{ image_urls[] }` → ut `{ boxes[], count, confidence }`. Ingen DB-skriving i VarroaScan.
- **Port til Biens Vokter:** opplasting, komprimering, bbox-overlay, manuell korrigering, admin-godkjenning (statusmaskin fra 0007).
- **Avvikle egen DB/auth** for varroa-modulen. Identitet arves fra Biens Vokter.
- **Splitt entiteter:** `submission` (bilder/jobb/admin-arbeidsflyt — maskineri) vs `observation` (målt hendelse) koblet via `submission_id`. Kun `observation` anonymiseres.
- **Nytt flyt-mønster:** Bilde tas inne i kube-inspeksjon → kontekst er kjent → observasjon skrives med full kontekst → Roboflow-kall beriker med telling.

### Vision-motor (src/lib/vision/)

Portert fra Torgeirs `src/lib/roboflow/` — ren TS, versjonsnøytral:

- `Detector`-interface: `analyze(image: Uint8Array): Promise<DetectionResult>`
- `RoboflowDetector` — vår nåværende modell
- `getDetector()` factory — styres av `DETECTOR` env-var
- `DetectionResult`: `{ count, countLow, countHigh, boxes[], modelVersion }`
- `DetectorError` med `reason: not_configured | unavailable | bad_response`

Utbyttbar: studentenes modell blir en ny `Detector`-klasse. A/B-test mulig.

## Fase 4 — Aurora

Oppgrader `aurora.ts` fra tekst-parser til «søk i KB + fellesskapsaggregat». Svar-format:

> «Mattilsynet anbefaler tiltak ved middtrykk > X (autoritativ kilde). I {sone} uke {W} behandlet {n} birøktere (fellesskapsdata). Din kube måler {verdi} med bistyrke {B} — {tolkning}.»

## Fase 5 — Kurs

Første «innholdskonsument» av KB. Bygges etter KB er fylt og Aurora fungerer.

## Fase 6 — Digital tvilling (klargjøres fra dag én)

- **Read-only projeksjon**, aldri egen sannhet. Avledes av `domain_events`.
- Datastrøm klargjøres allerede i Fase 1 (registrer første bigård/kube → hendelser).
- Visuelt lag (2D/isometrisk først) bygges kos siden. Klikk på kube → ekte data fra `varroa_observations`.
- Gamifisering: poeng KUN for verifiserbare gode handlinger (varroatest med telling, foring til rett tid, dokumentert høsting) — ikke klikk.

## Personvern & statistikk

- Aggregat stripper all PII. Aldri publiser mønster med `n < 15`.
- Aldri auto-genererte anbefalinger fra tynn fellesskapsdata — vis som «trend», ikke «du bør».
- Anbefalinger kun fra kuratert/godkjent KB.

## Rekkefølge (oppsummert)

1. Observasjons-/hendelseslag + KB-skjema (sammen)
2. Fyll KB med varroa-kunnskap
3. LEK-VarroaScan™ som loop-lukkende førstekonsument
4. Aurora
5. Kurs
6. Digital tvilling

## Åpne avklaringer

- Hvilke sone-/klima-inndelinger brukes for `geo_zone` (Halden vs. Rørås)?
- Skal gamle varroa-submissions migreres (bilder + AI-historikk) eller starte rent framover?
- Endelig terskelverdi-kilde for varroa (Mattilsynet vs. LEK-anbefaling)?
- Brukes Torgeirs modell (hvis bedre) via `DETECTOR` env eller erstattes vår direkte?
