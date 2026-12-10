-- ============================================================
-- Migrasjon 94: Observasjonslag, kunnskapsdatabase og rollups
-- ============================================================
--
-- Dette er grunnlaget for kunnskapsdatbasen og den digitale tvillingen.
-- Alt er additive (nye tabeller) — ingen eksisterende data røres.
--
-- Prinsipper:
--  - Append-only: observasjoner muteres aldri (korreksjon via supersedes_id)
--  - Kontekst ved fødsel: hive_id/apiary_id/geo arves fra inspeksjonen
--  - Personvern: rollups anonymiserer, k-anonymitet (n>=15) håndheves ved lesing
--  - Én sannhet: alt ligger i Biens Vokter sin DB

-- ============================================================
-- 1. DOMENE-HENDELSESLOGG (generisk, append-only)
-- ============================================================
-- Brukes av alle moduler: varroa, foring, høsting, behandling, skattekasse osv.
-- Dette er kjernen i den digitale tvillingen — read-only projeksjon av ekte data.

create table if not exists public.domain_events (
  id uuid primary key default gen_random_uuid(),
  hive_id uuid references public.hives(id) on delete set null,
  apiary_id uuid references public.apiaries(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  observed_at timestamptz not null default timezone('utc'::text, now()),
  iso_year int not null,
  iso_week int not null,
  geo_lat numeric,
  geo_lng numeric,
  geo_municipality text,
  geo_county text,
  geo_zone text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists domain_events_hive_idx
  on public.domain_events (hive_id, observed_at desc);
create index if not exists domain_events_apiary_idx
  on public.domain_events (apiary_id, iso_year, iso_week);
create index if not exists domain_events_owner_idx
  on public.domain_events (owner_id, event_type);
create index if not exists domain_events_type_idx
  on public.domain_events (event_type, observed_at desc);

alter table public.domain_events enable row level security;

-- Eier og medlemmer (via account_access) kan lese
create policy "domain_events_select_owner_or_member"
  on public.domain_events for select
  to authenticated
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.account_access aa
      where aa.owner_id = domain_events.owner_id
        and aa.member_id = auth.uid()
    )
  );

-- Bare service_role/ RPC skriver (ingen direkte insert policy for brukere).
-- Vi lar service_role skrive via default privileges.

-- ============================================================
-- 2. VARROA-OBSERVASJONER (spesialisert, lesbar/indekserbar)
-- ============================================================
-- Én rad per målt hendelse. Født inne i kube-inspeksjon med full kontekst.

create table if not exists public.varroa_observations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.domain_events(id) on delete set null,
  hive_id uuid references public.hives(id) on delete set null,
  apiary_id uuid references public.apiaries(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  observed_by uuid references auth.users(id) on delete set null,
  submission_id uuid,
  supersedes_id uuid references public.varroa_observations(id) on delete set null,
  method text not null check (method in ('bunnbrett', 'alcohol_wash', 'sugar_roll', 'visual')),
  mite_count numeric,
  mite_count_manual numeric,
  confidence numeric,
  bees_estimate int,
  brood_frames numeric,
  hive_state_snapshot jsonb,
  treatment_context jsonb,
  observed_at timestamptz not null default timezone('utc'::text, now()),
  iso_year int not null,
  iso_week int not null,
  geo_lat numeric,
  geo_lng numeric,
  geo_municipality text,
  geo_county text,
  geo_zone text,
  images jsonb,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists varroa_obs_hive_idx
  on public.varroa_observations (hive_id, observed_at desc);
create index if not exists varroa_obs_apiary_idx
  on public.varroa_observations (apiary_id, iso_year, iso_week);
create index if not exists varroa_obs_owner_idx
  on public.varroa_observations (owner_id, observed_at desc);
create index if not exists varroa_obs_geo_week_idx
  on public.varroa_observations (geo_municipality, iso_year, iso_week);

alter table public.varroa_observations enable row level security;

create policy "varroa_obs_select_owner_or_member"
  on public.varroa_observations for select
  to authenticated
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.account_access aa
      where aa.owner_id = varroa_observations.owner_id
        and aa.member_id = auth.uid()
    )
  );

-- Append-only: ingen update/delete policy for vanlige brukere.
-- Service_role kan skrive (RPC-er bruker service_role).

-- ============================================================
-- 3. OBSERVASJONS-ROLLUPS (anonymisert aggregering)
-- ============================================================
-- kube → bigård → birøkter → kommune → fylke → land
-- Oppdateres ved skriv (lavnivå) og nattlig jobb (høyere nivåer).

create table if not exists public.observation_rollups (
  id uuid primary key default gen_random_uuid(),
  metric text not null,
  scope_level text not null check (scope_level in ('hive','apiary','beekeeper','municipality','county','country')),
  scope_key text not null,
  iso_year int not null,
  iso_week int not null,
  n int not null default 0,
  mean numeric,
  median numeric,
  p25 numeric,
  p75 numeric,
  min numeric,
  max numeric,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (metric, scope_level, scope_key, iso_year, iso_week)
);

create index if not exists rollups_scope_idx
  on public.observation_rollups (scope_level, scope_key, iso_year, iso_week);
create index if not exists rollups_metric_idx
  on public.observation_rollups (metric, iso_year, iso_week);

alter table public.observation_rollups enable row level security;

-- Alle autentiserte kan lese aggregater (anonymisert).
-- k-anonymitet (n >= 15) håndheves i applikasjonen/RPC ved lesing,
-- ikke på database-nivå (for å tillate service_role å oppdatere).
create policy "rollups_select_authenticated"
  on public.observation_rollups for select
  to authenticated
  using (true);

-- Bare service_role skriver
create policy "rollups_insert_service"
  on public.observation_rollups for insert
  to service_role
  with check (true);

create policy "rollups_update_service"
  on public.observation_rollups for update
  to service_role
  using (true)
  with check (true);

-- ============================================================
-- 4. KUNNSKAPSDATABASE (KB)
-- ============================================================

create table if not exists public.kb_topics (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  category text,
  difficulty text check (difficulty in ('nybegynner','erfaren','ekspert')),
  valid_from date,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create table if not exists public.kb_entries (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.kb_topics(id) on delete set null,
  statement text not null,
  answer text,
  body text,
  media jsonb,
  evidence_level text check (evidence_level in ('juridisk','fagfellevurdert','erfaring','trend')),
  source_type text check (source_type in ('myndighet','forskning','fellesskap','personlig')),
  source_ref text,
  geo_scope text check (geo_scope in ('nasjon','sone','lokal')),
  valid_from date,
  valid_to date,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists kb_entries_topic_idx on public.kb_entries (topic_id);
create index if not exists kb_entries_evidence_idx on public.kb_entries (evidence_level);
create index if not exists kb_entries_source_idx on public.kb_entries (source_type);

alter table public.kb_topics enable row level security;
alter table public.kb_entries enable row level security;

-- Alle autentiserte kan lese kunnskap
create policy "kb_topics_select_authenticated"
  on public.kb_topics for select to authenticated using (true);

create policy "kb_entries_select_authenticated"
  on public.kb_entries for select to authenticated using (true);

-- Bare admin/kurator skriver
create policy "kb_entries_admin_write"
  on public.kb_entries for all
  to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "kb_topics_admin_write"
  on public.kb_topics for all
  to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- Relasjoner mellom kunnskapsoppføringer
create table if not exists public.kb_relations (
  from_entry uuid references public.kb_entries(id) on delete cascade,
  to_entry uuid references public.kb_entries(id) on delete cascade,
  relation_type text not null check (relation_type in ('avhenger_av','motsier','erstatter','relatert')),
  primary key (from_entry, to_entry, relation_type)
);

alter table public.kb_relations enable row level security;
create policy "kb_relations_select_authenticated"
  on public.kb_relations for select to authenticated using (true);

-- Faglig gjennomgang
create table if not exists public.kb_review (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid references public.kb_entries(id) on delete cascade,
  reviewed_by uuid references auth.users(id) on delete set null,
  status text check (status in ('draft','til_gjennomgang','godkjent','avvist')),
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.kb_review enable row level security;
create policy "kb_review_select_authenticated"
  on public.kb_review for select to authenticated using (true);

-- ============================================================
-- 5. HJELPEFUNKSJON: ISO uke/år
-- ============================================================
create or replace function public.iso_year_week(d timestamptz)
returns table (iso_year int, iso_week int)
language sql
immutable
as $$
  select
    extract(year from date_trunc('week', d))::int as iso_year,
    extract(week from d)::int as iso_week;
$$;

-- ============================================================
-- 6. TRIGGER: auto-iso_year_week på varroa_observations
-- ============================================================
create or replace function public.set_iso_week_varroa()
returns trigger
language plpgsql
as $$
declare
  w record;
begin
  if new.iso_year is null or new.iso_week is null then
    select * into w from public.iso_year_week(new.observed_at);
    new.iso_year := coalesce(new.iso_year, w.iso_year);
    new.iso_week := coalesce(new.iso_week, w.iso_week);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_iso_week_varroa on public.varroa_observations;
create trigger trg_set_iso_week_varroa
before insert on public.varroa_observations
for each row execute function public.set_iso_week_varroa();

-- ============================================================
-- 7. RPC: registrer varroa-observasjon (skriver både event + observation)
-- ============================================================
create or replace function public.record_varroa_observation(
  p_hive_id uuid,
  p_apiary_id uuid,
  p_owner_id uuid,
  p_observed_by uuid,
  p_method text,
  p_mite_count numeric,
  p_mite_count_manual numeric,
  p_confidence numeric,
  p_bees_estimate int,
  p_brood_frames numeric,
  p_hive_state_snapshot jsonb,
  p_treatment_context jsonb,
  p_observed_at timestamptz default null,
  p_images jsonb default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid;
  v_obs_id uuid;
  v_apiary record;
  v_week record;
begin
  -- Hent geo fra bigården (kontekst ved fødsel)
  select latitude, longitude into v_apiary
  from public.apiaries where id = p_apiary_id;

  v_event_id := gen_random_uuid();
  v_obs_id := gen_random_uuid();

  if p_observed_at is null then
    p_observed_at := timezone('utc', now());
  end if;

  select * into v_week from public.iso_year_week(p_observed_at);

  -- Skriv domene-hendelse
  insert into public.domain_events (
    id, hive_id, apiary_id, owner_id, actor_id, event_type, payload,
    observed_at, iso_year, iso_week, geo_lat, geo_lng
  ) values (
    v_event_id, p_hive_id, p_apiary_id, p_owner_id, p_observed_by,
    'varroa.observation',
    jsonb_build_object(
      'method', p_method,
      'mite_count', p_mite_count,
      'mite_count_manual', p_mite_count_manual,
      'confidence', p_confidence,
      'bees_estimate', p_bees_estimate
    ),
    p_observed_at, v_week.iso_year, v_week.iso_week,
    v_apiary.latitude, v_apiary.longitude
  );

  -- Skriv varroa-observasjon
  insert into public.varroa_observations (
    id, event_id, hive_id, apiary_id, owner_id, observed_by,
    method, mite_count, mite_count_manual, confidence,
    bees_estimate, brood_frames, hive_state_snapshot, treatment_context,
    observed_at, iso_year, iso_week, geo_lat, geo_lng, images
  ) values (
    v_obs_id, v_event_id, p_hive_id, p_apiary_id, p_owner_id, p_observed_by,
    p_method, p_mite_count, p_mite_count_manual, p_confidence,
    p_bees_estimate, p_brood_frames, p_hive_state_snapshot, p_treatment_context,
    p_observed_at, v_week.iso_year, v_week.iso_week,
    v_apiary.latitude, v_apiary.longitude, p_images
  );

  return v_obs_id;
end;
$$;

grant execute on function public.record_varroa_observation to authenticated, service_role;
