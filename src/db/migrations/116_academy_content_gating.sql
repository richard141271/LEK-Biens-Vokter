-- ============================================================
-- Migrasjon 116: LEK-Bieakademiet™ — innholdsgating (AC-11)
-- ============================================================
-- KursINNHOLD (fagartikler, ressurser, quiz-spørsmål, oppgavetekst)
-- skal kun være lesbart for elever med AKTIV påmelding (eller staff).
-- KursSTRUKTUR (tittel/beskrivelse/modul/leksjon-metadata) er fortsatt
-- lesbar for publiserte kurs, slik at en kursside kan vises før påmelding.
--
-- Additiv: definerer på nytt hjelpefunksjoner + strammer select-policyer.
-- ============================================================

-- ============================================================
-- 1. Hjelpefunksjon: er leksjonsinnholdet lesbart for brukeren?
-- ============================================================
create or replace function public.bk_lesson_content_readable(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.bk_is_staff()
      or exists (
        select 1
        from public.bk_lessons l
        join public.bk_modules m on m.id = l.module_id
        join public.bk_courses c on c.id = m.course_id
        join public.bk_enrollments e
          on e.course_id = c.id
         and e.user_id = auth.uid()
         and e.status <> 'withdrawn'
        where l.id = p_lesson_id and c.status = 'published'
      );
$$;

grant execute on function public.bk_lesson_content_readable(uuid) to authenticated, service_role;

-- ============================================================
-- 2. Redefiner quiz-/oppgave-lesbarhet til innholdsgating
-- ============================================================
create or replace function public.bk_quiz_is_readable(p_quiz_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.bk_is_staff()
      or exists (
        select 1 from public.bk_quizzes q
        where q.id = p_quiz_id and public.bk_lesson_content_readable(q.lesson_id)
      );
$$;

create or replace function public.bk_assignment_is_readable(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.bk_is_staff()
      or exists (
        select 1 from public.bk_assignments a
        where a.id = p_assignment_id and public.bk_lesson_content_readable(a.lesson_id)
      );
$$;

-- ============================================================
-- 3. Stram select-policyene for innholdstabellene
-- ============================================================
-- bk_resources (fagressurser)
drop policy if exists "bk_resources_select" on public.bk_resources;
create policy "bk_resources_select"
  on public.bk_resources for select to authenticated
  using (public.bk_lesson_content_readable(lesson_id));

-- bk_assignments (oppgavetekst er innhold)
drop policy if exists "bk_assignments_select" on public.bk_assignments;
create policy "bk_assignments_select"
  on public.bk_assignments for select to authenticated
  using (public.bk_lesson_content_readable(lesson_id));

-- bk_quizzes
drop policy if exists "bk_quizzes_select" on public.bk_quizzes;
create policy "bk_quizzes_select"
  on public.bk_quizzes for select to authenticated
  using (public.bk_lesson_content_readable(lesson_id));

-- bk_lesson_entries (fagartikler fra Knowledge Core)
drop policy if exists "bk_lesson_entries_select" on public.bk_lesson_entries;
create policy "bk_lesson_entries_select"
  on public.bk_lesson_entries for select to authenticated
  using (public.bk_lesson_content_readable(lesson_id));

NOTIFY pgrst, 'reload schema';
