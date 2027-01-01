-- ============================================================
-- Migrasjon 113: LEK-Bieakademiet™ — akademi-roller (Task 6)
-- ============================================================
-- Additiv: utvider CHECK-constraint på user_roles.role_key med
-- akademi-rollene. Ingen eksisterende rader påvirkes.
--
-- Roller:
--   bk_instructor   — instruktør (opprette/administrere kurs, vurdere oppgaver)
--   bk_course_admin — kursadministrator (kursstruktur og innhold)
--   bk_certifier    — sertifiserer (fase 2)
-- ============================================================

alter table public.user_roles drop constraint if exists user_roles_role_key_check;

alter table public.user_roles add constraint user_roles_role_key_check
  check (role_key in (
    'kb_curator', 'kb_reviewer',
    'bk_instructor', 'bk_course_admin', 'bk_certifier'
  ));

NOTIFY pgrst, 'reload schema';
