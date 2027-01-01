-- ============================================================
-- Migrasjon 108: LEK-Bieakademiet™ — kursmodell (Task 1)
-- ============================================================
-- Additiv: nye tabeller for kurs, moduler, leksjoner og læringsmål.
-- Ingen eksisterende tabeller eller data røres.
--
-- Innhold:
--   1. bk_courses             — kurs (versjon, omfang, pris, status)
--   2. bk_modules             — moduler i et kurs
--   3. bk_lessons             — leksjoner i en modul
--   4. bk_learning_objectives — læringsmål i en leksjon
--   5. updated_at-triggere
--   6. RLS                    — les publisert kurs; skriv kursadmin/instruktør/admin
-- ============================================================

-- ============================================================
-- 1. bk_courses — kurs
-- ============================================================
create table if not exists public.bk_courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  version int not null default 1,
  total_hours numeric(6,1),
  practical_hours_min numeric(6,1),
  price_nok numeric(10,2),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_courses_status_idx on public.bk_courses (status);

-- ============================================================
-- 2. bk_modules — moduler i et kurs
-- ============================================================
create table if not exists public.bk_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.bk_courses(id) on delete cascade,
  title text not null,
  description text,
  sort_order int not null default 0,
  hours numeric(6,1),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_modules_course_idx
  on public.bk_modules (course_id, sort_order);

-- ============================================================
-- 3. bk_lessons — leksjoner i en modul
-- ============================================================
create table if not exists public.bk_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.bk_modules(id) on delete cascade,
  title text not null,
  description text,
  sort_order int not null default 0,
  hours numeric(6,1),
  lesson_type text not null default 'teori'
    check (lesson_type in ('teori', 'praksis', 'digital')),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_lessons_module_idx
  on public.bk_lessons (module_id, sort_order);

-- ============================================================
-- 4. bk_learning_objectives — læringsmål i en leksjon
-- ============================================================
create table if not exists public.bk_learning_objectives (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.bk_lessons(id) on delete cascade,
  text text not null,
  sort_order int not null default 0
);

create index if not exists bk_learning_objectives_lesson_idx
  on public.bk_learning_objectives (lesson_id, sort_order);

-- ============================================================
-- 5. updated_at-triggere
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists bk_courses_set_updated_at on public.bk_courses;
create trigger bk_courses_set_updated_at
  before update on public.bk_courses
  for each row execute function public.set_updated_at();

drop trigger if exists bk_modules_set_updated_at on public.bk_modules;
create trigger bk_modules_set_updated_at
  before update on public.bk_modules
  for each row execute function public.set_updated_at();

drop trigger if exists bk_lessons_set_updated_at on public.bk_lessons;
create trigger bk_lessons_set_updated_at
  before update on public.bk_lessons
  for each row execute function public.set_updated_at();

-- ============================================================
-- 6. RLS
-- ============================================================
-- Les:  autentiserte kan lese publiserte kurs (og innholdet deres).
--       Kursadmin/instruktør/admin ser alt (utkast inkl.).
-- Skriv: kun kursadmin/instruktør/admin.
-- has_role() returnerer alltid true for admin (bakoverkompatibilitet).
alter table public.bk_courses enable row level security;
alter table public.bk_modules enable row level security;
alter table public.bk_lessons enable row level security;
alter table public.bk_learning_objectives enable row level security;

-- bk_courses — select
drop policy if exists "bk_courses_select" on public.bk_courses;
create policy "bk_courses_select"
  on public.bk_courses for select
  to authenticated
  using (
    status = 'published'
    or public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  );

-- bk_courses — write
drop policy if exists "bk_courses_write" on public.bk_courses;
create policy "bk_courses_write"
  on public.bk_courses for all
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  )
  with check (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  );

-- bk_modules — select
drop policy if exists "bk_modules_select" on public.bk_modules;
create policy "bk_modules_select"
  on public.bk_modules for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
    or exists (
      select 1 from public.bk_courses c
      where c.id = bk_modules.course_id and c.status = 'published'
    )
  );

-- bk_modules — write
drop policy if exists "bk_modules_write" on public.bk_modules;
create policy "bk_modules_write"
  on public.bk_modules for all
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  )
  with check (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  );

-- bk_lessons — select
drop policy if exists "bk_lessons_select" on public.bk_lessons;
create policy "bk_lessons_select"
  on public.bk_lessons for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
    or exists (
      select 1 from public.bk_modules m
      join public.bk_courses c on c.id = m.course_id
      where m.id = bk_lessons.module_id and c.status = 'published'
    )
  );

-- bk_lessons — write
drop policy if exists "bk_lessons_write" on public.bk_lessons;
create policy "bk_lessons_write"
  on public.bk_lessons for all
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  )
  with check (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  );

-- bk_learning_objectives — select
drop policy if exists "bk_learning_objectives_select" on public.bk_learning_objectives;
create policy "bk_learning_objectives_select"
  on public.bk_learning_objectives for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
    or exists (
      select 1
      from public.bk_lessons l
      join public.bk_modules m on m.id = l.module_id
      join public.bk_courses c on c.id = m.course_id
      where l.id = bk_learning_objectives.lesson_id and c.status = 'published'
    )
  );

-- bk_learning_objectives — write
drop policy if exists "bk_learning_objectives_write" on public.bk_learning_objectives;
create policy "bk_learning_objectives_write"
  on public.bk_learning_objectives for all
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  )
  with check (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
  );

NOTIFY pgrst, 'reload schema';
