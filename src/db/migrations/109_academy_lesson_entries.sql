-- ============================================================
-- Migrasjon 109: LEK-Bieakademiet™ — leksjon ↔ Knowledge Core (Task 2)
-- ============================================================
-- Additiv: kobler leksjoner til eksisterende fagartikler i kb_entries
-- uten å duplisere innhold. Ingen eksisterende tabeller eller data røres.
--
-- Innhold:
--   1. bk_lesson_entries — mange-til-mange (lesson_id, entry_id)
--   2. Trigger          — kun kb_entries med status 'godkjent' kan lenkes
--   3. RLS              — les: publisert kurs/staff; skriv: kursadmin/instruktør
-- ============================================================

-- ============================================================
-- 1. bk_lesson_entries — kun referanser, ingen innholdskolonner
-- ============================================================
create table if not exists public.bk_lesson_entries (
  lesson_id uuid not null references public.bk_lessons(id) on delete cascade,
  entry_id uuid not null references public.kb_entries(id) on delete cascade,
  relevance_note text,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc'::text, now()),
  primary key (lesson_id, entry_id)
);

create index if not exists bk_lesson_entries_entry_idx
  on public.bk_lesson_entries (entry_id);

-- ============================================================
-- 2. Trigger — kun godkjente KB-artikler kan lenkes (AC-7)
-- ============================================================
-- SECURITY DEFINER slik at sjekken ikke påvirkes av RLS på kb_entries.
create or replace function public.bk_lesson_entries_require_approved()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from public.kb_entries where id = new.entry_id;
  if v_status is null then
    raise exception 'kb_entries % finnes ikke', new.entry_id;
  end if;
  if v_status <> 'godkjent' then
    raise exception 'Kun godkjente KB-artikler kan lenkes (entry % har status %)',
      new.entry_id, v_status;
  end if;
  return new;
end;
$$;

drop trigger if exists bk_lesson_entries_require_approved_trg
  on public.bk_lesson_entries;
create trigger bk_lesson_entries_require_approved_trg
  before insert or update on public.bk_lesson_entries
  for each row execute function public.bk_lesson_entries_require_approved();

-- ============================================================
-- 3. RLS — samme mønster som kursmodellen
-- ============================================================
alter table public.bk_lesson_entries enable row level security;

-- Les
drop policy if exists "bk_lesson_entries_select" on public.bk_lesson_entries;
create policy "bk_lesson_entries_select"
  on public.bk_lesson_entries for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'bk_course_admin')
    or public.has_role(auth.uid(), 'bk_instructor')
    or exists (
      select 1
      from public.bk_lessons l
      join public.bk_modules m on m.id = l.module_id
      join public.bk_courses c on c.id = m.course_id
      where l.id = bk_lesson_entries.lesson_id and c.status = 'published'
    )
  );

-- Skriv
drop policy if exists "bk_lesson_entries_write" on public.bk_lesson_entries;
create policy "bk_lesson_entries_write"
  on public.bk_lesson_entries for all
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
