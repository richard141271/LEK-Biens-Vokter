-- ============================================================
-- Migrasjon 100: LEK-VarroaScan™ bunnbrett-workflow
-- ============================================================
--
-- Implementerer en full bunnbrett-sak (case) per kube:
--   1. "Sett inn bunnbrett" → registrerer board_inserted_at + bistyrke
--   2. Dager etter: skann bunnbrett → lagrer midd med exposure_duration_h
--   3. "Avslutt sak" → kan generere en inspeksjonsrapport
--
-- Additive: nye kolonner/tabeller/RPC-er. Ingen eksisterende data slettes.

-- ============================================================
-- 1. UTVID varroa_observations med bunnbrett-kontekst
-- ============================================================

alter table public.varroa_observations
  add column if not exists board_inserted_at timestamptz,
  add column if not exists exposure_duration_h numeric,
  add column if not exists case_id uuid;

create index if not exists varroa_obs_case_idx
  on public.varroa_observations (case_id, observed_at desc);

-- ============================================================
-- 2. TABELL: varroa_board_cases (én aktiv sak per kube)
-- ============================================================

create table if not exists public.varroa_board_cases (
  id uuid primary key default gen_random_uuid(),
  hive_id uuid not null references public.hives(id) on delete cascade,
  apiary_id uuid references public.apiaries(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  status text not null default 'active'
    check (status in ('active', 'completed', 'cancelled')),
  board_inserted_at timestamptz not null default timezone('utc', now()),
  bees_estimate int,
  brood_frames numeric,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

create index if not exists varroa_board_cases_hive_idx
  on public.varroa_board_cases (hive_id, created_at desc);
create index if not exists varroa_board_cases_owner_idx
  on public.varroa_board_cases (owner_id, created_at desc);
create index if not exists varroa_board_cases_active_idx
  on public.varroa_board_cases (hive_id) where status = 'active';

alter table public.varroa_board_cases enable row level security;

drop policy if exists "varroa_board_cases_select_owner" on public.varroa_board_cases;
create policy "varroa_board_cases_select_owner"
  on public.varroa_board_cases for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "varroa_board_cases_insert_owner" on public.varroa_board_cases;
create policy "varroa_board_cases_insert_owner"
  on public.varroa_board_cases for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "varroa_board_cases_update_owner" on public.varroa_board_cases;
create policy "varroa_board_cases_update_owner"
  on public.varroa_board_cases for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ============================================================
-- 3. OPPDATER RPC record_varroa_observation (legg til bunnbrett-felter)
-- ============================================================
-- Dropp eventuelle eksisterende signaturer først, siden vi endrer
-- parameterlisten (create or replace fungerer ikke når signaturen endres).
drop function if exists public.record_varroa_observation(uuid, uuid, uuid, uuid, text, numeric, numeric, numeric, int, numeric, jsonb, jsonb, timestamptz, jsonb);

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
  p_images jsonb default null,
  p_board_inserted_at timestamptz default null,
  p_exposure_duration_h numeric default null,
  p_case_id uuid default null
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
  select latitude, longitude into v_apiary
  from public.apiaries where id = p_apiary_id;

  v_event_id := gen_random_uuid();
  v_obs_id := gen_random_uuid();

  if p_observed_at is null then
    p_observed_at := timezone('utc', now());
  end if;

  select * into v_week from public.iso_year_week(p_observed_at);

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
      'bees_estimate', p_bees_estimate,
      'case_id', p_case_id
    ),
    p_observed_at, v_week.iso_year, v_week.iso_week,
    v_apiary.latitude, v_apiary.longitude
  );

  insert into public.varroa_observations (
    id, event_id, hive_id, apiary_id, owner_id, observed_by,
    method, mite_count, mite_count_manual, confidence,
    bees_estimate, brood_frames, hive_state_snapshot, treatment_context,
    observed_at, iso_year, iso_week, geo_lat, geo_lng, images,
    board_inserted_at, exposure_duration_h, case_id
  ) values (
    v_obs_id, v_event_id, p_hive_id, p_apiary_id, p_owner_id, p_observed_by,
    p_method, p_mite_count, p_mite_count_manual, p_confidence,
    p_bees_estimate, p_brood_frames, p_hive_state_snapshot, p_treatment_context,
    p_observed_at, v_week.iso_year, v_week.iso_week,
    v_apiary.latitude, v_apiary.longitude, p_images,
    p_board_inserted_at, p_exposure_duration_h, p_case_id
  );

  return v_obs_id;
end;
$$;

grant execute on function public.record_varroa_observation to authenticated, service_role;

-- ============================================================
-- 4. RPC: start_varroa_board_case
-- ============================================================
-- Oppretter en ny aktiv bunnbrett-sak for en kube.
-- Hvis det allerede finnes en aktiv sak for kuben, returneres den eksisterende.

create or replace function public.start_varroa_board_case(
  p_hive_id uuid,
  p_apiary_id uuid default null,
  p_owner_id uuid default null,
  p_bees_estimate int default null,
  p_brood_frames numeric default null,
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case_id uuid;
  v_owner uuid;
  v_apiary uuid;
begin
  -- Sjekk om det finnes en aktiv sak fra før
  select id into v_case_id
  from public.varroa_board_cases
  where hive_id = p_hive_id and status = 'active'
  limit 1;

  if v_case_id is not null then
    return v_case_id;
  end if;

  -- Bestem eier hvis ikke oppgitt
  if p_owner_id is null then
    select user_id into v_owner from public.hives where id = p_hive_id;
  else
    v_owner := p_owner_id;
  end if;

  -- Bestem bigård hvis ikke oppgitt
  if p_apiary_id is null then
    select apiary_id into v_apiary from public.hives where id = p_hive_id;
  else
    v_apiary := p_apiary_id;
  end if;

  v_case_id := gen_random_uuid();

  insert into public.varroa_board_cases (
    id, hive_id, apiary_id, owner_id, status,
    board_inserted_at, bees_estimate, brood_frames, notes
  ) values (
    v_case_id, p_hive_id, v_apiary, v_owner, 'active',
    timezone('utc', now()), p_bees_estimate, p_brood_frames, p_notes
  );

  return v_case_id;
end;
$$;

grant execute on function public.start_varroa_board_case to authenticated, service_role;

-- ============================================================
-- 5. RPC: complete_varroa_board_case
-- ============================================================

create or replace function public.complete_varroa_board_case(
  p_case_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.varroa_board_cases
  set status = 'completed', completed_at = timezone('utc', now())
  where id = p_case_id and status = 'active';
end;
$$;

grant execute on function public.complete_varroa_board_case to authenticated, service_role;
