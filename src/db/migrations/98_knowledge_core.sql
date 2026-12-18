-- ============================================================
-- Migrasjon 98: LEK Knowledge Core
-- ============================================================
--
-- Utvider den eksisterende kunnskapsdatabasen (migrasjon 94) til en
-- generell, utvidbar struktur for alle LEK-fagområder.
--
-- Alt er additive (nye kolonner/tabeller) — ingen eksisterende data røres.
--
-- Innhold:
--   1. user_roles   — additive tilleggsroller (kb_curator, kb_reviewer)
--   2. has_role()   — hjelpefunksjon (grants + admin-bakoverkompatibilitet)
--   3. kb_topics    — hierarki (parent_id), description, sort_order, status
--   4. kb_entries   — title, slug, status, version, created_by, updated_by
--   5. kb_review    — comment
--   6. kb_sources + kb_entry_sources — kilder som delbare rader
--   7. kb_entry_versions + trigger — historikk (aldri overskrevet)
--   8. kb_relations — nye relasjonstyper
--   9. RLS          — kb_curator kan skrive, kb_reviewer kan godkjenne
--  10. Seed         — Varroa som første fagområde (kun topics)
-- ============================================================

-- ============================================================
-- 1. user_roles — additive tilleggsroller
-- ============================================================
-- profiles.role = identitet (beekeeper, admin, mattilsynet, ...).
-- user_roles   = tilleggsroller (kb_curator, kb_reviewer).
-- En bruker kan være både birøkter og kurator samtidig.
create table if not exists public.user_roles (
  user_id uuid references auth.users(id) on delete cascade not null,
  role_key text not null,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default timezone('utc'::text, now()),
  primary key (user_id, role_key),
  constraint user_roles_role_key_check
    check (role_key in ('kb_curator', 'kb_reviewer'))
);

create index if not exists user_roles_role_idx
  on public.user_roles (role_key);

alter table public.user_roles enable row level security;

-- Bruker kan se sine egne roller; admin ser alle.
create policy "user_roles_select_self_or_admin"
  on public.user_roles for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- Kun admin tildeler/trekker tilleggsroller.
create policy "user_roles_admin_write"
  on public.user_roles for all
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- ============================================================
-- 2. has_role() — hjelpefunksjon
-- ============================================================
-- Returns true hvis brukeren har rollen via user_roles, ELLER er admin.
-- Bakoverkompatibel: 'admin' returnerer profil-rollen.
create or replace function public.has_role(p_user_id uuid, p_role_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin')
    or exists (select 1 from public.user_roles ur where ur.user_id = p_user_id and ur.role_key = p_role_key);
$$;

grant execute on function public.has_role(uuid, text) to authenticated, service_role;

-- ============================================================
-- 3. kb_topics — utvidelse
-- ============================================================
alter table public.kb_topics add column if not exists parent_id uuid
  references public.kb_topics(id) on delete set null;
alter table public.kb_topics add column if not exists description text;
alter table public.kb_topics add column if not exists sort_order int not null default 0;
alter table public.kb_topics add column if not exists status text not null default 'aktiv'
  check (status in ('aktiv', 'arkivert'));

create index if not exists kb_topics_parent_idx on public.kb_topics (parent_id);

-- ============================================================
-- 4. kb_entries — utvidelse
-- ============================================================
alter table public.kb_entries add column if not exists title text;
alter table public.kb_entries add column if not exists slug text;
alter table public.kb_entries add column if not exists status text not null default 'draft'
  check (status in ('draft', 'under_gjennomgang', 'godkjent', 'utdatert'));
alter table public.kb_entries add column if not exists version int not null default 1;
alter table public.kb_entries add column if not exists created_by uuid
  references auth.users(id) on delete set null;
alter table public.kb_entries add column if not exists updated_by uuid
  references auth.users(id) on delete set null;

create unique index if not exists kb_entries_slug_idx on public.kb_entries (slug) where slug is not null;
create index if not exists kb_entries_status_idx on public.kb_entries (status);

-- ============================================================
-- 5. kb_review — utvidelse
-- ============================================================
alter table public.kb_review add column if not exists comment text;

-- ============================================================
-- 6. kb_sources + kb_entry_sources — kilder som delbare rader
-- ============================================================
create table if not exists public.kb_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text,
  publisher text,
  published_at date,
  url text,
  source_type text check (source_type in ('myndighet','forskning','fellesskap','personlig','juridisk')),
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.kb_entry_sources (
  entry_id uuid references public.kb_entries(id) on delete cascade,
  source_id uuid references public.kb_sources(id) on delete cascade,
  relevance_note text,
  primary key (entry_id, source_id)
);

alter table public.kb_sources enable row level security;
alter table public.kb_entry_sources enable row level security;

create policy "kb_sources_select_authenticated"
  on public.kb_sources for select to authenticated using (true);

create policy "kb_sources_curator_write"
  on public.kb_sources for all
  to authenticated
  using (public.has_role(auth.uid(), 'kb_curator'))
  with check (public.has_role(auth.uid(), 'kb_curator'));

create policy "kb_entry_sources_select_authenticated"
  on public.kb_entry_sources for select to authenticated using (true);

create policy "kb_entry_sources_curator_write"
  on public.kb_entry_sources for all
  to authenticated
  using (public.has_role(auth.uid(), 'kb_curator'))
  with check (public.has_role(auth.uid(), 'kb_curator'));

-- ============================================================
-- 7. kb_entry_versions + trigger — historikk
-- ============================================================
-- Før en entry oppdateres, kopieres den gammelte raden hit.
-- Historikk tapes aldri.
create table if not exists public.kb_entry_versions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null,
  title text,
  statement text,
  answer text,
  body text,
  media jsonb,
  evidence_level text,
  source_type text,
  source_ref text,
  geo_scope text,
  valid_from date,
  valid_to date,
  version int,
  archived_at timestamptz not null default timezone('utc'::text, now()),
  archived_by uuid references auth.users(id) on delete set null
);

create index if not exists kb_entry_versions_entry_idx on public.kb_entry_versions (entry_id, archived_at desc);

alter table public.kb_entry_versions enable row level security;
create policy "kb_entry_versions_select_authenticated"
  on public.kb_entry_versions for select to authenticated using (true);

-- Trigger: arkiver gammel versjon før update, og inkrementer version.
create or replace function public.archive_kb_entry_version()
returns trigger
language plpgsql
as $$
begin
  if (
    new.title is distinct from old.title
    or new.statement is distinct from old.statement
    or new.answer is distinct from old.answer
    or new.body is distinct from old.body
    or new.media is distinct from old.media
    or new.evidence_level is distinct from old.evidence_level
    or new.source_type is distinct from old.source_type
    or new.source_ref is distinct from old.source_ref
    or new.geo_scope is distinct from old.geo_scope
    or new.valid_from is distinct from old.valid_from
    or new.valid_to is distinct from old.valid_to
  ) then
    insert into public.kb_entry_versions (
      entry_id, title, statement, answer, body, media,
      evidence_level, source_type, source_ref, geo_scope,
      valid_from, valid_to, version, archived_by
    ) values (
      old.id, old.title, old.statement, old.answer, old.body, old.media,
      old.evidence_level, old.source_type, old.source_ref, old.geo_scope,
      old.valid_from, old.valid_to, old.version, auth.uid()
    );
    new.version := coalesce(old.version, 1) + 1;
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_archive_kb_entry on public.kb_entries;
create trigger trg_archive_kb_entry
before update on public.kb_entries
for each row execute function public.archive_kb_entry_version();

-- Trigger: sett created_by på insert.
create or replace function public.set_kb_entry_created_by()
returns trigger
language plpgsql
as $$
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;
  if new.updated_by is null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_kb_entry_created_by on public.kb_entries;
create trigger trg_set_kb_entry_created_by
before insert on public.kb_entries
for each row execute function public.set_kb_entry_created_by();

-- ============================================================
-- 8. kb_relations — nye relasjonstyper
-- ============================================================
alter table public.kb_relations drop constraint if exists kb_relations_relation_type_check;
alter table public.kb_relations add constraint kb_relations_relation_type_check
  check (relation_type in (
    'avhenger_av', 'motsier', 'erstatter', 'relatert',
    'forklarer', 'konsekvens_av', 'støttes_av'
  ));

-- ============================================================
-- 9. RLS — oppdater kb_*-policyer til has_role
-- ============================================================
-- Drop eksisterende admin-only policies.
drop policy if exists "kb_entries_admin_write" on public.kb_entries;
drop policy if exists "kb_topics_admin_write" on public.kb_topics;

-- Kurator (og admin via has_role) kan skrive topics og entries.
create policy "kb_topics_curator_write"
  on public.kb_topics for all
  to authenticated
  using (public.has_role(auth.uid(), 'kb_curator'))
  with check (public.has_role(auth.uid(), 'kb_curator'));

create policy "kb_entries_curator_write"
  on public.kb_entries for all
  to authenticated
  using (public.has_role(auth.uid(), 'kb_curator'))
  with check (public.has_role(auth.uid(), 'kb_curator'));

-- Reviewer (og admin) kan skrive kb_review (godkjenne).
drop policy if exists "kb_review_select_authenticated" on public.kb_review;
create policy "kb_review_select_authenticated"
  on public.kb_review for select to authenticated using (true);

create policy "kb_review_reviewer_write"
  on public.kb_review for all
  to authenticated
  using (public.has_role(auth.uid(), 'kb_reviewer'))
  with check (public.has_role(auth.uid(), 'kb_reviewer'));

-- ============================================================
-- 10. Seed — Varroa som første fagområde (kun topics, ingen entries)
-- ============================================================
-- Vi bruker ON CONFLICT DO NOTHING slik at seed er idempotent.
insert into public.kb_topics (slug, title, category, description, sort_order, status)
values
  ('varroa', 'Varroa og midd', 'LEK-VarroaScan', 'Fagområde for varroamidd (Varroa destructor), biologi, identifikasjon, telling og tolkning.', 10, 'aktiv')
on conflict (slug) do nothing;

with parent as (select id from public.kb_topics where slug = 'varroa')
insert into public.kb_topics (slug, title, category, parent_id, sort_order, status)
select s.slug, s.title, 'LEK-VarroaScan', parent.id, s.sort_order, 'aktiv'
from parent
cross join (values
  ('varroa-biologi', 'Biologi og livssyklus', 10),
  ('varroa-identifikasjon', 'Identifikasjon og telling', 20),
  ('varroa-bunnbrett', 'Bunnbrett og bildeanalyse', 30),
  ('varroa-sesong', 'Sesongvariasjoner', 40),
  ('varroa-tolkning', 'Tolkning av målinger', 50)
) as s(slug, title, sort_order)
where not exists (select 1 from public.kb_topics t where t.slug = s.slug);

-- Ferdig. Innhold (entries med faglig tekst + kilder) fylles av kurator.
