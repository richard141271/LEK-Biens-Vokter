# LEK-VarroaScan™ som modul i inspeksjonen - Product Requirements Document

## Oversikt
- **Sammendrag**: Legge til knappen «Telle midd på bunnbrett» i bikubens inspeksjon (under «Notater & Bilde»), der birøkteren tar/velger et bilde som analyseres av Torgeirs nye Roboflow-motor (`getDetector()` via `/api/vision/analyze`). Resultatet vises rett i inspeksjonen og lagres som en `varroa_observation` med full kube-kontekst.
- **Formål**: Lukke loop — innhente varroadata rett fra kube-inspeksjonen, med kontekst kjent ved fødsel, slik at det ikke trengs en separat app for å måle middtrykk.
- **Målbrukere**: Birøkter (pilot-brukere først).

## Mål
- Knapp «Telle midd på bunnbrett» synlig for pilot-brukere i inspeksjons-skjemaet.
- Bilde → `/api/vision/analyze` → visning av `{ count, countLow, countHigh, boxes, modelVersion }`.
- Resultat lagres både i inspeksjonsnotatene (menneskelig leselig) og som `varroa_observation` (strukturert, via `record_varroa_observation` RPC).
- Full kontekst: kube, bigård, geo, uke, kube-tilstand, behandlinger.
- Gammel LEK-VarroaScan™-app (`lek-varroa-scan.vercel.app`) røres ikke — den består som separat app.

## Ikke-mål
- Ikke ombygg hele Biens Vokter til Torgeirs struktur i denne omgang (refaktorering kommer seinere).
- Ikke endre den gamle `/api/varroa/infer` eller `dashboard/smittevern/varroa`-siden.
- Ikke fyll Kunnskapsbasen (Fase 2) i denne omgang.

## Bakgrunn & Kontekst
- Torgeirs motor er portert til `src/lib/vision/` (interface-first, ren TS, `Detector`-adapter, factory `getDetector()`).
- Migrasjon `94_observations_and_knowledge_base.sql` finnes: `domain_events`, `varroa_observations`, `observation_rollups`, RPC `record_varroa_observation`.
- Pilot-systemet (`PilotGate`, `PILOT_FEATURES`) gjenbrukes.
- Inspeksjonssiden (`hives/[id]/new-inspection/page.tsx`) har allerede `hive` (med `apiary_id`, `user_id`), `broodFrames`, `status`, `queenSeen`, `eggsSeen`, `temperature`, `weather`, `performedActions`, `notes`, bilder og `coordinates`.

## Funksjonelle Krav
- **FR-1**: Ny pilot-funksjon `varroa_inspection` registreres i `PILOT_FEATURES`.
- **FR-2**: Under «Notater & Bilde» vises knappen «Telle midd på bunnbrett» bare for pilot-brukere (via `PilotGate`).
- **FR-3**: Klikk på knappen lar bruker ta bilde (kamera) eller velge bilde (galleri).
- **FR-4**: Bildet normaliseres (`normalizeImage`) og sendes til `/api/vision/analyze`.
- **FR-5**: Resultatet (`count`, `countLow`, `countHigh`, `boxes`, `modelVersion`) vises i inspeksjonen med risikovurdering.
- **FR-6**: Ved lagring av inspeksjonen skrives en `varroa_observation` via `record_varroa_observation` med full kontekst.
- **FR-7**: Resultatet legges også til i inspeksjonsnotatene som tekst (for menneskelig lesbarhet i eksisterende inspeksjonsvisning).
- **FR-8**: Bruker kan annullere/fjerne en scanning før lagring.
- **FR-9**: Hvis Roboflow ikke er konfigurert (mangler API-nøkkel), vises en klar melding og ingen observasjon skrives.

## Ikke-funksjonelle Krav
- **NFR-1**: Ny kode i `src/lib/varroa/` følger Torgeirs struktur (interface-first, små filer, ren TS uten React-avhengighet, factory, typede feil).
- **NFR-2**: Ingen uendelig lasting — alle async-operasjoner avslutter i `finally`.
- **NFR-3**: Prefiks i logger: `[varroa]`.
- **NFR-4**: Offline-modus: scanning krever nett; vis melding om offline.

## Begrensninger
- **Teknisk**: Next 16, React 19, `@serwist/next` (build krever `--webpack`).
- **Avhengigheter**: `normalizeImage`, `getDetector()` (Roboflow), `record_varroa_observation` RPC, `PilotGate`.

## Forutsetninger
- Migrasjon 94 er kjørt på staging/prod (eller kjøres).
- `ROBOFLOW_API_KEY` (og evt. `ROBOFLOW_ENDPOINT`) er satt i miljø.

## Åpne spørsmål
- [ ] Skal resultat vises som bbox-overlay på bildet (fase 1 vs. senere)? → Fasit: Ja, enkel overlay i fase 1.
- [ ] Konfidens-verdi: brukes gjennomsnitt av boks-konfidens eller fast `null`? → Brukes gjennomsnitt av boksene over terskelen.

## Akseptkriterier

### AC-1: Pilot-funksjon registrert
- **Type**: `rule`
- **Gitt**: `src/lib/pilot.ts`
- **Når**: man slår opp `PILOT_FEATURES`
- **Så**: finnes en oppføring med `key: 'varroa_inspection'` og `ready: true`
- **Pass Condition**: nøkkelen finnes og er klar for pilot
- **Bevis**: `grep varroa_inspection src/lib/pilot.ts`

### AC-2: Knapp vises bare for pilot-brukere
- **Type**: `rule`
- **Gitt**: inspeksjonssiden lastes inn
- **Når**: brukeren ikke har pilot-tilgang til `varroa_inspection`
- **Så**: knappen «Telle midd på bunnbrett» vises ikke
- **Pass Condition**: `PilotGate feature="varroa_inspection"` omslutter knappen
- **Bevis**: kode gjennomgang

### AC-3: Bilde analyseres via ny motor
- **Type**: `rule`
- **Gitt**: bruker klikker «Telle midd på bunnbrett» og velger bilde
- **Når**: analysen er ferdig
- **Så**: et kall til `/api/vision/analyze` har skjedd, og `{ count, countLow, countHigh, modelVersion }` vises
- **Pass Condition**: nettverk-kall til `/api/vision/analyze` + resultat i UI
- **Bevis**: nettverk-pane + UI-sjekk

### AC-4: Observasjon lagres med kontekst
- **Type**: `rule`
- **Gitt**: en scanning er gjort og inspeksjonen lagres
- **Når**: `submitInspection` kjøres
- **Så**: `record_varroa_observation` RPC kalles med `p_hive_id`, `p_apiary_id`, `p_owner_id`, `p_method='bunnbrett'`, `p_mite_count`, `p_hive_state_snapshot`, `p_treatment_context`, `p_observed_at`
- **Pass Condition**: RPC kalles med riktige parametre
- **Bevis**: kode gjennomgang + (hvis mulig) DB-sjekk

### AC-5: Ingen uendelig lasting ved feil
- **Type**: `rule`
- **Gitt**: Roboflow svarer med feil eller timeout
- **Når**: scanning forsøkes
- **Så**: en feilmelding vises og lasting avsluttes
- **Pass Condition**: try/catch/finally rundt analysen
- **Bevis**: kode gjennomgang

### AC-6: Struktur etter Torgeirs mønster
- **Type**: `rubric`
- **Dimensjon**: ren, modular struktur i `src/lib/varroa/`
- **Skala**: 1-5
- **Anchors**: 1 = all logikk inline i page.tsx; 3 = noen uttrekking men fortsatt koblet til React; 5 = separate `types.ts`, `scanClient.ts`, `observationRecorder.ts`, `index.ts` uten React-avhengighet, med interface/factory-mønster
- **Pass Threshold**: >= 4
- **Bevis**: filstruktur gjennomgang
