# LEK-Bieakademiet™ – Product Requirements Document

## Oversikt

- **Sammendrag**: Et integrert digitalt lærings-, opplærings- og kompetansesystem for birøktere, bygget på eksisterende LEK-Knowledge Core™ og LEK-Biens Vokter™. Følger birøkteren fra nybegynner til LEK-sertifisert.
- **Formål**: Gi en strukturert, langsiktig opplæringsbane som kombinerer teori, praktisk arbeid i bigården og digital driftskompetanse i LEK-Biens Vokter.
- **Målbrukere**: Elever (nybegynnere og erfarne birøktere), instruktører, kursadministratorer, sertifiserere, systemadministratorer.

## Mål

1. Bygge en kursplattform som henter fagstoff fra **Knowledge Core** (ingen duplisering av fagartikler).
2. Etablere en læringsmotor som sparrer progresjon, timer, oppgaver, quiz og resultater per elev.
3. Integrere kurset med **LEK-Biens Vokter** slik at eleven lærer å bruke appen parallelt med teorien.
4. Skape et skille mellom **kursbigård** (simulert) og **egen bigård** (reell drift) — aldri blandet.
5. Bygge en dynamisk **diplomgenerator** (HTML/CSS → PDF) for kursgjennomføring.
6. Etablere en **sertifiseringsmotor** atskilt fra kursdiplomet.
7. Definere roller: elev, instruktør, kursadministrator, sertifiserer, systemadministrator.

## Ikke-mål

- Ikke bygge en parallell Knowledge Core — bruk eksisterende `kb_*`-tabeller.
- Ikke duplisere fagartikler fra Knowledge Core.
- Ikke blande simulerte kursdata med reelle driftsdata.
- Ikke blande kursdiplom og sertifisering.
- Ikke ødelegge eksisterende funksjonalitet i LEK-Biens Vokter.
- Ikke opprette nye databaser — alt ligger i eksisterende Supabase (public schema).
- Ikke implementere sertifiseringsmotoren i første omgang (fase 2+).
- Ikke bygge åpen salgsside eller Vipps-betaling i første utgave (fase 2).
- Ikke koble kursbigården til Temadag-modulen — Temadag fases ut og skal kunne fjernes uavhengig.

## Bakgrunn og kontekst (eksisterende grunnmur)

### A. LEK-Knowledge Core™ (eksisterer)

Tabeller i `public`-skjema:
- `kb_topics` — hierarkiske fagområder (`parent_id`, `difficulty`, `status`, `sort_order`)
- `kb_entries` — fagartikler (`statement`, `answer`, `body`, `media`, `evidence_level`, `version`, `status`)
- `kb_review` — faglig gjennomgang (`status`: draft, under_gjennomgang, godkjent, utdatert)
- `kb_sources` + `kb_entry_sources` — kilder som delbare rader
- `kb_entry_versions` — historikk (aldri overskrevet, trigger på update)
- `kb_relations` — relasjoner (avhenger_av, motsier, erstatter, relatert, forklarer, konsekvens_av, støttes_av)
- `user_roles` — tilleggsroller (`kb_curator`, `kb_reviewer`)
- RLS: autentiserte kan lese, kurator kan skrive, reviewer kan godkjenne.

### B. Kursbigård / Demo-system (eksisterer)

- `demo_sessions` — sesjonstabell (`token_hash`, `expires_at`, `demo_owner_id`, `created_by`)
- `apiaries`, `hives`, `inspections`, `hive_logs` har alle kolonnen `demo_session_id`
- API: `/api/demo/session/start`, `/api/demo/session/reset`, `/api/demo/write/{apiary,hives,inspection}`
- Oppretter en egen demo-bruker, tagger all data med `demo_session_id`, kan nullstilles uten å påvirke reell drift.
- For tiden knyttet til "Temadag" og krever admin.

### C. Treningsprogresjon (eksisterer, for franchise)

- `franchise_training_progress` — enkel videoprogresjon (`user_id`, `video_id`, `status`, `progress_percent`)

### D. Roller og tilgang (eksisterer)

- `profiles.role` — identitet (beekeeper, admin, mattilsynet, founder, grunneier, …)
- `user_roles` — tilleggsroller (`kb_curator`, `kb_reviewer`); en bruker kan ha flere.
- `src/lib/access.ts` — `getUserRole()`, `isAdminUser()`, `hasRole()`, `hasAccountAccess()`, `resolveAccess()`.
- `src/middleware.ts` — autentisering + admin-rolle-sjekk for `/dashboard/admin/*`.

### E. App-struktur

- Next.js App Router. Admin under `/dashboard/admin/*`. Vanlig dashboard under `/dashboard/*`.
- Apiaries: `apiaries.user_id` (eier) + `demo_session_id`. Hives: `hives.apiary_id` + `demo_session_id`.

## Funksjonelle krav

### Kursmodell
- **FR-1**: Kurs (`bk_courses`) har navn, beskrivelse, versjon, omfang (timer), pris, status, og kan være utgitt eller utkast. Innhold krever aktiv påmelding; utgitt/utkast styrer kun synlighet i Admin og (senere) salgsside.
- **FR-2**: Et kurs har moduler (`bk_modules`), hver modul har leksjoner (`bk_lessons`).
- **FR-3**: Hver leksjon har læringsmål (`bk_learning_objectives`) og kan lenke til fagartikler fra Knowledge Core (`bk_lesson_entries` → `kb_entries.id`) uten å duplisere innhold.
- **FR-4**: En fagartikkel kan brukes i flere kurs/leksjoner (mange-til-mange).
- **FR-5**: Leksjoner kan ha oppgaver (`bk_assignments`), quiz (`bk_quizzes` + `bk_quiz_questions`), og praktiske app-oppgaver (`bk_practical_tasks`).

### Læringsmotor
- **FR-6**: En elev kan registreres på et kurs (`bk_enrollments`) med tilgangstype (`paid`|`admin_grant`|`pilot`). Kursadmin/instruktør kan opprette påmelding **uten betaling** (overstyring). Betaling via Vipps kommer i fase 2.
- **FR-7**: System registrerer påbegynte/fullførte leksjoner (`bk_lesson_progress`), moduler (`bk_module_progress`), og samlet kursprogresjon.
- **FR-8**: Quizresultater lagres (`bk_quiz_attempts`).
- **FR-9**: Praktiske oppgaver kan godkjennes av instruktør (`bk_assignment_submissions`).
- **FR-10**: System registrerer teoretiske og praktiske timer (`bk_activity_log`).
- **FR-11**: Progresjonstilstander: `started`, `in_progress`, `completed`, `passed`, `approved_by_instructor`.
- **FR-12**: Elev har oversikt over egen progresjon. Instruktør har oversikt over sine kursdeltakere.

### Kursbigård og dataseparasjon
- **FR-13**: Et kurs kan ha en tilknyttet kursbigård (utvider eksisterende `demo_sessions` med `course_id`).
- **FR-14**: Kursbigården kan nullstilles uten å påvirke elevens kursprogresjon eller reelle driftsdata.
- **FR-15**: En elev kan gjøre praktiske oppgaver enten i kursbigården eller i egen reell bigård.
- **FR-16**: Overgang fra kurs til reell drift: eleven kan opprette en ny reell bigård basert på kurs-oppsett (struktur, kubetyper, konfigurasjon), men ingen simulerte inspeksjoner/observasjoner overføres.
- **FR-17**: Reelle driftsdata kan aldri slettes gjennom kursfunksjoner.

### Integrasjon med LEK-Biens Vokter
- **FR-18**: Praktiske app-oppgaver (`bk_practical_tasks`) refererer til handlinger i Biens Vokter (opprette bigård, inspeksjon, varroakontroll, osv.).
- **FR-19**: Når en elev fullfører en praktisk oppgave, valideres handlingen mot reell data (inspeksjon opprettet, varroa-registrering, etc.) for egen bigård, eller mot kursbigårdens data.

### Diplom
- **FR-20**: Dynamisk diplomgenerator (HTML/CSS-mal → PDF) med variabler: navn, kursnavn, kursversjon, dato, sted, kursomfang, praktiske timer, diplomnummer, utstedelsesdato, kursansvarlig, signatur.
- **FR-21**: Diplomet utstedes KUN når definerte kurskrav er oppfylt (min. 80% deltakelse, obligatoriske aktiviteter, praktiske timer).
- **FR-22**: Hvert diplom får unikt diplomnummer + QR-kode + verifiserbar side.
- **FR-23**: Diplom kan lastes ned, skrives ut, hentes fra profil, deles.
- **FR-24**: Diplom og sertifikat lagres separat (`bk_diplomas` vs `bk_certificates`).

### Sertifisering (fase 2, ikke i første utgave)
- **FR-25**: Sertifisering er atskilt fra kursdiplom.
- **FR-26**: Kompetanseområder: biologisk forståelse, driftskompetanse, biehelse, inspeksjonskompetanse, honningproduksjon, ansvarlig birøkt.
- **FR-27**: Vurdering gjennom teoretisk prøve, praktisk ferdighetsvurdering, dokumentert erfaring, instruktørvurdering.
- **FR-28**: Sertifikat har unikt nummer, utstedelsesdato, versjon, sertifisør, gyldighetsstatus, historikk.

### Roller
- **FR-29**: Roller via `user_roles`: `bk_instructor`, `bk_course_admin`, `bk_certifier` (admin har alltid tilgang).
- **FR-30**: Elev = standard bruker (profiles.role = beekeeper) med et kurs-deltakelse. Ingen spesiell rolle trengs.
- **FR-31**: Instruktør kan opprette/administrere kurs, følge opp elever, vurdere oppgaver, utstede diplom.
- **FR-32**: Kursadministrator administrerer kursstruktur og innhold.
- **FR-33**: Sertifiserer vurdere kandidater og godkjenner sertifisering.
- **FR-34**: Tilgang styres av rolle; kun autoriserte roller ser admin-grensesnitt for akademiet.
- **FR-36**: Kurs er gated bak pilot-systemet (`is_pilot_user` + `feature_overrides`); systemadmin har alltid tilgang. Kursadmin/instruktør kan gi pilot-/gratistilgang til enkeltbrukere.
- **FR-37 (fase 2)**: Salgsside («Legg ut kurs») og Vipps-betaling aktiveres når kurset skal selges. Fram til da gis tilgang via overstyring.

## Ikke-funksjonelle krav

- **NFR-1**: All ny funksjonalitet bruker eksisterende `public`-schema i Supabase. Ingen nye databaser.
- **NFR-2**: RLS-policyer på alle nye tabeller. Personopplysninger beskyttes.
- **NFR-3**: Kursinnhold kan versjoneres; historisk gjennomføring bevares.
- **NFR-4**: Endringer i Knowledge Core-artikler overskriver ikke historisk kursdokumentasjon (lenke til spesifikk versjon eller snapshot).
- **NFR-5**: Alle godkjenninger (diplom, sertifikat, oppgavegodkjenning) loggføres med hvem og når.
- **NFR-6**: Eksisterende funksjonalitet i Biens Vokter må forbli intakt (ingen breaking changes).
- **NFR-7**: Bygg (`npm run build`) må være grønt før hver deploy.

## Begrensninger

- **Teknisk**: Next.js App Router, Supabase (PostgreSQL + RLS), TypeScript, Tailwind. Ingen nye eksterne tjenester (self-hosted).
- **Forretning**: Første kurs er Nybegynnerkurs i birøkt (10 moduler etter Studieplan 415). Fase 1 dekker kursmodell, læringsmotor, kursbigård, diplom. Sertifisering er fase 2.
- **Avhengigheter**: Eksisterende `kb_*`-tabeller (Knowledge Core), `demo_sessions` (kursbigård), `user_roles` (roller), `apiaries/hives/inspections/hive_logs` (driftsdata), `src/lib/access.ts` (tilgang).

## Antakelser

- `apiaries`, `hives`, `inspections`, `hive_logs`-tabellene eksisterer i `public`-skjema (opprettet utenfor repoets migrasjoner, men bekreftet gjennom migrasjoner som refererer dem).
- Knowledge Core (`kb_*`) har tilstrekkelig struktur for å bygge kurs på. Faginnhold fylles av kurator/instruktør.
- Demo-systemet kan utvides til kursbruk (legge til `course_id` på `demo_sessions`) uten å ødelegge Temadag-funksjonaliteten.

## Beslutninger (avklart med produkteier)

- **Kursbigård – konto**: Eleven bruker **sin egen konto**. Kursbigården holdes adskilt fra reell drift ved at all simulert data tagges med `demo_session_id`; ingen separat demo-bruker opprettes per elev. Dataseparasjonen sikres av `demo_session_id`-filteret (se AC-2).
- **Hvem kan opprette kurs**: **Både `bk_course_admin` og `bk_instructor`** kan opprette og administrere kurs. Systemadmin har alltid tilgang.
- **Diplomverifisering**: Verifiseringssiden er **åpen for alle som har lenken eller skanner QR-koden** — ingen innlogging kreves. Siden viser kun minimal, ikke-sensitiv informasjon.
- **Kurstilgang — ikke åpne kurs**: Kursinnhold er **ikke åpent**. Tilgang krever en **aktiv påmelding** (`bk_enrollments`). En åpen salgs-/kursside (tittel, beskrivelse, pris, omfang, læringsmål) kan senere publiseres via Admin-«Legg ut kurs», men bygges **ikke** i første utgave — kun datamodellen (pris, omfang, utgitt/utkast) klargjøres nå.
- **Fase 1-tilgang (pilot)**: Kurs gated bak det eksisterende pilot-systemet (`is_pilot_user` + `feature_overrides`). Kursadmin/instruktør kan gi **gratis tilgang / overstyre** (tilgangstype `admin_grant`/`pilot`). Under test er kurset gratis eller svært billig.
- **Betaling (fase 2)**: **Vipps** integreres når kurset skal selges. Ikke del av første utgave.
- **Temadag-uavhengighet**: Kursbigården bygges **ikke** oppå Temadag-modulen. Kun mekanismen «tag data med `demo_session_id`» gjenbrukes. Temadag fases ut og skal kunne fjernes uten å påvirke akademiet.

## Akseptkriterier

### AC-1: Kursmodell bygger på Knowledge Core uten duplisering
- **Type**: `rule`
- **Gitt**: En fagartikkel eksisterer i `kb_entries`.
- **Når**: En instruktør lenker artikkelen til en leksjon.
- **Så**: Leksjonen refererer til `kb_entries.id` via `bk_lesson_entries` — ingen kopi av innholdet lages.
- **Pass Condition**: `bk_lesson_entries` har foreign key til `kb_entries.id`; ingen `body`- eller `statement`-kolonner i `bk_lesson_entries`.
- **Bevis**: Database-spørring som viser `bk_lesson_entries.entry_id` → `kb_entries.id`.

### AC-2: Kursbigård-data er atskilt fra reell drift
- **Type**: `rule`
- **Gitt**: En elev jobber i en kursbigård (data med `demo_session_id` satt).
- **Når**: Kursbigården nullstilles.
- **Så**: Reelle driftsdata (apiaries/hives/inspections uten `demo_session_id`) forblir uberørt.
- **Pass Condition**: En spørring etter `apiaries` uten `demo_session_id` returnerer samme rader før og etter nullstilling.
- **Bevis**: Før/etter-spørring på staging.

### AC-3: Overgang kurs → reell bigård kopierer ikke simulerte data
- **Type**: `rule`
- **Gitt**: En elev har en kursbigård med simulerte inspeksjoner.
- **Når**: Eleven oppretter en reell bigård basert på kursoppsettet.
- **Så**: Den nye bigården har struktur/kubetyper/konfigurasjon fra kursen, men ingen inspeksjoner, observasjoner eller logger overført.
- **Pass Condition**: Ny bigård har `inspections`-rad som er tom.
- **Bevis**: DB-spørring på den nye bigården.

### AC-4: Diplom utstedes kun når kravene er oppfylt
- **Type**: `rule`
- **Gitt**: En elev som ikke har oppfylt kurskravene (f.eks. under 80% deltakelse).
- **Når**: Systemet prøver å generere et diplom.
- **Så**: Ingen diplom genereres; en klar melding forteller hva som mangler.
- **Pass Condition**: `bk_diplomas` får ingen rad for eleven før alle krav er godkjent.
- **Bevis**: Test med en elev som mangler krav.

### AC-5: Diplom er dynamisk generert (ikke statisk bilde)
- **Type**: `rule`
- **Gitt**: Et gyldig diplom.
- **Når**: Diplomet lastes ned som PDF.
- **Så**: PDF-en inneholder ekte tekst (navn, kursnavn, dato, nummer) og en QR-kode, ikke et flatt bilde.
- **Pass Condition**: PDF kan velges/kopieres tekst fra; QR-kode skanner til verifiseringssiden.
- **Bevis**: Åpne generert PDF, marker tekst, skann QR.

### AC-6: Tilgang til admin-akademiet er rollebeskyttet
- **Type**: `rule`
- **Gitt**: En bruker uten `bk_instructor`/`bk_course_admin`/`bk_certifier`/`admin`-rolle.
- **Når**: Brukeren prøver å nå `/dashboard/academy/admin/*`.
- **Så**: Brukeren videresendes (uten tilgang).
- **Pass Condition**: HTTP 307/redirect til dashboard eller 403.
- **Bevis**: Test med en vanlig bruker.

### AC-7: Kun godkjente Knowledge Core-artikler kan lenkes til kurs
- **Type**: `rule`
- **Gitt**: En `kb_entries`-rad med status `draft` eller `under_gjennomgang`.
- **Når**: En instruktør prøver å lenke den til en leksjon.
- **Så**: Lenking blokkeres (kun `godkjent`-status tillates).
- **Pass Condition**: `bk_lesson_entries` kan kun referere til `kb_entries` hvor `status = 'godkjent'` (DB-constraint eller sjekk i app).
- **Bevis**: Forsøk å lenke en draft-artikkel.

### AC-8: Eksisterende Biens Vokter-funksjonalitet er intakt
- **Type**: `rule`
- **Gitt**: Alle eksisterende sider/API-er i Biens Vokter.
- **Når**: Akademiets migrasjoner er kjørt og appen bygget.
- **Så**: `npm run build` er grønt, og eksisterende sider (apiaries, hives, inspections, varroascan, admin) fungerer som før.
- **Pass Condition**: `npm run build` exit 0; manuell sjekk av hovedsider.
- **Bevis**: Byggelogg + manuell testing.

### AC-9: Pedagogisk gjennomføring av nybegynnerkurset
- **Type**: `rubric`
- **Dimensjon**: Tilpasset nybegynnere, kombinasjon teori/praksis/digital kompetanse
- **Skala**: 1–5
- **Anchors**: 1 = kun teori, ingen struktur; 3 = 10 moduler til stede, grunnleggende oppgaver; 5 = 10 moduler med læringsmål, praktiske app-oppgaver koblet til Biens Vokter, quiz, tydelig progresjon
- **Pass Threshold**: >= 4
- **Bevis**: Manuell gjennomgang av kursstrukturen.

### AC-10: Skalerbarhet og vedlikehold
- **Type**: `rubric`
- **Dimensjon**: Arkitekturen støtter flere kurs, versjonering og framtidig sertifisering
- **Skala**: 1–5
- **Anchors**: 1 = hardkodet for ett kurs; 3 = generell kursmodell men liten fleksibilitet; 5 = kurs/modul/leksjon-model med versjonering, utvidbart for sertifisering, ingen hardkoding
- **Pass Threshold**: >= 4
- **Bevis**: Kodegjennomgang og database-skjema.

### AC-11: Kursinnhold krever aktiv påmelding
- **Type**: `rule`
- **Gitt**: En innlogget bruker **uten** aktiv `bk_enrollments`-rad for kurset.
- **Når**: Brukeren prøver å åpne en leksjon i kurset.
- **Så**: Leksjonsinnholdet vises ikke; brukeren får melding om å melde seg på.
- **Pass Condition**: Ingen leksjonsinnhold returneres uten en aktiv påmelding (`status = 'active'`).
- **Bevis**: Test med bruker uten påmelding.

### AC-12: Kursadmin kan gi gratis tilgang
- **Type**: `rule`
- **Gitt**: En elev uten påmelding.
- **Når**: Kursadmin/instruktør oppretter påmelding manuelt.
- **Så**: Påmeldingen opprettes med tilgangstype `admin_grant`/`pilot` uten betaling, og eleven får tilgang.
- **Pass Condition**: `bk_enrollments`-rad finnes med `access_type` != `paid` og `status = 'active'`.
- **Bevis**: DB-spørring + innlogget elev ser kurset.
