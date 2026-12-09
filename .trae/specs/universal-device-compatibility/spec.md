# LEK – Universal Enhetskompatibilitet - Produktkrav

## Oversikt
- **Sammendrag**: Gjør LEK-plattformen fungerende på både eldre (Chrome 59, Android 8, Samsung Browser 7) og moderne mobiltelefoner gjennom progressive enhancement og feature detection.
- **Formål**: Én app der grunnfunksjoner alltid fungerer, og avanserte funksjoner aktiveres automatisk når enheten støtter dem.
- **Målgruppe**: Birøktere med eldre eller moderne mobiltelefoner.

## Mål
- Grunnfunksjoner (innlogging, registrering av bigårder/bikuber, observasjoner, historikk, bildeopplasting, navigasjon) fungerer på alle vanlige telefoner.
- Avanserte funksjoner (GPS, kamera, tale-til-tekst, offline, AI, maskinvareakselerasjon) aktiveres basert på faktisk støtte.
- Ingen feil i en avansert funksjon skal krasje resten av appen.
- Ingen redusering av funksjonalitet på moderne telefoner.

## Ikke-mål
- Ingen bytte av teknologi eller arkitektur utenom nødvendig.
- Ingen separate apper per enhet.
- Ingen endring av database, autentisering eller eksisterende API-er.

## Bakgrunn & Kontekst
- Samsung J3 (Android 8, Chrome 59) krasjet på grunn av manglende `globalThis`, `Promise.finally`, `Array.flat`, `Object.fromEntries`, `queueMicrotask`, `AbortController`, `crypto.randomUUID`, `Object.hasOwn`, `BigInt`.
- Polyfills for disse er allerede lagt til i layout.tsx.
- Eksisterende `device-preferences.ts` håndterer opt-out for lokasjon/kamera/mikrofon.
- `PWAContext` detekterer plattform, nettleser, standalone-modus.
- `OfflineContext` bruker IndexedDB + service worker.
- Talegjenkjenning gjør allerede feature detection.
- GPS brukes i apiaries new/edit med `navigator.geolocation` sjekk.
- Kamera: filopplaster (`accept="image/*" capture="environment"`) og `getUserMedia` (avansert).
- Kart bruker `react-leaflet` (tungt, skal lastes dynamisk).

## Funksjonelle Krav
- **FR-1**: En sentralisert kapasitetsdeteksjon (`device-capabilities.ts`) skal avdekke støtte for: geolocation, kamera (capture), getUserMedia, SpeechRecognition, serviceWorker, IndexedDB, WebAssembly, WebGL/WebGPU, moderne JS.
- **FR-2**: Avanserte moduler (kart, QR-skanning, tale, AI-bildeanalyse) skal lastes dynamisk kun når de trengs, og ikke stoppe appstarten.
- **FR-3**: Hver avansert funksjon skal ha en graceful fallback dersom kapasiteten mangler.
- **FR-4**: Avanserte funksjonskomponenter skal pakkes i feilgrenser slik at en feil ikke krasjer appen.
- **FR-5**: Grunnleggende skjemaer (innlogging, registrering, ny kube, ny bigård) skal kunne sendes uten klient-JavaScript (server actions som HTML-form action).
- **FR-6**: Polyfills for Chrome 59+ skal lastes før all annen JS.

## Ikke-funksjonelle Krav
- **NFR-1**: Ingen nye avhengigheter med mindre absolutt nødvendig.
- **NFR-2**: Eksisterende funksjonalitet på moderne telefoner beholdes uendret.
- **NFR-3**: Alle endringer bygger grønt (lint + build).
- **NFR-4**: Ingen endringer i produksjonsgrenen uten eksplisitt godkjenning.

## Begrensninger
- **Teknisk**: Next.js 14, React 18, selvhostet Supabase.
- **Forretning**: Staging/test først, push til main kun ved eksplisitt forespørsel.
- **Avhengigheter**: Eksisterende polyfills i layout.tsx.

## Antakelser
- Polyfills i layout.tsx dekker de største Chrome 59-manglene.
- Dynamisk import med `next/dynamic` kan beskytte mot tunge moduler som krasjer.

## Akseptkriterier

### AC-1: Kapasitetsdeteksjon
- **Type**: `rule`
- **Gitt**: At appen kjører i en nettleser
- **Når**: `getDeviceCapabilities()` kalles
- **Så**: Returnerer et objekt med støtte-status for geolocation, cameraCapture, getUserMedia, speechRecognition, serviceWorker, indexedDB, wasm, webgl
- **Passkriterium**: Funksjonen finnes i `src/utils/device-capabilities.ts` og returnerer korrekte booleans
- **Bevis**: Kode + build

### AC-2: Dynamisk lasting av avanserte moduler
- **Type**: `rule`
- **Gitt**: At en avansert modul (kart, QR-skanning) brukes
- **Når**: Siden lastes
- **Så**: Modulen lastes kun ved behov (`next/dynamic` med `ssr: false`), og en fallback vises hvis den ikke kan lastes
- **Passkriterium**: Kart- og skannerkomponenter bruker `next/dynamic` med error fallback
- **Bevis**: Kode + build

### AC-3: Graceful fallback for hver avansert funksjon
- **Type**: `rule`
- **Gitt**: At en enhet mangler støtte for en avansert funksjon
- **Når**: Brukeren prøver å bruke funksjonen
- **Så**: Vises et forståelig fallback-alternativ (f.eks. manuell inntasting for QR, koordinater for kart)
- **Passkriterium**: Kart, skanning, tale har synlige fallbacks når kapasitet mangler
- **Bevis**: Kode + manuell test på staging

### AC-4: Feilgrenser for avanserte funksjoner
- **Type**: `rule`
- **Gitt**: At en avansert funksjon kaster en feil
- **Når**: Feilen oppstår
- **Så**: Bare funksjonskomponenten viser feil, resten av appen fortsetter
- **Passkriterium**: Avanserte komponenter pakkes i ErrorBoundary
- **Bevis**: Kode

### AC-5: Grunnskjemaer fungerer uten JS
- **Type**: `rule`
- **Gitt**: At klient-JavaScript er deaktivert
- **Når**: Brukeren sender innloggings- eller registreringsskjema
- **Så**: Skjemaet behandles av server action og gir respons
- **Passkriterium**: `/signin` og `/register` har `action` som peker til server action
- **Bevis**: Kode + lint

### AC-6: Polyfills laster først
- **Type**: `rule`
- **Gitt**: At appen lastes
- **Når**: Første JS kjøres
- **Så**: `globalThis`, `Array.flat`, `Object.fromEntries`, `Promise.finally`, `queueMicrotask`, `AbortController`, `crypto.randomUUID` finnes før appkode kjører
- **Passkriterium**: Polyfill-scriptet har `strategy="beforeInteractive"` i layout.tsx
- **Bevis**: Kode

## Åpne Spørsmål
- Ingen åpne spørsmål. Implementeres direkte.
