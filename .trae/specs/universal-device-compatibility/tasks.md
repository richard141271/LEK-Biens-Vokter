# LEK – Universal Enhetskompatibilitet - Implementeringsplan

## Task 1: Sentral kapasitetsdeteksjon
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Beskrivelse**:
  - Opprett `src/utils/device-capabilities.ts` som detekterer støtte for geolocation, cameraCapture, getUserMedia, speechRecognition, serviceWorker, indexedDB, wasm, webgl, modernJs.
  - Bruk try/catch og feature detection, ikke UA-sniffing.
- **Akseptkriterier**: AC-1
- **Testkrav**:
  - `rule` TR-1.1: `getDeviceCapabilities()` returnerer et objekt med alle nøklene som booleans
  - `rule` TR-1.2: Funksjonen kaster ikke unntak selv i eldre nettlesere

## Task 2: Dynamisk lasting + ErrorBoundary for kart
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Beskrivelse**:
  - Gjør `Map.tsx` lastbar dynamisk med `next/dynamic` og `ssr: false`.
  - Legg til ErrorBoundary rundt kartbruk med fallback som viser koordinater/lenke.
- **Akseptkriterier**: AC-2, AC-4
- **Testkrav**:
  - `rule` TR-2.1: Kartet lastes kun når det trengs (dynamic import)
  - `rule` TR-2.2: En ErrorBoundary omslutter kartet

## Task 3: Graceful fallback for QR-skanning
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Beskrivelse**:
  - Hvis kamera ikke støttes eller er avslått, vis manuell inntasting av kube-ID på scan-siden.
- **Akseptkriterier**: AC-3
- **Testkrav**:
  - `rule` TR-3.1: Når kamerakapasitet mangler, vises et tekstfelt for manuell ID

## Task 4: Talegjenkjenning fallback
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 1
- **Beskrivelse**:
  - Sørg for at `useVoiceRecognition` sin `isSupported` er falsk når SpeechRecognition mangler, og at UI skjuler tale-knappen.
- **Akseptkriterier**: AC-3
- **Testkrav**:
  - `rule` TR-4.1: Tale-UI er skjult når `isSupported` er false

## Task 5: Feilgrenser for avanserte funksjoner
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Beskrivelse**:
  - Bruk eksisterende ErrorBoundary rundt avanserte komponenter (kart, skanner, tale, AI).
- **Akseptkriterier**: AC-4
- **Testkrav**:
  - `rule` TR-5.1: Avanserte komponenter har ErrorBoundary

## Task 6: Verifiser polyfills og grunnskjemaer
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Beskrivelse**:
  - Bekreft at polyfill-scriptet har `beforeInteractive` i layout.tsx.
  - Bekreft at `/signin` og `/register` har server-action `action`.
- **Akseptkriterier**: AC-5, AC-6
- **Testkrav**:
  - `rule` TR-6.1: Polyfill-script har `strategy="beforeInteractive"`
  - `rule` TR-6.2: signin/register skjemaer har `action`-attributt

## Task 7: Bygg, lint og deploy til staging
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1-6
- **Beskrivelse**:
  - Kjør `npm run lint` og `npm run build`, commit og push til staging.
- **Akseptkriterier**: NFR-3
- **Testkrav**:
  - `rule` TR-7.1: `npm run lint` avslutter med kode 0
  - `rule` TR-7.2: `npm run build` avslutter med kode 0
