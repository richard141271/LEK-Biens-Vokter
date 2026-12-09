# Debug Session: android-login-stall
- **Status**: [OPEN]
- **Issue**: Dashboard on Samsung Galaxy J3 remains at "Laster oversikt..." and "Sjekker innlogging..." on staging commit `d8d8d50`.
- **Debug Server**: Local listener `http://127.0.0.1:7777`; phone-side HTTP reports cannot be relied on from the HTTPS staging page because of mixed-content blocking.
- **Log File**: `.dbg/trae-debug-log-android-login-stall.ndjson`

## Reproduction Steps
1. Open the staging app in the Samsung Internet browser on the Galaxy J3.
2. Sign in and open the dashboard.
3. Observe the loading stage. Current screenshot remains at "Sjekker innlogging...".

## Hypotheses & Verification
| ID | Hypothesis | Likelihood | Effort | Expected Signal | Evidence |
|----|------------|------------|--------|-----------------|----------|
| A | Supabase session lookup never settles in this browser. | High | Low | Start event with no corresponding completion event. | Pending |
| B | Legacy browser storage/auth locking blocks session lookup. | Medium | Medium | Storage/auth initialization event stalls or reports an exception. | Pending |
| C | The phone cannot complete a request to the staging auth endpoint. | Medium | Low | Request start without completion, or a network error/timeout. | Pending |
| D | A startup exception occurs before the dashboard's existing error handler can render. | Medium | Low | Exception/rejection event before the loading-stage transition. | Pending |

## Instrumentation Design
The first attempt added privacy-safe network events in `src/utils/supabase/client.ts` and `src/app/dashboard/page.tsx`. That collector cannot be reached reliably from the HTTPS mobile page over local HTTP, and the environment blocked installation of a tunnel utility. The current diagnostic approach is to show the exact auth sub-step directly on the loading screen. It records or transmits no user data.

## Log Evidence
No runtime logs collected yet. The user's screenshot confirms the visible stage is "Sjekker innlogging...". A temporary HTTPS tunnel was not created. The diagnostic screen will distinguish the `getUser` server check, the local `getSession` fallback, and timeout handling so a phone screenshot provides useful runtime evidence.

## Changes
- Diagnostic build `71785c9` briefly attempted local HTTP event reporting. This was replaced before asking the user to test; the current source contains no network reporter or private LAN address.
- Current screen-only diagnostic is committed as `cb9948b` on `staging`; lint and production build pass.
- Vercel reports the `cb9948b` staging deployment complete, and the staging HTML banner contains `TESTMILJØ · cb9948b`.
- Production `main` has not been changed.

## Verification Conclusion
Root cause not yet established. Awaiting one reproduction on the active screen-diagnostic deployment. No authentication behavior has been changed.
