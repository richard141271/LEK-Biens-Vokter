-- ============================================================
-- Migrasjon 99: Legg til 'draft' i varroa_submissions.status CHECK
-- ============================================================
--
-- Koden bruker status 'draft' (kladd) i saveDraft og next-endepunktet,
-- men CHECK-begrensningen i databasen hadde ikke 'draft' med. Dette førte
-- til at "Lagre kladd" feilet stille (status forble 'approved' osv.).
--
-- Additive: bare endrer CHECK-begrensningen, ingen data røres.

alter table public.varroa_submissions
  drop constraint if exists varroa_submissions_status_check;

alter table public.varroa_submissions
  add constraint varroa_submissions_status_check
  check (status in (
    'new',
    'in_progress',
    'draft',
    'review',
    'approved',
    'ready_for_training',
    'sent_to_roboflow',
    'archived',
    'ignored'
  ));
