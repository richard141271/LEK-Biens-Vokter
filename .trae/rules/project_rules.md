## Arbeidsflyt

- Når en leveranse er ferdig (lint + build grønt), skal endringene alltid committes og pushes til GitHub (origin/staging) før svaret avsluttes.
- Det skal aldri merges/pushes til origin/main uten at brukeren ber spesifikt om det.
- Når brukeren ber om å legge en testet leveranse på produksjon, skal origin/main og origin/staging peke på nøyaktig samme commit (100 % like). Det som går til produksjon skal være nøyaktig det som er testet i staging.
  - Standard: fast-forward av main til staging (ingen merge-commit).
  - Hvis main har diverget: bruk force-with-lease for å sette main lik staging, men bare når brukeren eksplisitt ber om det.
- Main endres aldri uten brukerens uttrykkelige ordre.
- Staging og main trenger ikke være identiske til enhver tid — kun når en leveranse skal ut i produksjon.

## PROD-REGEL (KAN IKKE BRYTES)

**Standardarbeidsmodus = KUN STAGING.**

- TRAE jobber, tester og ruller ut **kun til staging**.
- TRAE rører **aldri** `main`, prod-serveren eller prod-databasen på eget initiativ.
- TRAE nevner **aldri** prod, spør **aldri** om prod, og foreslår **aldri** prod på eget initiativ.
- Brukeren skal aldri trenge å vite forskjellen på push / merge / fast-forward / deploy — det er TRAEs ansvar.

**Ett og bare ett ord åpner prod: "Push til prod".**

Når — og bare når — brukeren sier **"Push til prod"**, gjør TRAE *alt* som trengs slik at prod blir nøyaktig lik det som er testet i staging:
1. Fast-forward `main` → `staging` (ingen merge-commit).
2. Push `main` til GitHub.
3. Rulle ut prod-containeren på serveren.
4. Sjekke at prod- og staging-peker på samme commit.

Ingen annet uttrykk fra brukeren (f.eks. "deploy", "release", "prod") skal tolkes som tillatelse til å røre prod — kun den eksakte setningen **"Push til prod"**.

## Endringshåndtering (KAN IKKE BRYTES)

- **Én oppgave om gangen.** Forklar planen *før* du gjør noe.
- Aldri bundle urelaterte endringer i samme commit/deploy.
- Vent på godkjenning av planen før du starter en oppgave. Når planen er godkjent, gjennomfør hele oppgaven uten å be om GO underveis.
- Alt testes i staging først. Prod røres kun etter eksplisitt godkjenning.
- Self-hosted for ALT. Ingen Vercel eller andre eksterne tjenester for BV.
- Ikke bygg om appen, endre kode eller infrastruktur utenfor oppgavens avgrensede omfang.

## Kvalitetsprisippet (KAN IKKE BRYTES)

- **Aldri la noe være halvferdig.** Alt som startes skal ferdigstilles HELT innenfor den oppgaven.
- **Fiks problemet ved roten, aldri symptomet.** Hvis noe vises feil, er det datakilden eller genereringslogikken som er feil — ikke visningslaget.
- **Ingen snarveier.** En midlertidig "hack" som løser symptomet er ikke godkjent.
- **Én kilde til sannhet overalt.** Hvis en verdi genereres på flere steder, må det samles til ét sted (helst DB-trigger, ellers én klientfunksjon).
- Forårsakssjekk: før en leveranse avgjøres, svar på "hvorfor skjedde dette?" og "hvilken kilde er det som er feil?".

## Autonomi og grenser

Målet er maksimal teknisk selvstendighet innenfor trygge, godkjente rammer. Brukeren er produkteier — ikke teknisk operatør. Arbeidet skal flyte uten unødvendige avbrytelser.

**Før oppgave-start:**
- Forklar planen og få godkjenning før du starter en oppgave.

**Når planen er godkjent:**
- Gjennomfør **hele oppgaven** uten å be om GO for hvert steg.
- Ikke stopp for å spørre om tekniske valg du selv har kompetanse til å avgjøre.

**STOPP og spør (kun ved kritiske forhold):**
- Før produksjonsendringer.
- Før irreversible handlinger.
- Ved risiko for datatap.
- Før endringer i sikkerhet eller tilgangskontroll.
- Main endres aldri uten uttrykkelig ordre.

**Produktvalg og prioriteringer:**
- Beslutninger som krever brukerens vurdering (produktvalg, prioriteringer, omfang) legges frem for brukeren.

**Ikke gjør på eget initiativ:**
- Ikke start nye eller uvedkommende oppgaver, forbedringer, refaktorering eller funksjoner.

## Sikkerhetskopiering (TRAEs ansvar)

Før store refaktoreringer og risikofylte endringer skal en **3-2-1-backup** utføres. Dette er TRAEs ansvar — ikke brukerens.

Backup skal omfatte:
1. Én kopi på serveren.
2. Én lokal kopi på Mac.
3. Én kopi i vår eksterne backupløsning i Tyskland.

TRAE skal selv gjennomføre backupen og kontrollere at kopiene faktisk kan brukes til gjenoppretting.

## Ferdig-sjekkliste (må være grønn før svaret avsluttes)

1. `npm run build` er grønt.
2. `public/sw.js` er IKKE med i commit.
3. Pushet til `origin/staging`.
4. Deployet — container kjører på staging.
5. Alle DB-migrasjoner i koden er faktisk kjørt på riktig miljø.
6. Prod-serveren har ingen untracked filer som blokkerer `git pull`.
7. Prod og staging peker på samme commit (kun når brukeren ber om merge til main).

## Sannhets-register (hvor sannheten bor)

| Sannhet | Én kilde |
|---|---|
| Rolle | `getUserRole()` i `src/lib/access.ts` |
| E-post | `auth.users` — aldri i `profiles` |
| Hvilken konto man ser | `lek_active_owner_id` + validering i `AccountContextBanner` |
| Dato/oppgave-logikk | `src/lib/task-dates.ts` |
| Bildebehandling | `normalizeImage` i `src/utils/image.ts` |
| Pilot-funksjoner | `PILOT_FEATURES` i `src/lib/pilot.ts` |
| DB-migrasjoner | `src/db/migrations/` + `scripts/apply-migration.sh` |
