-- ============================================================
-- Migrasjon 110: LEK-Bieakademiet™ — ressurser, oppgaver, quiz (Task 3)
-- ============================================================
-- Additiv. Ingen eksisterende tabeller eller data røres.
--
-- Innhold:
--   1. bk_resources        — læringsressurser (bilde/video/illustrasjon/forklaring)
--   2. bk_assignments      — oppgaver (teori/praksis/digital)
--   3. bk_quizzes          — quiz per leksjon
--   4. bk_quiz_questions   — spørsmål (flervalg/tekst)
--   5. bk_practical_tasks  — praktiske app-oppgaver
--   6. Hjelpefunksjoner for lesbarhet (security definer — unngår RLS-rekursjon)
--   7. RLS
-- ============================================================

-- ============================================================
-- 1. bk_resources
-- ============================================================
create table if not exists public.bk_resources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.bk_lessons(id) on delete cascade,
  resource_type text not null
    check (resource_type in ('bilde', 'video', 'illustrasjon', 'forklaring')),
  url text,
  body text,
  title text,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_resources_lesson_idx
  on public.bk_resources (lesson_id, sort_order);

-- ============================================================
-- 2. bk_assignments
-- ============================================================
create table if not exists public.bk_assignments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.bk_lessons(id) on delete cascade,
  title text not null,
  description text,
  assignment_type text not null default 'teori'
    check (assignment_type in ('teori', 'praksis', 'digital')),
  is_required boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_assignments_lesson_idx
  on public.bk_assignments (lesson_id, sort_order);

-- ============================================================
-- 3. bk_quizzes
-- ============================================================
create table if not exists public.bk_quizzes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.bk_lessons(id) on delete cascade,
  title text not null,
  passing_score int not null default 80 check (passing_score between 0 and 100),
  is_required boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_quizzes_lesson_idx
  on public.bk_quizzes (lesson_id, sort_order);

-- ============================================================
-- 4. bk_quiz_questions
-- ============================================================
create table if not exists public.bk_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.bk_quizzes(id) on delete cascade,
  question_text text not null,
  question_type text not null default 'flervalg'
    check (question_type in ('flervalg', 'tekst')),
  options jsonb,
  correct_answer text,
  sort_order int not null default 0
);

create index if not exists bk_quiz_questions_quiz_idx
  on public.bk_quiz_questions (quiz_id, sort_order);

-- ============================================================
-- 5. bk_practical_tasks
-- ============================================================
create table if not exists public.bk_practical_tasks (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.bk_assignments(id) on delete cascade,
  action_type text not null
    check (action_type in (
      'opprett_bigaard', 'inspeksjon', 'varroa', 'dronning',
      'yngle', 'styrke', 'helse', 'avlegger'
    )),
  description text,
  validation_config jsonb,
  sort_order int not null default 0
);

create index if not exists bk_practical_tasks_assignment_idx
  on public.bk_practical_tasks (assignment_id, sort_order);

-- ============================================================
-- 6. Hjelpefunksjoner
-- ============================================================
-- Er brukeren kursadmin eller instruktør? (has_role() dekker også admin.)
create or replace function public.bk_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'bk_course_admin')
      or public.has_role(auth.uid(), 'bk_instructor');
$$;

-- Kan brukeren lese en leksjon? (staff, eller leksjon i publisert kurs)
create or replace function public.bk_lesson_is_readable(p_lesson_id uuid)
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
        where l.id = p_lesson_id and c.status = 'published'
      );
$$;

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
        where q.id = p_quiz_id and public.bk_lesson_is_readable(q.lesson_id)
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
        where a.id = p_assignment_id and public.bk_lesson_is_readable(a.lesson_id)
      );
$$;

grant execute on function public.bk_is_staff() to authenticated, service_role;
grant execute on function public.bk_lesson_is_readable(uuid) to authenticated, service_role;
grant execute on function public.bk_quiz_is_readable(uuid) to authenticated, service_role;
grant execute on function public.bk_assignment_is_readable(uuid) to authenticated, service_role;

-- ============================================================
-- 7. RLS
-- ============================================================
alter table public.bk_resources enable row level security;
alter table public.bk_assignments enable row level security;
alter table public.bk_quizzes enable row level security;
alter table public.bk_quiz_questions enable row level security;
alter table public.bk_practical_tasks enable row level security;

-- bk_resources
drop policy if exists "bk_resources_select" on public.bk_resources;
create policy "bk_resources_select"
  on public.bk_resources for select to authenticated
  using (public.bk_lesson_is_readable(lesson_id));

drop policy if exists "bk_resources_write" on public.bk_resources;
create policy "bk_resources_write"
  on public.bk_resources for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- bk_assignments
drop policy if exists "bk_assignments_select" on public.bk_assignments;
create policy "bk_assignments_select"
  on public.bk_assignments for select to authenticated
  using (public.bk_lesson_is_readable(lesson_id));

drop policy if exists "bk_assignments_write" on public.bk_assignments;
create policy "bk_assignments_write"
  on public.bk_assignments for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- bk_quizzes
drop policy if exists "bk_quizzes_select" on public.bk_quizzes;
create policy "bk_quizzes_select"
  on public.bk_quizzes for select to authenticated
  using (public.bk_lesson_is_readable(lesson_id));

drop policy if exists "bk_quizzes_write" on public.bk_quizzes;
create policy "bk_quizzes_write"
  on public.bk_quizzes for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- bk_quiz_questions
drop policy if exists "bk_quiz_questions_select" on public.bk_quiz_questions;
create policy "bk_quiz_questions_select"
  on public.bk_quiz_questions for select to authenticated
  using (public.bk_quiz_is_readable(quiz_id));

drop policy if exists "bk_quiz_questions_write" on public.bk_quiz_questions;
create policy "bk_quiz_questions_write"
  on public.bk_quiz_questions for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- bk_practical_tasks
drop policy if exists "bk_practical_tasks_select" on public.bk_practical_tasks;
create policy "bk_practical_tasks_select"
  on public.bk_practical_tasks for select to authenticated
  using (public.bk_assignment_is_readable(assignment_id));

drop policy if exists "bk_practical_tasks_write" on public.bk_practical_tasks;
create policy "bk_practical_tasks_write"
  on public.bk_practical_tasks for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

NOTIFY pgrst, 'reload schema';
