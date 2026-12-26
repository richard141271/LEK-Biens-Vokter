# LEK-Biens Vokter™ — Teknisk mulighetsstudie: Håndfri inspeksjon på iOS

**Dato:** 2025-12-23
**Status:** Mulighetsstudie — ingen kodeendring gjort
**Omfang:** Teknisk undersøking av hvordan håndfri inspeksjon (telefon i lomma, låst skjerm) kan oppnås på iPhone uten å bygge LEK-plattformen på nytt.

---

## 1. Dagens arkitektur

### 1.1 Appens struktur
- **Plattform:** Next.js 16 (App Router), self-hosted Supabase på Hetzner.
- **Formfaktor:** Ren PWA installert fra Safari ("Legg til på hjemmskjerm"). Manifestet er `public/manifest.json` med `display: standalone`.
- **Ingen native skjell:** Ingen Capacitor, Cordova, React Native eller Expo. Hele appen er web.

### 1.2 Tale- og lydimplementasjon (i produksjon)
Det finnes to stemmesystem, hvorav **voice2** er det aktive i inspeksjoner:

| Komponent | Sti | Rolle |
|---|---|---|
| `Voice2Engine` | `src/voice2/engine.ts` | Hovedmotoren: Web Speech API-taleinn + TTS (server eller nettleser). Har keep-alive/restart-logikk. |
| `parseVoice2Intent` | `src/voice2/parse.ts` | Parser gjenkjent tekst til strukturerte intents. |
| `useInspectionAudio` | `src/hooks/useInspectionAudio.ts` | `AudioContext`, beep, TTS-kø, pause mikrofon under avspilling. |
| `useInspectionCamera` | `src/hooks/useInspectionCamera.ts` | `getUserMedia` for bilde, stemme-trigget bildeopptak. |
| `useVoiceRecognition` | `src/hooks/useVoiceRecognition.ts` | Eldre hook, brukes i WordTraining/SicknessRegistration. Har eksplisitt `document.hidden`-sjekk som stopper lytting i bakgrunn. |
| `device-preferences` | `src/utils/device-preferences.ts` | Per-enhet brytere for `microphone`/`camera` i localStorage. |

**TTS-strøm:** `Voice2Engine.speak()` prøver først nettleserens `SpeechSynthesis` (hvis norsk stemme finnes), ellers server-TTS (`/api/voice/tts` → OpenAI `gpt-4o-mini-tts`).

**Inspeksjonsside:** `src/app/hives/[id]/new-inspection/page.tsx` kobler `Voice2Engine`, `useInspectionAudio`, `useInspectionCamera` og parseren. Har en `handsfreeReady`-tilstand og bruker **Wake Lock API** (`navigator.wakeLock.request('screen')`) for å holde skjermen på.

### 1.3 Hvorfor det ikke fungerer med låst skjerm i dag
1. **Web Speech API stopper på iOS når skjermen låses.** `SpeechRecognition`/`webkitSpeechRecognition` er knyttet til en aktiv, synlig nettleserkontekst. Når `document.hidden` blir `true` (låst skjerm eller byttet app), avsluttes gjenkjenningsøkten og kan ikke startes på nytt før appen er synlig igjen.
2. **Wake Lock API fungerer ikke i iOS PWA.** Bekreftet av WebKit/Apple-bug (rdar://FB11069259, WebKit #254545): `navigator.wakeLock` virker i Safari-browser, men ikke i "Legg til på hjemmskjerm"-appen fordi slike apper ikke er `UIApplication` men `ViewServices`, og `[UIApplication sharedApplication].idleTimerDisabled` ikke virker der.
3. **`SpeechSynthesis` (TTS) stopper også i bakgrunnen** på iOS Safari/PWA.
4. **Tillatelser blir spurt om igjen** fordi hver ny `SpeechRecognition`-økt i Safari kan trigge mikrofontillatelsesforespørsel, og PWA-miljøet har ingen stabil måte å cache native tillatelser på samme måte som en riktig app.

**Konklusjon:** En ren PWA kan ikke oppnå håndfri inspeksjon med låst skjerm på iOS. Apple gir ikke PWAs tilgang til `UIBackgroundModes` eller native lydsesjoner.

---

## 2. Identifiserte begrensninger

### 2.1 iOS / WebKit-begrensninger (harde fakta)
| Egenskap | Verdi/Begrensning |
|---|---|
| Web Speech API i bakgrunn | **Stopper** når skjerm låses eller app går i bakgrunn |
| Wake Lock i iOS PWA | **Fungerer ikke** (kun i Safari-browser) |
| `UIBackgroundModes` for PWA | **Ikke tilgjengelig** — kun native apps |
| `document.hidden`-atferd | Alle JS-timere er pauset/suspendert i bakgrunn |
| Mikrofontillatelse i PWA | Per-økt, kan spørres på nytt |

### 2.2 Native iOS-begrensninger (relevante for hybrid/full native)
| Egenskap | Verdi/Begrensning |
|---|---|
| `SFSpeechRecognizer` — maks sesjonslengde | **1 minutt** (må restartes) |
| `SFSpeechRecognizer` — rate limit | **1000 forespørsler/enhet/time** |
| `SFSpeechRecognizer` i bakgrunn | **Fungerer** hvis `AVAudioEngine` leverer buffers + `audio` background mode |
| `AVAudioSession.playAndRecord` + `audio` mode | **Kontinuerlig opptak/avspilling med låst skjerm** |
| `AVSpeechSynthesizer` i bakgrunn | **Fungerer** med aktiv lydsesjon |
| `requiresOnDeviceRecognition` | Tillater offline gjenkjenning (ingen nettverk) |
| iOS 26 `SpeechAnalyzer` | Fjerner 1-minutt-grensen, men **iOS 26 kun** |

**Kilde:** Apple Developer Forums (thread 729442) bekrefter at kontinuerlig mikrofonopptak + `SFSpeechRecognizer` fungerer med `audio` background mode og låst skjerm, forutsatt at lyd går via `AVAudioEngine`-buffere. Picovoice (2026) bekrefter 1-minutt-grensen og rate-limit for `SFSpeechRecognizer`.

### 2.3 Nøkkelinnsikt: Hva som må til
For håndfri drift med låst skjerm må lydhåndtering skje i **native iOS-kode**, ikke i web-laget. Web-laget kan fortsatt være UI og forretningslogikk, men lydinn/ut må drives av `AVAudioEngine` + `SFSpeechRecognizer` (native) som sender tekstresultater til web-laget.

---

## 3. Teknisk mulighetsstudie — tre arkitekturer

### Alternativ A: Videreutvikling av ren PWA

**Hva som kan gjøres:**
- Forbedre keep-alive-logikken i `Voice2Engine`.
- Bedre håndtering av `visibilitychange`.
- Prøve å tvinge skjerm på (Wake Lock) — men dette fungerer ikke i iOS PWA.

**Hva som IKKE kan løses:**
- Kontinuerlig talegjenkjenning med låst skjerm.
- TTS tilbake til brukeren med låst skjerm.
- Stabil mikrofontillatelse uten gjentatte forespørsler.

**Sannsynlighet for suksess:** **Lav.** Grunnen er at Apple eksplisitt ikke gir PWAs tilgang til bakgrunnslyd. Det finnes ingen lovlig workaround (og reglene forbyr "kunstige keepalive-løsninger").

**Kostnad:** Lav (forskning/testing), men oppnår ikke målet.

---

### Alternativ B: Hybrid PWA med native iOS-lag (Capacitor) ← **ANBEFALT**

**Prinsipp:** Pakke eksisterende Next.js PWA i en **Capacitor**-skall (native iOS-app med WKWebView). Native plugins håndterer lyd (inn og ut) og sender tekstresultater til web-laget via plugin-events.

**Arkitekturskisse:**

```
┌─────────────────────────────────────────────────────┐
│  Native iOS-skall (Capacitor, Swift)                │
│                                                     │
│  ┌───────────────────────────────────────────────┐  │
│  │  AVAudioSession (.playAndRecord)              │  │
│  │  UIBackgroundModes: [audio]                   │  │
│  ├───────────────────────────────────────────────┤  │
│  │  AVAudioEngine → mikrofonbuffere              │  │
│  │    ├─ VAD (Voice Activity Detection)           │  │
│  │    └─ SFSpeechRecognizer (1-minutt-sykling)    │  │
│  │         ↓                                      │  │
│  │  Gjenkjent tekst → plugin-event til JS         │  │
│  ├───────────────────────────────────────────────┤  │
│  │  AVSpeechSynthesizer (TTS tilbake til bruker)  │  │
│  └───────────────────────────────────────────────┘  │
│                       │                             │
│              Capacitor bridge                        │
│                       ▼                             │
│  ┌───────────────────────────────────────────────┐  │
│  │  WKWebView — eksisterende Next.js PWA         │  │
│  │  (Voice2Engine lytter etter native eventer,    │  │
│  │   parser gjør intent-utpakning, inspeksjons-   │  │
│  │   motoren kjører uendret)                      │  │
│  └───────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
```

**Hva som gjenbrukes (≈90–95 %):**
- Hele `src/` (komponenter, sider, hooks, parser, alias-system).
- `Voice2Engine` — men med en **abstraksjon**: i Capacitor-miljøet erstatter Web Speech API-et native plugin-events.
- `parseVoice2Intent`, `useInspectionAudio` (delvis), `useInspectionCamera`, Supabase-integrasjon, inspeksjonsmotoren.
- Manifestet og PWA-funksjonaliteten for Android/PC.

**Hva som er nytt:**
1. **Capacitor-oppsett** (`@capacitor/core`, `@capacitor/ios`) — bygger en iOS-app som laster samme web-bundle.
2. **En native taleplugin** (Swift) som:
   - Konfigurerer `AVAudioSession` med `.playAndRecord` + `.voiceChat` eller `.measurement` mode.
   - Kjører `AVAudioEngine` for kontinuerlig mikrofonopptak.
   - Kjører `SFSpeechRecognizer` på `SFSpeechAudioBufferRecognitionRequest`, med **1-minutt-sykling** (restart før 60s).
   - Vha. en enkel VAD (energy-based eller `AVAudioEngine`'s analysenode) detekterer tale og sender tekst til web-laget.
   - Har `speak(text)` som bruker `AVSpeechSynthesizer` (fungerer i bakgrunn).
3. **En `VoiceProvider`-abstraksjon** i web-laget som velger:
   - **iOS native** (i Capacitor): lytter til plugin-event `speechResult` og kaller `plugin.speak()`.
   - **Web/Android/PC**: bruker eksisterende `Voice2Engine` (Web Speech API) som i dag.
4. **Tillatelseshåndtering i native skallet:**
   - `NSMicrophoneUsageDescription` og `NSSpeechRecognitionUsageDescription` i `Info.plist`.
   - Én gang tilate under første oppstart; iOS cacher tillatelsen permanent (per app).
   - Ingen gjentatte forespørsler.

**Fordeler:**
- Mest mulig eksisterende kode gjenbrukes.
- Native lydløser låst-skjerm-problemet.
- `AVSpeechSynthesizer` gir TTS tilbake i øret med låst skjerm.
- Appen distribueres via App Store (eller TestFlight internt) — stabil installasjon, ikon, ikke "Legg til på hjemmskjerm".
- Android kan fortsatt bruke PWA eller også få et Capacitor-skall senere.

**Ulemper/risiko:**
- Må opprettholde to bygg (PWA + iOS-app), men web-kode er felles.
- `SFSpeechRecognizer` 1-minutt-grense krever nøye syklingslogikk (ingen tapt tale under restart).
- iOS App Store-review kan stille krav til hvordan mikrofonen brukes (må ha tydelig bruksbeskrivelse).
- Apple-konto + App Store-kostnader.

**Sannsynlighet for suksess:** **Høy.** Dette er den veien som er teknisk mulig og som opprettholder kode-gjenbruk.

---

### Alternativ C: Full native iOS-app

**Prinsipp:** Bygg en full native iOS-app (SwiftUI/UIKit) som snakker direkte mot Supabase og implementerer inspeksjonslogikken på nytt.

**Hva som gjenbrukes (≈20–30 %):**
- Supabase-skjema og API.
- Intents-definisjoner og alias-datastrukturer (kan porteres).
- Designprinsipper.

**Hva som er nytt (≈70–80 %):**
- Hele UI på nytt.
- Inspeksjonsmotor på nytt.
- Talehåndtering er enklere (native), men alt annet må skrives om.
- VarroaScan, Knowledge Panel, referater — alt må porteres.

**Fordeler:**
- Maksimal kontroll over lyd, bakgrunn, batteri.
- Beste native opplevelse.

**Ulemper:**
- **Betydelig høyere kostnad** (måneder i stedet for uker).
- Dupliserer forretningslogikk (to kodebaser som må holdes synkrone).
- Langere tid til marked.
- Android/PC må fortsatt ha PWA.

**Sannsynlighet for suksess:** Høy teknisk, men lav av hensyn til omfang og vedlikehold.

---

## 4. Anbefalt arkitektur

**Vi anbefaler Alternativ B: Hybrid PWA med Capacitor-skall.**

Begrunnelse:
1. **Oppnår målet:** Native `AVAudioEngine` + `SFSpeechRecognizer` + `audio` background mode gjør håndfri drift med låst skjerm mulig.
2. **Kode-gjenbruk:** ≈90–95 % av web-koden beholdes uendret. Ingen duplisering av forretningslogikk.
3. **Kostnad:** 3–6 uker i stedet for 3–6 måneder.
4. **Vedlikehold:** Én kodebase for UI/logikk; native laget er et tynt lag.
5. **Android/PC:** PWA fortsatt støttet som i dag.

### 4.1 Faseinndeling (anbefalt)

**Fase 0 — Proof of Concept (1 uke)**
- Sette opp Capacitor-skall som laster dev-serveren.
- Skrive en minimal native plugin som:
  - Starter `AVAudioSession.playAndRecord` + `audio` background mode.
  - Kjører `SFSpeechRecognizer` på `AVAudioEngine`-buffere.
  - Viser at tale gjenkjennes med **låst skjerm** og at tekst når web-laget.
- Mål: Bevise at grunnlaget fungerer på en fysisk iPhone.

**Fase 1 — Lydlag ferdig (2 uker)**
- Ferdigstille native plugin: VAD, 1-minutt-sykling, `AVSpeechSynthesizer` TTS, håndtering av avbrudd (telefonsamtale, Siri).
- `VoiceProvider`-abstraksjon i web-laget som bytter mellom native og Web Speech API.
- Tillatelses-UI i native skallet (første gangs oppsett).

**Fase 2 — Integrasjon med inspeksjon (1–2 uker)**
- Koble `VoiceProvider` til `parseVoice2Intent` og eksisterende inspeksjonsflyt.
- Teste hele flyten: "Kube nummer tre" → riktig kube → fortelle observasjoner → "Neste kube".
- Feilhåndtering: nettverksbrudd, lydavbrudd, gjenoppretting.

**Fase 3 — Stabilisering + distribusjon (1 uke)**
- App Store-oppsett eller TestFlight.
- Gjennomføre testplanen (se pkt. 6).
- Batteri- og varme-test.

---

## 5. Hvor mye eksisterende kode som kan gjenbrukes

| Område | Gjenbruk | Kommentar |
|---|---|---|
| `src/components`, `src/app` (UI) | 100 % | Kjøres i WKWebView som før |
| `src/voice2/parse.ts` (intent-parser) | 100 % | Tar tekst som input, uavhengig av kilde |
| `src/voice2/alias-store.ts` | 100 % | Samme alias-system |
| `src/hooks/useInspectionCamera.ts` | 100 % | `getUserMedia` fungerer i WKWebView |
| `src/hooks/useInspectionAudio.ts` | 90 % | `beep()`/AudioContext-oppsett kan beholdes; `speak()` byttes til native i iOS |
| `src/voice2/engine.ts` | 70 % | Må abstrahere talegjenkjenning: i iOS lytter etter native events i stedet for Web Speech API. TTS-delen (`speak`) byttes til native. |
| `src/hooks/useVoiceRecognition.ts` | 0 % for iOS | Brukes kun på web/Android |
| Supabase, DB, API-ruter | 100 % | Uendret |
| Manifest/PWA (Android/PC) | 100 % | Uendret |
| `useOffline`, inspeksjonsmotor | 100 % | Uendret |

**Totalt: ≈90–95 % av kodebasen beholdes.**

---

## 6. Risiko og begrensninger

| Risiko | Sannsynlighet | Innbirkning | Effekt |
|---|---|---|---|
| `SFSpeechRecognizer` slutter å fungere under visse iOS-versjoner | Medium | Høy | Test på flere iOS-versjoner; ha fallback til server-ASR (stream lyd til Whisper) |
| 1-minutt-grensen medfører tapt tale under restart | Medium | Medium | VAD + smart restart i pause mellom uttalelser; overlap buffers |
| Batteriforbruk ved kontinuerlig `AVAudioEngine` | Medium | Medium | VAD for å kun kjøre `SFSpeechRecognizer` når det er tale; måles i test |
| App Store-review avviser pga. mikrofongjennomsiktighet | Lav | Høy | Tydelig `NSMicrophoneUsageDescription` + screen som forklarer bruk |
| `WKWebView`-begrensninger (getUserMedia, AudioContext) | Medium | Medium | `getUserMedia` fungerer i Capacitor WKWebView; AudioContext brukes kun for beep |
| iOS 26 `SpeechAnalyzer` er bedre, men kun iOS 26 | — | — | Bruk `SFSpeechRecognizer` nå, oppgrader til `SpeechAnalyzer` når iOS 26 er utbredt |
| Tillatelser blir talt tilbake av bruker | Lav | Lav | Native tillatelser er permanente inntil brukeren resetter dem |

---

## 7. Estimert utviklingsomfang

**Total: 5–9 uker (1 utvikler), avhengig av Fase 0-resultat.**

| Fase | Varighet | Beskrivelse |
|---|---|---|
| 0 — PoC | 1 uke | Bevise at native lyd med låst skjerm fungerer |
| 1 — Lydlag ferdig | 2 uker | Plugin ferdig + abstraksjon |
| 2 — Integrasjon | 1–2 uker | Koble til inspeksjon, TTS tilbake, avbruddshåndtering |
| 3 — Stabilisering | 1 uke | Testplan, App Store/TestFlight |
| **Buffer** | **1 uke** | Uforutsette iOS-bitinger |

**Kostnadsdrivere:** Apple Developer-årlisens, eventuell server-ASR (hvis fallback), TestFlight-distribusjon.

---

## 8. Testplan

### 8.1 Funksjonelle tester

| # | Test | Fremgangsmåte | Forventet resultat |
|---|---|---|---|
| T1 | App aktiv, åpen skjerm | Starte Bigårdmodus, snakke | Tale gjenkjennes, intents utføres |
| T2 | App i bakgrunnen | Trykke Home-knapp, snakke | Tale gjenkjennes, intents utføres |
| T3 | Telefon låst | Låse skjermen, snakke | Tale gjenkjennes, bekreftelse høres i øret |
| T4 | Telefon i lomma | Gå til kuber, si "Kube nummer tre", observere | Riktig kube åpnes, observasjoner lagres |
| T5 | Kontinuerlig 60 min | Holde modus på i 60 min, snakke med jevne mellomrom | Ingen krasj, ingen restarter som tapper tale |
| T6 | TTS tilbake | Snakke en intent | Muntlig bekreftelse høres umiddelbart |
| T7 | Telefonsamtale under inspeksjon | Motta samtale, avslutte, snakke igjen | Lyd gjenopptar, ingen tapt tilstand |
| T8 | Midlertidig nettverksbrudd | Slå av nett 30 s, skru på | Offline-taling funker hvis on-device; online-funksjoner gjenoppretter |
| T9 | Gjenoppretting etter lydavbrudd | Tvinge `AVAudioSession`-interruption (Siri), deretter snakke | Lydsesjon gjenopprettes automatisk |
| T10 | Tillatelser | Lukke app, åpne igjen, starte Bigårdmodus | Ingen nye tillatelsesforespørsler |

### 8.2 Ikke-funksjonelle tester

| # | Test | Mål |
|---|---|---|
| NF1 | Batteri: 60 min kontinuerlig modus | < 15 % batteritap (måles i Xcode Instruments) |
| NF2 | Latens: tale → bekreftelse | < 1,5 s fra endt uttalelse til lydfeedback |
| NF3 | Gjenkjenning av biologi-relaterte ord | "Dronning", "egg", "varroa", tall 1–20 → ≥ 90 % treff |
| NF4 | TTS-klarhet | Bekreftelser er forståelige i lomme-miljø |

---

## 9. Alternativ løsning hvis anbefalt ikke fungerer

Hvis `SFSpeechRecognizer` i bakgrunn viser seg ustabilt eller ikke godkjennes av App Store, er **fallback-planen**:

### Alternativ B-prime: Native lydinn + server-ASR (streaming)
- `AVAudioEngine` fortsatt tar opp lyd native i bakgrunn.
- I stedet for `SFSpeechRecognizer` på enheten, **stream lyd** til en WebSocket-tjeneste som bruker **Whisper (on-server)** for transkripsjon.
- Transkribert tekst sendes tilbake til web-laget.
- **Kostnad:** Mer nettverkstrafikk, serverbelastning, men unngår 1-minutt-grensen og Apples rate-limit.
- **Avhengighet av nettverk:** Krever forbindelse; for offline bruk kan `SFSpeechRecognizer` (on-device) være fallback.

### Andre alternativer
- **Third-party SDK** (f.eks. Picovoice Porcupine/Cobra + Cheetah): Gir wake word + VAD + streaming-ASR på enheten, i bakgrunn. Kostnad (lisens), men mest robust.
- **Kun forhåndsdefinerte kommandoer:** Hvis fritt-tal er for ustabilt, kan en wake word + begrenset kommando-sett ("Kube N", "Neste", "Lagre") være en første versjon.

---

## 10. Oppsummering og anbefaling

**Hovedkonklusjon:** Håndfri inspeksjon med låst skjerm på iOS **kan ikke** løses i en ren PWA. Det krever **native iOS-lydhåndtering**. Den mest kostnadseffektive veien som opprettholder kode-gjenbruk er **Capacitor-hybridarkitektur** der `AVAudioEngine` + `SFSpeechRecognizer` (native) leverer tekst til den eksisterende web-inspeksjonsmotoren.

**Anbefalt neste steg:**
1. **Godkjenn mulighetsstudien.**
2. **Start Fase 0 (PoC, 1 uke):** Sette opp Capacitor-skall + minimal native plugin for å bevise at talegjenkjenning fungerer med låst skjerm på en fysisk iPhone.
3. Hvis PoC lykkes: fortsett Fase 1–3.
4. Hvis PoC mislykkes: vurdér Alternativ B-prime (server-ASR) eller third-party SDK.

**Husk:** Ingenting i produksjonskode er endret i denne undersøkelsen. Dette er en rent arkitektonisk vurdering.
