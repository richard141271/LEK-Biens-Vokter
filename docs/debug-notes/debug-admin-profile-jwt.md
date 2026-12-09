# Debug Session: admin-profile-jwt
- **Status**: [OPEN]
- **Issue**: Admin-passordinnlogging ser ut til å lykkes, men profilsøk feiler med «No suitable key or wrong key type».
- **Debug Server**: Ikke startet ennå
- **Log File**: `.dbg/trae-debug-log-admin-profile-jwt.ndjson`

## Reproduction Steps
1. Åpne staging-adminsiden.
2. Logg inn med en eksisterende adminbruker.
3. Observer at UI viser «Kunne ikke hente brukerprofil» og feilen «No suitable key or wrong key type».

## Hypotheses & Verification
| ID | Hypothesis | Likelihood | Effort | Evidence |
|----|------------|------------|--------|----------|
| A | GoTrue signerer access token med nøkkel/algoritme som PostgREST ikke godtar. | High | Low | Bekreftet konfigurasjonsmismatch: Auth har ES256 og HS256 i `GOTRUE_JWT_KEYS`; offentlige JWKS viser ES256. `JWT_JWKS` har matchende ES256-kid og legacy HS256. PostgREST `PGRST_JWT_SECRET` er kun rå `JWT_SECRET`, ikke JWKS. Compose setter `PGRST_JWT_SECRET: ${JWT_SECRET}`. |
| B | Vercel-klienten bruker anon-nøkkel fra et annet Supabase-prosjekt enn Hetzner. | Medium | Low | Inkonklusiv: aktiv Vercel-bundle peker til Hetzner; API-key-fingerprint er ikke sammenlignet. |
| C | Auth og REST rutes til ulike instanser eller har ulik JWT-konfigurasjon. | Medium | Medium | Delvis avkreftet: begge tjenestene kjører på Hetzner. Ulik JWT-verifiseringskonfigurasjon er bekreftet og forklarer feilen uten å anta feil ruting. |
| D | `profiles`-tabellen, schema exposure eller RLS-policy gir profilfeil. | Low | Low | Ikke hovedårsak: UI viser key-type-feil fra profilforespørselen, som inntreffer ved tokenverifisering. RLS/schema er ikke kontrollert separat. |
| E | Gammel service-worker-cache serverer en bundle med foreldede Supabase-verdier. | Medium | Low | Inkonklusiv: staging-served bundle peker til Hetzner. En eksisterende nettleser-cache er ikke kontrollert. |

## Instrumentation Plan
- Først: les kun metadata og serverlogger for Auth/PostgREST; ikke logg tokens, e-post eller nøkler.
- Hvis eksisterende logger ikke skiller hypotesene: legg kun til minimal, redigert request-statusinstrumentering etter brukerens godkjenning.
- Instrumentering skal aldri rapportere JWT, passord, e-post eller API-nøkler.

## Log Evidence
- Skjermbilde: `signInWithPassword` går videre til profiloppslaget; UI viser «Kunne ikke hente brukerprofil: No suitable key or wrong key type».
- Kildekode: `src/app/admin/page.tsx` logger inn, og gjør deretter `profiles.select('role').eq('id', user.id).single()`.
- Hetzner Auth-image er `supabase/gotrue:v2.197.0`; PostgREST er `postgrest/postgrest:v14.18`.
- Hetzner Auth har `GOTRUE_JWT_KEYS`; nøkkelmetadata viser ES256/EC og HS256/oct. Hemmelige verdier ble ikke skrevet ut.
- `https://api-staging.lekbie.no/auth/v1/.well-known/jwks.json` svarte HTTP 200 med ES256/EC og kid som matcher EC-nøkkelen i Hetzners `JWT_JWKS`.
- Hetzner `JWT_JWKS` inneholder ES256/EC pluss HS256/oct. `PGRST_JWT_SECRET` er satt til legacy `JWT_SECRET`, matcher ikke `JWT_JWKS`, og er ikke JSON/JWKS.
- Aktiv compose-fil setter `PGRST_JWT_SECRET: ${JWT_SECRET}` i stedet for verifier-JWKS.
- Supabase sin offisielle selvhostingsveiledning sier at når asymmetriske Auth-nøkler aktiveres, skal PostgREST bruke `${JWT_JWKS:-${JWT_SECRET}}`; samme JWKS støtter både ES256 og legacy HS256.
- REST-containerens logger hadde ingen forekomster av den eksakte meldingen siste 24 timer; skjermbildet er fortsatt runtime-evidensen for den konkrete forespørselen.

## Verification Conclusion
Bekreftet rotårsak på konfigurasjonsnivå: GoTrue kan signere ES256-token, men PostgREST er konfigurert med kun legacy HS256-secret. PostgREST avviser derfor tokenet ved `profiles`-kallet. Minimal infra-fiks er å gi PostgREST `JWT_JWKS` (som inneholder både ES256-verifier og legacy HS256-key) og starte kun REST-tjenesten på nytt. Ingen app-rebuild eller datamigrering kreves. Fiks og etterkontroll avventer.
