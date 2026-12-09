# Spaghetti-opprydding - Implementeringsplan

## Task 1: Trekk ut Aurora-oppgaveforslag til src/lib/aurora.ts
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Description**:
  - Flytt `suggestTasksFromText` og alle dens indre hjelpere (`hasWord`, `hasVerb`, `verbRegexSrc`, `isTaskSentence`, `splitIntoChunks`, `extractTaskCore`, `normalizeTitle`, `stemWord`, `normalizeForCompare`, `wordSet`, `containment`, dedup-loggikken) til `src/lib/aurora.ts`.
  - Eksporter `suggestTasksFromText` som navngitt eksport.
  - Oppførsel må være identisk med den originale inline-versjonen.
- **Acceptance Criteria Addressed**: AC-1
- **Test Requirements**:
  - `rule` TR-1.1: `suggestTasksFromText` returnerer nøyaktig samme output som før for en gitt input. Evidens: Kjør en manuell test med brukerens notat og bekreft 8 oppgaver (inkl. "Ta med en ekstra kasse et tak" og "Ta med 15 rammer neste gang").
  - `rule` TR-1.2: Ingen falsk fusjonering av "Huske på å ta med kasse" med "Rydder rundt bikubene". Evidens: Test inputen bekrefter at de forblir separate.
- **Notes**: Denne er helt ren (ingen React-avhengigheter) og har null risiko.

## Task 2: Trekk ut rene dato-hjelpere til src/lib/task-dates.ts
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Description**:
  - Flytt `toDateOnly`, `dueLabel`, `dueKindLabel`, `computeDue`, `extractDateISOFromText` til `src/lib/task-dates.ts`.
  - Gjør `getNextPlannedInspectionDateISO`, `getEarliestOpenTaskDueDateISO` og `smartDefaultDueMetaForSuggestion` rene ved å ta nødvendig tilstand (inspections-liste, apiaryTasks-liste, taskDraftDueKind, taskDraftDueDate) som parametre i stedet for å lukke over komponent-tilstand.
- **Acceptance Criteria Addressed**: AC-2
- **Test Requirements**:
  - `rule` TR-2.1: `computeDue('TOMORROW', '')` returnerer `{ due_kind: 'TOMORROW', due_date: <i dagens dato + 1> }`. Evidens: manuell gjennomgang.
  - `rule` TR-2.2: `extractDateISOFromText('gjør det 15.12.2026')` returnerer `'2026-12-15'`. Evidens: manuell gjennomgang.
- **Notes**: Oppdater kallsteder i apiaries-siden med de nye parameterne.

## Task 3: Oppdater apiaries/[id]/page.tsx til å bruke nye moduler
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 2
- **Description**:
  - Importer `suggestTasksFromText` fra `@/lib/aurora`.
  - Importer dato-hjelpere fra `@/lib/task-dates`.
  - Fjern den originale inline-koden for disse funksjonene.
  - Oppdater kall til `getNextPlannedInspectionDateISO`, `getEarliestOpenTaskDueDateISO`, `smartDefaultDueMetaForSuggestion` med nødvendige parametre.
- **Acceptance Criteria Addressed**: AC-1, AC-2, AC-5
- **Test Requirements**:
  - `rule` TR-3.1: `npm run lint && npm run build` avslutter med exit code 0. Evidens: kommando-output.
  - `rule` TR-3.2: `wc -l src/app/apiaries/\[id\]/page.tsx` viser færre linjer enn før (4338). Evidens: kommando-output.
- **Notes**: Commit separat med melding om flytting.

## Task 4: Trekk ut kamera-logikk til src/hooks/useInspectionCamera.ts
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: None
- **Description**:
  - Pakk kamera-state (`cameraActive`, `pendingCapture`), refs (`videoRef`, `canvasRef`, `cameraReadyAtRef`, `lastManualCaptureAtRef`, `voicePhotoFlowRef`, `lastVoiceCaptureAtRef`, `lastVoiceCaptureTextRef`), `capturePhoto`, `handleManualCapture` og kamera-init `useEffect` inn i en hook `useInspectionCamera`.
  - Hooken tar callbacks: `onPhotoCaptured(file: File)`, `onCommand(text: string | null)`, `speak(text: string, opts?: { resume?: boolean })`.
  - Eksponer `videoRef`, `canvasRef`, `cameraActive`, `setCameraActive`, `handleManualCapture`, `triggerVoiceCapture` (eller lignende).
- **Acceptance Criteria Addressed**: AC-3
- **Test Requirements**:
  - `rule` TR-4.1: `npm run lint && npm run build` avslutter med exit code 0. Evidens: kommando-output.
  - `rule` TR-4.2: Hooken eksponerer `videoRef` og `handleManualCapture` slik at komponenten kan bruke dem. Evidens: TypeScript-kompilasjon.
- **Notes**: Hold `capturePhoto` sin JPEG-kvalitet (0.8) og oppløsning (4096×3072) uendret.

## Task 5: Trekk ut lyd/TTS-logikk til src/hooks/useInspectionAudio.ts
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: None
- **Description**:
  - Pakk lyd-refs (`audioCtxRef`, `ttsPrimedRef`, `ttsUnlockedRef`, `audioUnlockedRef`, `gestureUnlockedRef`, `ttsQueueRef`, `ttsBusyRef`, `ttsBufferCacheRef`, `ttsDecodedCacheRef`) og funksjoner (`unlockAudioSession`, `unlockHtmlAudioFromGesture`, `beep`, `primeTts`, `unlockTtsFromGesture`, `speakWithServer`, `speak`, `announce`) inn i en hook `useInspectionAudio`.
  - Eksponer `speak`, `beep`, `primeTts`, `unlockAudioSession`, `unlockTtsFromGesture`.
- **Acceptance Criteria Addressed**: AC-4
- **Test Requirements**:
  - `rule` TR-5.1: `npm run lint && npm run build` avslutter med exit code 0. Evidens: kommando-output.
  - `rule` TR-5.2: Hooken eksponerer `speak` med samme signatur som før. Evidens: TypeScript-kompilasjon.
- **Notes**: `speakRef` må kobles til hookens `speak` slik at kamera-hooken kan bruke den.

## Task 6: Oppdater new-inspection/page.tsx til å bruke hooks
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 4, Task 5
- **Description**:
  - Erstatt inline kamera-logikk med `useInspectionCamera`.
  - Erstatt inline lyd/TTS-logikk med `useInspectionAudio`.
  - Koble `speak` fra audio-hooken til kamera-hookens callback.
  - Fjern original inline-kode for kamera og lyd.
- **Acceptance Criteria Addressed**: AC-3, AC-4, AC-5
- **Test Requirements**:
  - `rule` TR-6.1: `npm run lint && npm run build` avslutter med exit code 0. Evidens: kommando-output.
  - `rule` TR-6.2: `wc -l src/app/hives/\[id\]/new-inspection/page.tsx` viser færre linjer enn før (3734). Evidens: kommando-output.
- **Notes**: Commit separat.

## Task 7: Endelig verifisering og push
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 3, Task 6
- **Description**:
  - Kjør `npm run lint && npm run build` for siste gang.
  - Commit eventuelle gjenværende endringer.
  - Push til `origin/staging`.
- **Acceptance Criteria Addressed**: AC-6
- **Test Requirements**:
  - `rule` TR-7.1: `npm run lint && npm run build` exit code 0. Evidens: kommando-output.
  - `rule` TR-7.2: `git push origin staging` suksessfull. Evidens: kommando-output.
- **Notes**: Ingen push til main.
