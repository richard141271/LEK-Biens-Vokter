## Arbeidsflyt

- Når en leveranse er ferdig (lint + build grønt), skal endringene alltid committes og pushes til GitHub (origin/staging) før svaret avsluttes.
- Det skal aldri merges/pushes til origin/main uten at brukeren ber spesifikt om det.
- Når brukeren ber om å «merge til main», skal resultatet være at origin/main og origin/staging peker på nøyaktig samme commit (100% like).
  - Standard: fast-forward av main til staging (ingen merge-commit).
  - Hvis main har diverget: bruk force-with-lease for å sette main lik staging, men bare når brukeren eksplisitt ber om det.

## Prosjektisolasjon (KAN IKKE BRYTES)

- **Dette er LEK-Biens Vokter™️ (BV)-repoet.** Rwanda er et helt eget, uavhengig prosjekt i eget repo.
- Aldri endre, peke på, eller påvirke Rwanda-prosjektet på noen måte.
- Trenger du noe fra Rwanda (funksjon, komponent, endring): **send en forespørsel til brukeren** — gjør det aldri selv.
- Ingen Rwanda-kode kopieres inn i BV uten eksplisitt samtykke.
- Denne regelen gjelder i begge retninger (Rwanda-agenten har samme regel mot BV).
- Er du usikker på om noe hører til BV eller Rwanda: spør brukeren, ikke gjør noe.

## Endringshåndtering (KAN IKKE BRYTES)

- **Én oppgave om gangen.** Forklar planen *før* du gjør noe.
- Aldri bundle urelaterte endringer i samme commit/deploy.
- Vent på bekreftelse fra brukeren før du går videre til neste steg.
- Alt testes i staging først. Prod røres kun etter eksplisitt godkjenning.
- Self-hosted for ALT. Ingen Vercel eller andre eksterne tjenester for BV.
