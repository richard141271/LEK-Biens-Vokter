# Spaghetti-opprydding: Modularisering av store sidefiler

## Oversikt
- **Sammendrag**: Trekk ut sammensatt logikk fra de to største sidene (`apiaries/[id]/page.tsx` på 4338 linjer og `hives/[id]/new-inspection/page.tsx` på 3734 linjer) inn i løse, gjenbrukbare moduler og hooks. Målet er at endringer i ett område (f.eks. kamera) ikke skal kunne forstyrre et annet (f.eks. bigårdsoppgaver).
- **Formål**: Gi koden den modulære strukturen som ble etterspurt fra dag én — slik at deler kan skrotes, endres eller flyttes uten at annet går i stykker.
- **Målgruppe**: Utviklere som vedlikeholder appen (inkl. AI-assistenter).

## Mål
- Rene funksjoner (ingen React-tilstand) flyttes ut av sidene og inn i `src/lib/`.
- Tilstandsfylt, sammenhengende logikk (kamera, lyd/TTS) pakkes i egne hooks i `src/hooks/`.
- Ingen funksjonell endring — bare flytting og omsluting. Samme oppførsel før og etter.
- Redusere linjeantallet i de to sidefilene betraktelig.
- Gjenbruk samme modul der samme logikk trenges på flere steder (f.eks. `normalizeImage` brukes allerede både i inspeksjon og varroa).

## Ikke-mål
- Ingen ny funksjonalitet.
- Ingen endring av database, API-er, autentisering eller routing.
- Ingen endring av UI/oppførsel.
- Ingen endring av tech stack.
- Ingen full omskriving av sidene — bare trekke ut tydelige, sammenhengende blokker.

## Bakgrunn & Kontekst
- `apiaries/[id]/page.tsx` inneholder blant annet: Aurora-oppgaveforslag (`suggestTasksFromText`, ~250 linjer, helt ren), dato-hjelpere, oppgave-CRUD, kontakter/avtaler, sertifisering.
- `hives/[id]/new-inspection/page.tsx` inneholder blant annet: kamera/bildeopptak (~170 linjer), lyd/TTS (~470 linjer), stemmekommandoer, sideutkast (side 1/2), bildeopplasting, innsending.
- Aurora-logikken er **helt ren** (kun input → output, ingen React-avhengigheter) og kan flyttes med null risiko.
- Dato-hjelperne er også rene, bortsett fra tre funksjoner som lukker over komponent-tilstand — disse kan gjøres rene ved å ta tilstanden som parametre.
- Kamera- og lyd-logikken er tilstandsfyldt men sammenhengende og kan pakkes i hooks.
- `suggestTasksFromText` er allerede testet manuelt med brukerens eksakte notat (8 oppgaver fanget opp) og må oppføre seg identisk etter flytting.

## Funksjonelle Krav
- **FR-1**: `suggestTasksFromText` og alle dens indre hjelpere (`hasWord`, `hasVerb`, `isTaskSentence`, `splitIntoChunks`, `extractTaskCore`, `normalizeTitle`, dedup-loggikken) flyttes til `src/lib/aurora.ts` og eksporteres. Oppførsel må være identisk.
- **FR-2**: Dato-hjelpere (`toDateOnly`, `dueLabel`, `dueKindLabel`, `computeDue`, `extractDateISOFromText`) flyttes til `src/lib/task-dates.ts`.
- **FR-3**: `getNextPlannedInspectionDateISO`, `getEarliestOpenTaskDueDateISO` og `smartDefaultDueMetaForSuggestion` gjøres rene ved å ta nødvendig tilstand som parametre, og flyttes til `src/lib/task-dates.ts`.
- **FR-4**: Kamera-logikken (state, refs, `capturePhoto`, `handleManualCapture`, kamera-init `useEffect`) pakkes i en hook `useInspectionCamera` i `src/hooks/useInspectionCamera.ts`. Hooken tar callbacks for det som trenger å snakke med resten av komponenten (bilde tatt, kommandotekst, speak).
- **FR-5**: Lyd/TTS-logikken (refs, `unlockAudioSession`, `beep`, `primeTts`, `speakWithServer`, `speak`, `announce`) pakkes i en hook `useInspectionAudio` i `src/hooks/useInspectionAudio.ts`.
- **FR-6**: Sidene importerer og bruker de nye modulene/hooks; den originale inline-koden fjernes.

## Ikke-funksjonelle Krav
- **NFR-1**: `npm run lint` og `npm run build` må være grønne etter hver ekstraksjon.
- **NFR-2**: Ingen endring i nettverksforespørsler, databaseoppdateringer eller lagrede data.
- **NFR-3**: Ingen nye eksterne avhengigheter.
- **NFR-4**: Hver ekstraksjon commits separat (små, reversible committs).
- **NFR-5**: Push kun til `origin/staging`.

## Begrensninger
- **Teknisk**: Next.js 14 App Router, React 18, TypeScript (target es2015 — ingen `for...of` over `Set`).
- **Prosess**: Rapporter før endringer er allerede ivaretatt gjennom denne spesifikasjonen og godkjennelsessteget.

## Antakelser
- `suggestTasksFromText` er helt selvstendig og kan flyttes uten å endre oppførsel.
- Kamera-hooken kan isoleres ved å la callbacks håndtere tverrkommunikasjon (speak, setPhotoCount, setSelectedImage, osv.).
- Lyd/TTS-hooken kan eksponere `speak` som den eneste forbindelsen resten av komponenten trenger.

## Åpne spørsmål
- Skal `useInspectionCamera` og `useInspectionAudio` lages nå, eller holder det med de rene funksjonene (FR-1–FR-3) i denne omgangen? *(Rene funksjoner er null-risiko; hooks har liten risiko for callback-feil.)*

## Akseptkriterier

### AC-1: Aurora-logikken er flyttet
- **Type**: `rule`
- **Gitt**: At `src/lib/aurora.ts` finnes
- **Når**: En kaller `suggestTasksFromText(tekst)` fra modulen
- **Så**: Returnerer nøyaktig samme resultat som den gamle inline-versjonen for samme input
- **Passkriterium**: Test med brukerens notat gir 8 oppgaver (inkl. "Ta med en ekstra kasse et tak" og "Ta med 15 rammer neste gang"). Ingen duplikatfusjonering av "Huske på å ta med kasse" med "Rydder rundt bikubene".

### AC-2: Dato-hjelpere er flyttet og rene
- **Type**: `rule`
- **Gitt**: At `src/lib/task-dates.ts` finnes
- **Når**: En kaller `computeDue`, `extractDateISOFromText`, `dueLabel`, `dueKindLabel`
- **Så**: Funksonene tar kun parametre (ingen lukking over komponent-tilstand) og returnerer samme verdier som før
- **Passkriterium**: Alle eksisterende kallsteder i `apiaries/[id]/page.tsx` kompilerer og fungerer.

### AC-3: Kamera-logikken er i en hook
- **Type**: `rule`
- **Gitt**: At `src/hooks/useInspectionCamera.ts` finnes
- **Når**: `new-inspection/page.tsx` bruker hooken
- **Så**: Kameraet starter, tar bilder med høy oppløsning (4096×3072 ideal), venter 800 ms oppvarming, og kaller callbacks slik at bilde blir lagt til i inspeksjonen
- **Passkriterium**: Manuell testing av bildeopptak i appen fungerer som før.

### AC-4: Lyd/TTS-logikken er i en hook
- **Type**: `rule`
- **Gitt**: At `src/hooks/useInspectionAudio.ts` finnes
- **Når**: `new-inspection/page.tsx` bruker hooken
- **Så**: `speak` og `beep` fungerer som før; TTS-kø og avspilling oppfører seg identisk
- **Passkriterium**: Lyd/TTS i inspeksjon fungerer som før.

### AC-5: Ingen funksjonell regresjon
- **Type**: `rubric`
- **Mål**: Sidefilene har færre linjer, og all funksjonalitet er bevart
- **Skala**: 0–2
  - `2`: Minst 200 linjer fjernet fra hver av de to sidene, ingen testbar regresjon
  - `1`: Noe kode flyttet men under 200 linjer fjernet per side, ingen regresjon
  - `0`: Mindre eller ingen flytting, eller regresjon oppdaget
- **Terskel**: ≥ 2
- **Kilde**: `wc -l` på sidene før/etter + manuell gjennomgang av ekstrahert kode.

### AC-6: Lint og build grønt
- **Type**: `rule`
- **Gitt**: Alle ekstraksjoner er gjort
- **Når**: `npm run lint && npm run build` kjøres
- **Så**: Begge kommandoene avslutter med exit code 0
- **Passkriterium**: Ingen lint-feil, ingen build-feil.
