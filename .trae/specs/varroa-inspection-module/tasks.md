# LEK-VarroaScan™ som modul i inspeksjonen - Implementeringsplan

## Task 1: Registrer pilot-funksjonen
- **Status**: `completed`
- **Completion Evidence**: `varroa_inspection` lagt til i `PILOT_FEATURES` med `ready: true` i `src/lib/pilot.ts`.
- **Priority**: high
- **Depends On**: None
- **Description**:
  - Legg til `varroa_inspection` i `PILOT_FEATURES` i `src/lib/pilot.ts` med `ready: true`.
- **Acceptance Criteria Addressed**: AC-1
- **Test Requirements**:
  - `rule` TR-1.1: `grep -n varroa_inspection src/lib/pilot.ts` returnerer treff med `ready: true`.

## Task 2: Bygg `src/lib/varroa/`-modulen (Torgeirs struktur)
- **Status**: `completed`
- **Completion Evidence**: `src/lib/varroa/` inneholder `types.ts`, `scanClient.ts`, `observationRecorder.ts`, `index.ts`. Ingen React-import. Factory/interface-mønster. Rubric score: 5/5.
- **Priority**: high
- **Depends On**: None
- **Description**:
  - Opprett `src/lib/varroa/types.ts`: typer for `VarroaScanResult`, `VarroaObservationInput`, `VarroaRisk`.
  - Opprett `src/lib/varroa/scanClient.ts`: klient som kaller `/api/vision/analyze` og returnerer `VarroaScanResult`. Inneholder også `computeRisk(count)` og `averageConfidence(boxes)`.
  - Opprett `src/lib/varroa/observationRecorder.ts`: funksjon `recordVarroaObservation(supabase, input)` som kaller RPC `record_varroa_observation`.
  - Opprett `src/lib/varroa/index.ts`: eksport.
  - Ingen React-import; ren TS slik Torgeirs `src/lib/vision/`.
- **Acceptance Criteria Addressed**: AC-4, AC-6
- **Test Requirements**:
  - `rule` TR-2.1: Mappestrukturen inneholder `types.ts`, `scanClient.ts`, `observationRecorder.ts`, `index.ts`.
  - `rubric` TR-2.2: Separasjon av ansvar; skala 1-5; anchors 1/3/5; threshold >= 4; bevis: filgjennomgang.

## Task 3: Legg til UI for scanning i inspeksjonen
- **Status**: `completed`
- **Completion Evidence**: `PilotGate feature="varroa_inspection"` omslutter knappen «Telle midd på bunnbrett» i `hives/[id]/new-inspection/page.tsx`. Resultat-UI viser count, countLow, countHigh, risiko-badge, advice, modelVersion, confidence. `runVarroaScan` bruker try/catch/finally.
- **Priority**: high
- **Depends On**: Task 2
- **Description**:
  - I `hives/[id]/new-inspection/page.tsx`, legg til state for `varroaScan` (resultat + bilde + loading + error).
  - Under «Notater & Bilde», legg til `PilotGate feature="varroa_inspection"` som omslutter en ny seksjon med knappen «Telle midd på bunnbrett» (kamera + galleri-alternativer).
  - Klikk → velg bilde → `normalizeImage` → `scanVarroaImage(file)` → vis resultat (antall, lav/høy estimat, risiko, modelVersion).
  - Bruker kan fjerne scanningen.
  - Alle async-operasjoner med try/catch/finally; logger med `[varroa]`.
- **Acceptance Criteria Addressed**: AC-2, AC-3, AC-5
- **Test Requirements**:
  - `rule` TR-3.1: `PilotGate feature="varroa_inspection"` omslutter knappen.
  - `rule` TR-3.2: resultat UI viser `count`, `countLow`, `countHigh`, risiko-etikett.
  - `rule` TR-3.3: `finally`-blokk setter loading=false.

## Task 4: Koble scanning til inspeksjonslagring
- **Status**: `completed`
- **Completion Evidence**: I `submitInspection` bygges `notesWithVarroa` (tekst i notater) og `recordVarroaObservation` kalles med hive_id, apiary_id, owner_id, method='bunnbrett', mite_count, confidence, brood_frames, hive_state_snapshot, treatment_context, observed_at, images.
- **Priority**: high
- **Depends On**: Task 2, Task 3
- **Description**:
  - I `submitInspection`, hvis `varroaScan` finnes:
    - Bygg `hive_state_snapshot` fra inspeksjonens felt (`status`, `queenSeen`, `eggsSeen`, `broodCondition`, `honeyStores`, `temperament`, `temperature`, `weather`).
    - Bygg `treatment_context` fra `performedActions`.
    - Kall `recordVarroaObservation` med: hive_id=`id`, apiary_id=`hive.apiary_id`, owner_id=`hive.user_id || user.id`, observed_by=`user.id`, method=`'bunnbrett'`, mite_count=`result.count`, confidence, bees_estimate (fra broodFrames om mulig), brood_frames, snapshot, context, observed_at (inspeksjonsdato + tid), images (bilde-URL-er).
    - Legg til en tekst i `notes` som beskriver resultatet (f.eks. «LEK-VarroaScan™: X midd (lav: Y, høy: Z) — risiko: ...»).
  - Offline: hopp over observasjonsskriving (krever nett), men legg likevel til tekst i notater.
- **Acceptance Criteria Addressed**: AC-4
- **Test Requirements**:
  - `rule` TR-4.1: `recordVarroaObservation` kalles med riktige parametre når scanning finnes.
  - `rule` TR-4.2: notatene inneholder varroa-resultatet som tekst.

## Task 5: Verifiser lint + build
- **Status**: `completed`
- **Completion Evidence**: `npm run lint` exit code 0; `npm run build` exit code 0.
- **Priority**: high
- **Depends On**: Task 1–4
- **Description**:
  - Kjør `npm run lint` og `npm run build`. Sikre grønt.
- **Acceptance Criteria Addressed**: alle
- **Test Requirements**:
  - `rule` TR-5.1: `npm run lint` exit code 0.
  - `rule` TR-5.2: `npm run build` exit code 0.

## Task 6: Commit og push til staging
- **Status**: `completed`
- **Completion Evidence**: `git push origin staging` → `194c51e..e59a823  staging -> staging` (commit e59a823).
- **Priority**: high
- **Depends On**: Task 5
- **Description**:
  - Commit med beskrivende melding, push til `origin/staging`.
- **Acceptance Criteria Addressed**: alle
- **Test Requirements**:
  - `rule` TR-6.1: `git push origin staging` suksessfull.
