# LEK-Bieakademiet™ – Implementation Plan

## Oversikt

Planen er delt i **10 faser**. Fase 1–8 dekker første utgave (kursmodell, læringsmotor, kursbigård, diplom). Fase 9 (sertifisering) og Fase 10 (salg/Vipps) er utsatt til fase 2.

Hver fase bygger på forrige. Alle endringer er additive (nye tabeller/kolonner) for å bevare eksisterende funksjonalitet.

---

## Fase 1: Database-grunnmur (kursmodell + læringsmotor + diplom)

### Task 1: Migrasjon — kursmodell (bk_courses, bk_modules, bk_lessons, bk_learning_objectives)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Description**:
  - Opprett `bk_courses` (id, slug, title, description, version, total_hours, practical_hours_min, status, published_at, created_by, updated_at)
  - Opprett `bk_modules` (id, course_id, title, description, sort_order, hours)
  - Opprett `bk_lessons` (id, module_id, title, description, sort_order, hours, lesson_type: 'teori'|'praksis'|'digital')
  - Opprett `bk_learning_objectives` (id, lesson_id, text, sort_order)
  - RLS: autentiserte kan lese `status='published'`; `bk_course_admin`/`bk_instructor`/admin kan skrive.
- **Acceptance Criteria Addressed**: AC-1, AC-8
- **Test Requirements**:
  - `rule` TR-1.1: Migrasjonen kjører uten feil på staging; tabellene eksisterer.
  - `rule` TR-1.2: RLS lar autentiserte lese publiserte kurs, men ikke skrive med mindre de har rollen.

### Task 2: Migrasjon — lenking til Knowledge Core (bk_lesson_entries)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - Opprett `bk_lesson_entries` (lesson_id uuid references bk_lessons, entry_id uuid references kb_entries, sort_order, primary key (lesson_id, entry_id)).
  - **Ingen** innholdskolonner — kun referanse til `kb_entries`.
  - Validering at `kb_entries.status = 'godkjent'` (trigger eller CHECK via funksjon).
  - RLS: samme som kursmodell.
- **Acceptance Criteria Addressed**: AC-1, AC-7
- **Test Requirements**:
  - `rule` TR-2.1: `bk_lesson_entries` har foreign key til `kb_entries.id` og ingen body/statement-kolonner.
  - `rule` TR-2.2: Forsøk å lenke en `kb_entries`-rad med status != 'godkjent' feiler.

### Task 3: Migrasjon — læringsressurser, oppgaver, quiz (bk_resources, bk_assignments, bk_quizzes, bk_quiz_questions, bk_practical_tasks)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - `bk_resources` (id, lesson_id, resource_type: 'bilde'|'video'|'illustrasjon'|'forklaring', url, title, sort_order)
  - `bk_assignments` (id, lesson_id, title, description, assignment_type: 'teori'|'praksis'|'digital', is_required, sort_order)
  - `bk_quizzes` (id, lesson_id, title, passing_score, sort_order)
  - `bk_quiz_questions` (id, quiz_id, question_text, question_type: 'flervalg'|'tekst', options jsonb, correct_answer, sort_order)
  - `bk_practical_tasks` (id, assignment_id, action_type: 'opprett_bigaard'|'inspeksjon'|'varroa'|'dronning'|'yngle'|'styrke'|'helse'|'avlegger', description, validation_config jsonb)
  - RLS: les for alle autentiserte, skriv for kursadmin/instruktør.
- **Acceptance Criteria Addressed**: AC-8, AC-9
- **Test Requirements**:
  - `rule` TR-3.1: Alle tabeller opprettes; `bk_practical_tasks.action_type` har CHECK constraint med lovlige verdier.

### Task 4: Migrasjon — læringsmotor (bk_enrollments, bk_lesson_progress, bk_quiz_attempts, bk_assignment_submissions, bk_activity_log)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 3
- **Description**:
  - `bk_enrollments` (id, course_id, user_id, instructor_id, status: 'active'|'completed'|'withdrawn', access_type: 'paid'|'admin_grant'|'pilot', enrolled_at, completed_at)
  - `bk_lesson_progress` (id, enrollment_id, lesson_id, status: 'not_started'|'in_progress'|'completed', started_at, completed_at, unique (enrollment_id, lesson_id))
  - `bk_module_progress` (id, enrollment_id, module_id, status, completed_at)
  - `bk_quiz_attempts` (id, enrollment_id, quiz_id, score, passed, answers jsonb, attempted_at)
  - `bk_assignment_submissions` (id, enrollment_id, assignment_id, submission_text, status: 'pending'|'approved'|'rejected', reviewed_by, reviewed_at, feedback)
  - `bk_activity_log` (id, enrollment_id, activity_type: 'teori'|'praksis', hours, description, logged_at)
  - RLS: elev kan se/oppdatere egen progresjon; instruktør kan se alle i sine kurs.
- **Acceptance Criteria Addressed**: AC-4, AC-8
- **Test Requirements**:
  - `rule` TR-4.1: En elev kan oppdatere sin egen `bk_lesson_progress` men ikke andres.
  - `rule` TR-4.2: Instruktør kan se alle `bk_assignment_submissions` for kursene han/hun underviser.

### Task 5: Migrasjon — diplom (bk_diplomas, bk_diploma_requirements)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 4
- **Description**:
  - `bk_diplomas` (id, enrollment_id, diploma_number text unique, issued_at, issued_by, pdf_url, verified_at)
  - `bk_diploma_requirements` (id, course_id, requirement_type: 'min_attendance'|'required_activities'|'min_practical_hours', threshold jsonb, description)
  - `bk_diploma_number_seq` sekvens for unike nummer (f.eks. LEK-YYYY-NNNNN).
  - RLS: diplom er lesbar av eieren; utstedelse krever instruktør/admin.
- **Acceptance Criteria Addressed**: AC-4, AC-5
- **Test Requirements**:
  - `rule` TR-5.1: `bk_diplomas.diploma_number` er UNIQUE.
  - `rule` TR-5.2: En `bk_diplomas`-rad kan kun opprettes hvis kravene i `bk_diploma_requirements` for kurset er oppfylt (valideringsfunksjon/RPC).

---

## Fase 2: Roller og tilgang

### Task 6: Utvide user_roles med akademi-roller + RLS
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - Utvid CHECK på `user_roles.role_key` til å inkludere `bk_instructor`, `bk_course_admin`, `bk_certifier`.
  - Opprett RLS-policyer for akademitabeller som bruker `has_role(auth.uid(), 'bk_instructor')` osv.
  - Oppdater `src/lib/access.ts` med hjelpefunksjoner: `isInstructor()`, `isCourseAdmin()`, `isCertifier()`.
  - Oppdater `src/middleware.ts` for å beskytte `/dashboard/academy/admin/*` (krever bk_instructor/bk_course_admin/bk_certifier/admin).
  - Legg akademiet inn som pilot-funksjon i det eksisterende pilot-systemet (`PILOT_FEATURES` via `src/lib/toolbox.ts`); systemadmin har alltid tilgang (FR-36).
  - Sørg for at kursadmin/instruktør kan opprette påmelding manuelt med `access_type` `admin_grant`/`pilot` (gratis tilgang, ingen betaling).
- **Acceptance Criteria Addressed**: AC-6, AC-8, AC-12
- **Test Requirements**:
  - `rule` TR-6.1: En bruker med `bk_instructor`-rolle kan nå `/dashboard/academy/admin`.
  - `rule` TR-6.2: En bruker uten akademi-rolle videresendes fra `/dashboard/academy/admin/*`.

---

## Fase 3: Kursbigård (isolert fra Temadag)

### Task 7: Kursbigård (gjenbruk av `demo_session_id`-mekanismen)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - **Ikke** legg akademi-kolonner på `demo_sessions` og **ikke** koble kursbigården til Temadag-rutene. `demo_sessions` forblir generisk infra; kun mekanismen «tag data med `demo_session_id`» gjenbrukes (FK finnes allerede på `apiaries`/`hives`/`inspections`/`hive_logs` fra migrasjon 87).
  - Opprett `bk_course_farm_templates` (id, course_id, name, config jsonb — struktur, kubetyper, konfigurasjon).
  - Opprett `bk_course_farms` (id, course_id, user_id, template_id, demo_session_id uuid references demo_sessions(id), status, created_at) — kobler kurs + elev + sesjon uten å røre Temadag-tabellen.
  - Lag RPC `bk_start_course_farm(user_id, course_id)` som oppretter en `demo_sessions`-rad (generisk tag) + `bk_course_farms`-rad og kloner malen til `apiaries`/`hives` tagget med `demo_session_id`.
    - Eleven bruker **sin egen konto** (`user_id`) — ingen separat demo-bruker opprettes.
  - Lag RPC `bk_reset_course_farm(demo_session_id)` som sletter alle `apiaries`/`hives`/`inspections`/`hive_logs` med den sesjonen, men beholder `bk_*`-progresjon.
  - Temadag (`/dashboard/admin/temadag`, `/api/demo/*`) røres ikke og skal kunne fjernes uavhengig.
- **Acceptance Criteria Addressed**: AC-2, AC-3, AC-8
- **Test Requirements**:
  - `rule` TR-7.1: `bk_course_farms` kobler kurs + elev + `demo_session_id`; Temadag-sessions og `demo_sessions`-skjemaet er uendret.
  - `rule` TR-7.2: `bk_reset_course_farm` sletter kun rader med gitt `demo_session_id`; reelle data (NULL) er uberørt.

### Task 8: Overgang kurs → reell bigård (kopier struktur, ikke data)
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 7
- **Description**:
  - Lag RPC `bk_create_real_apiary_from_farm(demo_session_id, user_id, new_name)` som:
    - Oppretter en ny `apiaries`-rad (uten `demo_session_id`) for brukeren.
    - Kopierer `hives` (type, navn, konfigurasjon) men **ingen** inspections/hive_logs.
    - Returnerer den nye bigårdens ID.
  - Sikkerhet: RPC kjører som service_role, men validerer at brukeren eier demo_session-en.
- **Acceptance Criteria Addressed**: AC-3, AC-8
- **Test Requirements**:
  - `rule` TR-8.1: Ny bigård har ingen `demo_session_id`.
  - `rule` TR-8.2: Ny bigård har ingen tilknyttede `inspections`-rader.

---

## Fase 4: UI og navigasjon

### Task 9: Akademi-layout og navigasjon
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 6
- **Description**:
  - Opprett `/dashboard/academy` (elev-oversikt: mine kurs, progresjon).
  - Opprett `/dashboard/academy/admin` (instruktør/admin: kursadministrasjon).
  - Opprett `/dashboard/academy/courses/[slug]` (kursdetalj: moduler, leksjoner, progresjon).
  - Opprett `/dashboard/academy/lessons/[id]` (leksjonsvisning: fagartikler, ressurser, oppgaver, quiz).
  - Integrer i eksisterende sidebar-navigasjon.
- **Acceptance Criteria Addressed**: AC-6, AC-9
- **Test Requirements**:
  - `rule` TR-9.1: `/dashboard/academy` er tilgjengelig for alle autentiserte brukere.
  - `rule` TR-9.2: `/dashboard/academy/admin` krever akademi-rolle (redirect ellers).

### Task 10: Elev-progresjonsvisning
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 4, Task 9
- **Description**:
  - Vis kurslisten for eleven med påbegynt/fullført status.
  - Vis modul- og leksjonsprogresjon med prosent fullført.
  - "Fortsett der du slapp" — lenke til neste ufullførte leksjon.
- **Acceptance Criteria Addressed**: AC-8, AC-9
- **Test Requirements**:
  - `rule` TR-10.1: En påmeldt elev ser riktig progresjonsprosent.

### Task 11: Instruktør- og kursadmin-administrasjon
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 6, Task 9
- **Description**:
  - Opprett/rediger kurs, moduler, leksjoner.
  - Lenke fagartikler fra Knowledge Core (søk/velg blant `godkjent`-entries).
  - Administrer påmeldte elever, godkjenn oppgaver.
- **Acceptance Criteria Addressed**: AC-1, AC-7
- **Test Requirements**:
  - `rule` TR-11.1: Kun `godkjente` kb_entries vises i velgeren.

---

## Fase 5: Quiz og oppgavehåndtering

### Task 12: Quiz-funksjonalitet
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 3, Task 4, Task 9
- **Description**:
  - Render quiz-spørsmål (flervalg/tekst).
  - Lagre svar i `bk_quiz_attempts`, regn ut score, sjekk bestått.
  - Oppdater leksjonsprogresjon når quiz er bestått (hvis obligatorisk).
- **Acceptance Criteria Addressed**: AC-8
- **Test Requirements**:
  - `rule` TR-12.1: Et godtatt forsøk lagres i `bk_quiz_attempts` med riktig score.

### Task 13: Oppgaveinnlevering og godkjenning
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 3, Task 4, Task 11
- **Description**:
  - Elev leverer oppgave (`bk_assignment_submissions`).
  - Instruktør godkjenner/avslår med tilbakemelding.
  - Praktiske oppgaver valideres mot reell/kursbigård data (se Task 14).
- **Acceptance Criteria Addressed**: AC-8
- **Test Requirements**:
  - `rule` TR-13.1: En godkjent oppgave oppdaterer elevens progresjon.

---

## Fase 6: Integrasjon med LEK-Biens Vokter (praktiske oppgaver)

### Task 14: Validering av praktiske app-oppgaver
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 7, Task 13
- **Description**:
  - For hver `bk_practical_tasks.action_type`, valider om handlingen er utført:
    - `opprett_bigaard`: sjekk at brukeren har en apiary (reell eller i kursbigården).
    - `inspeksjon`: sjekk at det finnes en inspection for brukerens kube.
    - `varroa`: sjekk at det finnes en varroa-observasjon.
    - osv.
  - Validering skjer både for reell bigård og kursbigård (filtre på `demo_session_id`).
- **Acceptance Criteria Addressed**: AC-2, AC-8, AC-9
- **Test Requirements**:
  - `rule` TR-14.1: En oppgave `opprett_bigaard` markeres som fullført når brukeren har en apiary.

---

## Fase 7: Diplomgenerator

### Task 15: Dynamisk diplom (HTML/CSS → PDF)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 5, Task 10
- **Description**:
  - Bygg HTML/CSS-diplommal basert på designreferansen (mørkegrønn, gull, honningkakemønster, bier).
  - Fyll inn variabler: navn, kursnavn, versjon, dato, sted, omfang, praktiske timer, diplomnummer, utstedelsesdato, kursansvarlig, signatur.
  - Generer PDF (bruk `pdfkit` eller eksisterende PDF-generering i prosjektet — sjekk `src/app/api/print-pdf/route.ts`).
  - QR-kode som peker til verifiseringssiden.
  - API `/api/academy/diplomas/[id]/pdf` for nedlasting.
- **Acceptance Criteria Addressed**: AC-4, AC-5
- **Test Requirements**:
  - `rule` TR-15.1: PDF inneholder ekte tekst (ikke flatt bilde) — verifiser ved å markere tekst.
  - `rule` TR-15.2: QR-koden skanner til en verifiserings-URL.

### Task 16: Diplomatestillinger og verifiseringsside
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 15
- **Description**:
  - `/api/academy/diplomas/[id]/verify` — **offentlig** side (ingen innlogging) som bekrefter ekthet for alle som har lenken/QR-koden.
  - Sjekk at `bk_diplomas.diploma_number` finnes og er gyldig.
  - Vis minimalt med info (navn, kurs, utstedelsesdato) — ikke personopplysninger.
- **Acceptance Criteria Addressed**: AC-5
- **Test Requirements**:
  - `rule` TR-16.1: Verifiseringssiden returnerer 200 for et gyldig nummer og 404 for ugyldig.

---

## Fase 8: Seed — Nybegynnerkursets struktur

### Task 17: Seed kursstruktur (10 moduler)
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 3
- **Description**:
  - Seed `bk_courses` (Nybegynnerkurs i birøkt, v1, 27–50 timer, min 15 praktiske).
  - Seed 10 moduler (bienes biologi, utstyr, året i bigården del 1/2, biehelse, trekkplanter, praktisk arbeid, avleggere, honning, økologisk).
  - Seed grunnleggende leksjoner og læringsmål.
  - (Fagartikler lenkes av instruktør når de er ferdig i Knowledge Core.)
- **Acceptance Criteria Addressed**: AC-9
- **Test Requirements**:
  - `rule` TR-17.1: Kurset har nøyaktig 10 moduler i riktig rekkefølge.

---

## Fase 9: Sertifiseringsmotor (fase 2 — ikke i første utgave)

### Task 18: Sertifisering (utsatt)
- **Status**: `pending`
- **Priority**: low
- **Depends On**: Task 5
- **Description**:
  - `bk_certificates` (id, user_id, certificate_number, issued_at, valid_until, certifier_id, version, status).
  - `bk_competence_areas` (6 områder).
  - `bk_competence_assessments` (kandidat, område, status, vurdert_av).
  - Sertifikatsmal (egen HTML/CSS, forskjellig fra diplom).
  - Verifiseringsside for sertifikater.
- **Acceptance Criteria Addressed**: AC-4 (tilpasset sertifikat)
- **Test Requirements**: TBA ved fase 2-start.
- **Notes**: Ikke inkludert i første utgave. Planlagt for fase 2.

---

## Fase 10: Salg og betaling (fase 2 — ikke i første utgave)

### Task 19: Salgsside og Vipps-betaling (utsatt)
- **Status**: `pending`
- **Priority**: low
- **Depends On**: Task 1, Task 6
- **Description**:
  - Offentlig salgs-/kursside (tittel, beskrivelse, pris, omfang, læringsmål) som vises før påmelding. Publiseres via Admin-«Legg ut kurs» (kurset har pris + utgitt-status).
  - Vipps-betaling; ved fullført betaling opprettes/aktiveres `bk_enrollments` automatisk med `access_type = 'paid'`.
  - Kursadmin kan fortsatt overstyre til gratis tilgang (`admin_grant`/`pilot`).
- **Acceptance Criteria Addressed**: AC-11, AC-12
- **Test Requirements**: TBA ved fase 2-start.
- **Notes**: Ikke i første utgave. Under test er kurset gratis eller svært billig og gis via overstyring.

---

## Avhengighetskart (forenklet)

```
Task 1 (kursmodell) ──┬─→ Task 2 (lenke KB) ──→ Task 11 (admin UI)
                      ├─→ Task 3 (ressurser/oppgaver/quiz) ──→ Task 12, 13
                      ├─→ Task 4 (læringsmotor) ──→ Task 10, 13, 15
                      └─→ Task 7 (kursbigård) ──→ Task 8, 14

Task 6 (roller) ──→ Task 9 (UI), Task 11

Task 5 (diplom) ──→ Task 15, 16
Task 3 + Task 4 ──→ Task 17 (seed)
```

## Risikoanalyse

| Risiko | Sannsynlighet | Konsekvens | Mindring |
|--------|--------------|------------|----------|
| Eksisterende apiaries/hives-skjema ukjent (opprettet utenfor repo) | Medium | Feil i FK-referanser | Verifiser skjema mot staging DB før migrasjon |
| Temadag-funksjonalitet brytes ved utvidelse av demo_sessions | Medium | Temadag slutte å fungere | course_id nullable; bakoverkompatibilitetstest |
| Knowledge Core har for få `godkjente` artikler | Høy | Kurset mangler innhold | Seed kun struktur; innhold fylles etterpå |
| RLS for kompleks for elever/instruktører | Medium | Feil tilgang | Test hver rolle separat; bruk `has_role()`-funksjon |

## Kvalitetssjekk før deploy (per commit)

1. `npm run build` grønt.
2. Migrasjon testet på staging først.
3. Ingen breaking changes i eksisterende tabeller (bare additive kolonner/tabeller).
4. `public/sw.js` ikke med i commit.
