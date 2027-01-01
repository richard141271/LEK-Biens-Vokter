-- ============================================================
-- Migrasjon 111: LEK-Bieakademiet™ — læringsmotor (Task 4)
-- ============================================================
-- Additiv. Ingen eksisterende tabeller eller data røres.
--
-- Innhold:
--   1. bk_enrollments
--   2. bk_lesson_progress
--   3. bk_module_progress
--   4. bk_quiz_attempts
--   5. bk_assignment_submissions
--   6. bk_activity_log
--   7. Hjelpefunksjon: bk_can_access_enrollment()
--   8. RLS
-- ============================================================

-- ============================================================
-- 1. bk_enrollments
-- ============================================================
create table if not exists public.bk_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.bk_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  instructor_id uuid references auth.users(id) on delete set null,
  status text not null default 'active'
    check (status in ('active', 'completed', 'withdrawn')),
  access_type text not null default 'admin_grant'
    check (access_type in ('paid', 'admin_grant', 'pilot')),
  enrolled_at timestamptz not null default timezone('utc'::text, now()),
  completed_at timestamptz,
  unique (course_id, user_id)
);

create index if not exists bk_enrollments_user_idx on public.bk_enrollments (user_id);
create index if not exists bk_enrollments_course_idx on public.bk_enrollments (course_id);

-- ============================================================
-- 2. bk_lesson_progress
-- ============================================================
create table if not exists public.bk_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.bk_enrollments(id) on delete cascade,
  lesson_id uuid not null references public.bk_lessons(id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  started_at timestamptz,
  completed_at timestamptz,
  unique (enrollment_id, lesson_id)
);

create index if not exists bk_lesson_progress_enrollment_idx
  on public.bk_lesson_progress (enrollment_id);

-- ============================================================
-- 3. bk_module_progress
-- ============================================================
create table if not exists public.bk_module_progress (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.bk_enrollments(id) on delete cascade,
  module_id uuid not null references public.bk_modules(id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  completed_at timestamptz,
  unique (enrollment_id, module_id)
);

create index if not exists bk_module_progress_enrollment_idx
  on public.bk_module_progress (enrollment_id);

-- ============================================================
-- 4. bk_quiz_attempts
-- ============================================================
create table if not exists public.bk_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.bk_enrollments(id) on delete cascade,
  quiz_id uuid not null references public.bk_quizzes(id) on delete cascade,
  score int not null default 0 check (score between 0 and 100),
  passed boolean not null default false,
  answers jsonb,
  attempted_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_quiz_attempts_enrollment_idx
  on public.bk_quiz_attempts (enrollment_id, quiz_id);

-- ============================================================
-- 5. bk_assignment_submissions
-- ============================================================
create table if not exists public.bk_assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.bk_enrollments(id) on delete cascade,
  assignment_id uuid not null references public.bk_assignments(id) on delete cascade,
  submission_text text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  feedback text,
  submitted_at timestamptz not null default timezone('utc'::text, now()),
  unique (enrollment_id, assignment_id)
);

create index if not exists bk_assignment_submissions_enrollment_idx
  on public.bk_assignment_submissions (enrollment_id);

-- ============================================================
-- 6. bk_activity_log
-- ============================================================
create table if not exists public.bk_activity_log (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.bk_enrollments(id) on delete cascade,
  activity_type text not null
    check (activity_type in ('teori', 'praksis')),
  hours numeric(6,1) not null default 0,
  description text,
  logged_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_activity_log_enrollment_idx
  on public.bk_activity_log (enrollment_id);

-- ============================================================
-- 7. Hjelpefunksjon
-- ============================================================
-- Elev eier påmeldingen, eller brukeren er kursadmin/instruktør/admin.
create or replace function public.bk_can_access_enrollment(p_enrollment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.bk_is_staff()
      or exists (
        select 1 from public.bk_enrollments e
        where e.id = p_enrollment_id and e.user_id = auth.uid()
      );
$$;

grant execute on function public.bk_can_access_enrollment(uuid) to authenticated, service_role;

-- ============================================================
-- 8. RLS
-- ============================================================
alter table public.bk_enrollments enable row level security;
alter table public.bk_lesson_progress enable row level security;
alter table public.bk_module_progress enable row level security;
alter table public.bk_quiz_attempts enable row level security;
alter table public.bk_assignment_submissions enable row level security;
alter table public.bk_activity_log enable row level security;

-- bk_enrollments: eleven ser egen; staff ser alle. Kun staff oppretter/endrer.
drop policy if exists "bk_enrollments_select" on public.bk_enrollments;
create policy "bk_enrollments_select"
  on public.bk_enrollments for select to authenticated
  using (user_id = auth.uid() or instructor_id = auth.uid() or public.bk_is_staff());

drop policy if exists "bk_enrollments_write" on public.bk_enrollments;
create policy "bk_enrollments_write"
  on public.bk_enrollments for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- Progress-tabeller: elev eier egen rad, staff ser/endrer alle.
drop policy if exists "bk_lesson_progress_all" on public.bk_lesson_progress;
create policy "bk_lesson_progress_all"
  on public.bk_lesson_progress for all to authenticated
  using (public.bk_can_access_enrollment(enrollment_id))
  with check (public.bk_can_access_enrollment(enrollment_id));

drop policy if exists "bk_module_progress_all" on public.bk_module_progress;
create policy "bk_module_progress_all"
  on public.bk_module_progress for all to authenticated
  using (public.bk_can_access_enrollment(enrollment_id))
  with check (public.bk_can_access_enrollment(enrollment_id));

drop policy if exists "bk_quiz_attempts_all" on public.bk_quiz_attempts;
create policy "bk_quiz_attempts_all"
  on public.bk_quiz_attempts for all to authenticated
  using (public.bk_can_access_enrollment(enrollment_id))
  with check (public.bk_can_access_enrollment(enrollment_id));

drop policy if exists "bk_assignment_submissions_all" on public.bk_assignment_submissions;
create policy "bk_assignment_submissions_all"
  on public.bk_assignment_submissions for all to authenticated
  using (public.bk_can_access_enrollment(enrollment_id))
  with check (public.bk_can_access_enrollment(enrollment_id));

drop policy if exists "bk_activity_log_all" on public.bk_activity_log;
create policy "bk_activity_log_all"
  on public.bk_activity_log for all to authenticated
  using (public.bk_can_access_enrollment(enrollment_id))
  with check (public.bk_can_access_enrollment(enrollment_id));

NOTIFY pgrst, 'reload schema';
