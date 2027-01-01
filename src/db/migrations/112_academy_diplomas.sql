-- ============================================================
-- Migrasjon 112: LEK-Bieakademiet™ — diplom (Task 5)
-- ============================================================
-- Additiv. Ingen eksisterende tabeller eller data røres.
--
-- Innhold:
--   1. bk_diploma_requirements — krav per kurs
--   2. Sekvens for diplomnummer (LEK-YYYY-NNNNN)
--   3. bk_diplomas            — utstedte diplom (med snapshot av data)
--   4. bk_diploma_status()     — beregner om kravene er oppfylt
--   5. bk_issue_diploma()      — utsteder diplom kun når kravene er oppfylt
--   6. RLS
-- ============================================================

-- ============================================================
-- 1. bk_diploma_requirements
-- ============================================================
create table if not exists public.bk_diploma_requirements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.bk_courses(id) on delete cascade,
  requirement_type text not null
    check (requirement_type in ('min_attendance', 'required_activities', 'min_practical_hours')),
  threshold jsonb,
  description text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_diploma_requirements_course_idx
  on public.bk_diploma_requirements (course_id);

-- ============================================================
-- 2. Sekvens for diplomnummer
-- ============================================================
create sequence if not exists public.bk_diploma_number_seq start 1;

-- ============================================================
-- 3. bk_diplomas
-- ============================================================
create table if not exists public.bk_diplomas (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null unique references public.bk_enrollments(id) on delete cascade,
  diploma_number text not null unique,
  holder_name text,
  course_title text,
  course_version int,
  scope_hours numeric(6,1),
  practical_hours numeric(6,1),
  issued_place text,
  signed_by text,
  issued_at timestamptz not null default timezone('utc'::text, now()),
  issued_by uuid references auth.users(id) on delete set null,
  pdf_url text,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_diplomas_number_idx on public.bk_diplomas (diploma_number);

-- ============================================================
-- 4. bk_diploma_status() — er kravene oppfylt?
-- ============================================================
create or replace function public.bk_diploma_status(p_enrollment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_course uuid;
  v_total_lessons int;
  v_completed int;
  v_practical numeric;
  v_missing text[] := '{}';
  v_ok boolean;
  r record;
begin
  select course_id into v_course
  from public.bk_enrollments where id = p_enrollment_id;

  if v_course is null then
    return jsonb_build_object('met', false, 'missing', jsonb_build_array('Påmelding finnes ikke'));
  end if;

  select count(*) into v_total_lessons
  from public.bk_lessons l
  join public.bk_modules m on m.id = l.module_id
  where m.course_id = v_course;

  select count(*) into v_completed
  from public.bk_lesson_progress lp
  where lp.enrollment_id = p_enrollment_id and lp.status = 'completed';

  select coalesce(sum(hours), 0) into v_practical
  from public.bk_activity_log
  where enrollment_id = p_enrollment_id and activity_type = 'praksis';

  for r in
    select * from public.bk_diploma_requirements where course_id = v_course
  loop
    v_ok := true;

    if r.requirement_type = 'min_attendance' then
      if v_total_lessons = 0 then
        v_ok := false;
      else
        v_ok := (v_completed::numeric / v_total_lessons * 100)
                >= coalesce((r.threshold->>'min_percent')::numeric, 80);
      end if;
      if not v_ok then
        v_missing := array_append(v_missing,
          format('Deltakelse under %s%%', coalesce(r.threshold->>'min_percent', '80')));
      end if;

    elsif r.requirement_type = 'min_practical_hours' then
      v_ok := v_practical >= coalesce((r.threshold->>'hours')::numeric, 0);
      if not v_ok then
        v_missing := array_append(v_missing,
          format('For få praktiske timer (%s av %s)', v_practical, coalesce(r.threshold->>'hours', '0')));
      end if;

    elsif r.requirement_type = 'required_activities' then
      v_ok := not exists (
        select 1
        from public.bk_assignments a
        join public.bk_lessons l on l.id = a.lesson_id
        join public.bk_modules m on m.id = l.module_id
        where m.course_id = v_course and a.is_required
          and not exists (
            select 1 from public.bk_assignment_submissions s
            where s.enrollment_id = p_enrollment_id
              and s.assignment_id = a.id and s.status = 'approved'
          )
      );
      v_ok := v_ok and not exists (
        select 1
        from public.bk_quizzes q
        join public.bk_lessons l on l.id = q.lesson_id
        join public.bk_modules m on m.id = l.module_id
        where m.course_id = v_course and q.is_required
          and not exists (
            select 1 from public.bk_quiz_attempts qa
            where qa.enrollment_id = p_enrollment_id
              and qa.quiz_id = q.id and qa.passed
          )
      );
      if not v_ok then
        v_missing := array_append(v_missing, 'Obligatoriske oppgaver/quiz ikke fullført');
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'met', coalesce(array_length(v_missing, 1), 0) = 0,
    'missing', to_jsonb(v_missing),
    'attendance_percent',
      case when v_total_lessons = 0 then 0
           else round(v_completed::numeric / v_total_lessons * 100, 1) end,
    'practical_hours', v_practical,
    'total_lessons', v_total_lessons,
    'completed_lessons', v_completed
  );
end;
$$;

grant execute on function public.bk_diploma_status(uuid) to authenticated, service_role;

-- ============================================================
-- 5. bk_issue_diploma() — utsteder kun når kravene er oppfylt
-- ============================================================
create or replace function public.bk_issue_diploma(
  p_enrollment_id uuid,
  p_issued_by uuid default null,
  p_place text default null,
  p_signed_by text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status jsonb;
  v_id uuid;
  v_number text;
  v_course uuid;
  v_user uuid;
  v_holder text;
  v_title text;
  v_version int;
  v_scope numeric;
  v_practical numeric;
begin
  v_status := public.bk_diploma_status(p_enrollment_id);
  if not coalesce((v_status->>'met')::boolean, false) then
    raise exception 'Diplomkrav ikke oppfylt: %', (v_status->'missing')::text;
  end if;

  select e.course_id, e.user_id into v_course, v_user
  from public.bk_enrollments e where e.id = p_enrollment_id;

  select c.title, c.version, c.total_hours into v_title, v_version, v_scope
  from public.bk_courses c where c.id = v_course;

  select p.full_name into v_holder
  from public.profiles p where p.id = v_user;

  v_practical := coalesce((v_status->>'practical_hours')::numeric, 0);

  v_number := 'LEK-' || to_char(now(), 'YYYY') || '-'
              || lpad(nextval('public.bk_diploma_number_seq')::text, 5, '0');

  insert into public.bk_diplomas (
    enrollment_id, diploma_number, holder_name, course_title, course_version,
    scope_hours, practical_hours, issued_place, signed_by, issued_by
  ) values (
    p_enrollment_id, v_number, v_holder, v_title, v_version,
    v_scope, v_practical, p_place, p_signed_by, p_issued_by
  )
  returning id into v_id;

  update public.bk_enrollments
    set status = 'completed', completed_at = timezone('utc'::text, now())
    where id = p_enrollment_id;

  return v_id;
end;
$$;

grant execute on function public.bk_issue_diploma(uuid, uuid, text, text) to authenticated, service_role;

-- ============================================================
-- 6. RLS
-- ============================================================
alter table public.bk_diploma_requirements enable row level security;
alter table public.bk_diplomas enable row level security;

-- bk_diploma_requirements: les alle autentiserte (krav er ikke sensitive); skriv staff.
drop policy if exists "bk_diploma_requirements_select" on public.bk_diploma_requirements;
create policy "bk_diploma_requirements_select"
  on public.bk_diploma_requirements for select to authenticated
  using (true);

drop policy if exists "bk_diploma_requirements_write" on public.bk_diploma_requirements;
create policy "bk_diploma_requirements_write"
  on public.bk_diploma_requirements for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- bk_diplomas: eieren ser eget diplom; staff ser alle. Kun staff skriver direkte
-- (utstedelse skjer normalt via bk_issue_diploma()).
drop policy if exists "bk_diplomas_select" on public.bk_diplomas;
create policy "bk_diplomas_select"
  on public.bk_diplomas for select to authenticated
  using (
    public.bk_is_staff()
    or exists (
      select 1 from public.bk_enrollments e
      where e.id = bk_diplomas.enrollment_id and e.user_id = auth.uid()
    )
  );

drop policy if exists "bk_diplomas_write" on public.bk_diplomas;
create policy "bk_diplomas_write"
  on public.bk_diplomas for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

NOTIFY pgrst, 'reload schema';
