-- ============================================================
-- Migrasjon 114: LEK-Bieakademiet™ — kursbigård (Task 7 + Task 8)
-- ============================================================
-- Isolert fra Temadag. Temadag-tabellen demo_sessions røres IKKE
-- strukturelt — vi gjenbruker kun mekanismen «tag data med demo_session_id»
-- (FK finnes allerede på apiaries/hives/inspections/hive_logs fra migrasjon 87).
--
-- Eleven bruker SIN EGEN konto (user_id) — ingen separat demo-bruker.
--
-- Innhold:
--   1. bk_course_farm_templates — mal (struktur/config) per kurs
--   2. bk_course_farms          — kobler kurs + elev + demo_session_id
--   3. bk_reset_course_farm()    — sletter kun taggete data for én sesjon
--   4. bk_start_course_farm()    — oppretter sesjon + farm + kloner malen
--   5. bk_create_real_apiary_from_farm() — overgang til reell bigård (Task 8)
--   6. RLS
-- ============================================================

-- ============================================================
-- 1. bk_course_farm_templates
-- ============================================================
create table if not exists public.bk_course_farm_templates (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.bk_courses(id) on delete cascade,
  name text not null,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_course_farm_templates_course_idx
  on public.bk_course_farm_templates (course_id);

-- ============================================================
-- 2. bk_course_farms
-- ============================================================
create table if not exists public.bk_course_farms (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.bk_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.bk_course_farm_templates(id) on delete set null,
  demo_session_id uuid references public.demo_sessions(id) on delete set null,
  status text not null default 'active'
    check (status in ('active', 'reset', 'converted')),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists bk_course_farms_user_idx on public.bk_course_farms (user_id);
create index if not exists bk_course_farms_course_idx on public.bk_course_farms (course_id);
create index if not exists bk_course_farms_session_idx on public.bk_course_farms (demo_session_id);

drop trigger if exists bk_course_farms_set_updated_at on public.bk_course_farms;
create trigger bk_course_farms_set_updated_at
  before update on public.bk_course_farms
  for each row execute function public.set_updated_at();

-- ============================================================
-- 3. bk_reset_course_farm() — nullstill kursbigården
-- ============================================================
-- Sletter KUN apiaries/hives/inspections/hive_logs tagget med gitt
-- demo_session_id. bk_*-progresjon beholdes (den henger på enrollment,
-- ikke på sesjonen). Reelle data (demo_session_id IS NULL) er uberørt.
create or replace function public.bk_reset_course_farm(p_demo_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_demo_session_id is null then
    return;
  end if;

  -- Autorisation: eier av farmen eller akademi-staff.
  if not (
    public.bk_is_staff()
    or exists (
      select 1 from public.bk_course_farms f
      where f.demo_session_id = p_demo_session_id and f.user_id = auth.uid()
    )
  ) then
    raise exception 'Ikke tilgang til kursbigården';
  end if;

  delete from public.hive_logs where demo_session_id = p_demo_session_id;
  delete from public.inspections where demo_session_id = p_demo_session_id;
  delete from public.hives where demo_session_id = p_demo_session_id;
  delete from public.apiaries where demo_session_id = p_demo_session_id;

  update public.bk_course_farms
    set status = 'reset'
    where demo_session_id = p_demo_session_id;
end;
$$;

grant execute on function public.bk_reset_course_farm(uuid) to authenticated, service_role;

-- ============================================================
-- 4. bk_start_course_farm() — start kursbigården
-- ============================================================
create or replace function public.bk_start_course_farm(
  p_user_id uuid,
  p_course_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session uuid;
  v_farm uuid;
  v_template uuid;
  v_config jsonb;
  v_default jsonb;
  a jsonb;
  h jsonb;
  v_apiary uuid;
  rec record;
begin
  if p_user_id is null or p_course_id is null then
    raise exception 'Mangler user_id eller course_id';
  end if;

  -- Autorisation: kun seg selv eller akademi-staff.
  if auth.uid() is distinct from p_user_id and not public.bk_is_staff() then
    raise exception 'Ikke tilgang';
  end if;

  -- Må være påmeldt kurset.
  if not exists (
    select 1 from public.bk_enrollments e
    where e.course_id = p_course_id and e.user_id = p_user_id
      and e.status <> 'withdrawn'
  ) then
    raise exception 'Brukeren er ikke påmeldt kurset';
  end if;

  -- Rydd opp eventuell eksisterende kursbigård for samme elev + kurs.
  for rec in
    select demo_session_id from public.bk_course_farms
    where user_id = p_user_id and course_id = p_course_id
      and demo_session_id is not null
  loop
    delete from public.hive_logs where demo_session_id = rec.demo_session_id;
    delete from public.inspections where demo_session_id = rec.demo_session_id;
    delete from public.hives where demo_session_id = rec.demo_session_id;
    delete from public.apiaries where demo_session_id = rec.demo_session_id;
  end loop;
  delete from public.bk_course_farms
    where user_id = p_user_id and course_id = p_course_id;

  -- Mal (første for kurset) — ellers innebygd standardmal.
  select id, config into v_template, v_config
  from public.bk_course_farm_templates
  where course_id = p_course_id
  order by created_at
  limit 1;

  if v_config is null or v_config->'apiaries' is null then
    v_default := jsonb_build_object(
      'apiaries', jsonb_build_array(
        jsonb_build_object(
          'name', 'Kursbigården',
          'type', 'bigård',
          'location', 'Øvingsplass',
          'hives', jsonb_build_array(
            jsonb_build_object('name', 'Kube 1', 'type', 'PRODUKSJON', 'strength', 'sterk'),
            jsonb_build_object('name', 'Kube 2', 'type', 'PRODUKSJON', 'strength', 'medium'),
            jsonb_build_object('name', 'Kube 3', 'type', 'AVLEGGER', 'strength', 'svak')
          )
        )
      )
    );
    v_config := v_default;
  end if;

  -- Ny generisk demo-sesjon (kun tag — ingen egen bruker).
  insert into public.demo_sessions (created_by, token_hash)
  values (
    p_user_id,
    replace(gen_random_uuid()::text, '-', '') ||
    replace(gen_random_uuid()::text, '-', '')
  )
  returning id into v_session;

  insert into public.bk_course_farms (course_id, user_id, template_id, demo_session_id, status)
  values (p_course_id, p_user_id, v_template, v_session, 'active')
  returning id into v_farm;

  -- Klon malen inn i apiaries/hives, tagget med demo_session_id.
  -- apiary_number/hive_number genereres av DB-triggere (BG-/KUBE-).
  for a in select * from jsonb_array_elements(v_config->'apiaries')
  loop
    insert into public.apiaries (user_id, name, type, location, demo_session_id)
    values (
      p_user_id,
      coalesce(nullif(a->>'name', ''), 'Kursbigård'),
      coalesce(nullif(a->>'type', ''), 'bigård'),
      a->>'location',
      v_session
    )
    returning id into v_apiary;

    for h in select * from jsonb_array_elements(coalesce(a->'hives', '[]'::jsonb))
    loop
      insert into public.hives (
        user_id, apiary_id, hive_number, name, type, strength, status,
        queen_year, queen_color, demo_session_id
      ) values (
        p_user_id,
        v_apiary,
        null,
        h->>'name',
        coalesce(nullif(h->>'type', ''), 'PRODUKSJON'),
        coalesce(nullif(h->>'strength', ''), 'medium'),
        coalesce(nullif(h->>'status', ''), 'aktiv'),
        nullif(h->>'queen_year', '')::int,
        h->>'queen_color',
        v_session
      );
    end loop;
  end loop;

  return jsonb_build_object('farm_id', v_farm, 'demo_session_id', v_session);
end;
$$;

grant execute on function public.bk_start_course_farm(uuid, uuid) to authenticated, service_role;

-- ============================================================
-- 5. bk_create_real_apiary_from_farm() — kurs → reell bigård (Task 8)
-- ============================================================
-- Kopierer struktur (kubetyper/konfigurasjon) men INGEN inspeksjoner/logger.
create or replace function public.bk_create_real_apiary_from_farm(
  p_demo_session_id uuid,
  p_user_id uuid,
  p_new_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new uuid;
  h record;
begin
  if p_demo_session_id is null or p_user_id is null then
    raise exception 'Mangler parametre';
  end if;

  if auth.uid() is distinct from p_user_id and not public.bk_is_staff() then
    raise exception 'Ikke tilgang';
  end if;

  -- Valider at brukeren eier denne kursbigården.
  if not exists (
    select 1 from public.bk_course_farms f
    where f.demo_session_id = p_demo_session_id and f.user_id = p_user_id
  ) then
    raise exception 'Kursbigården tilhører ikke brukeren';
  end if;

  -- Ny reell bigård (uten demo_session_id).
  insert into public.apiaries (user_id, name, type, location)
  values (p_user_id, coalesce(nullif(p_new_name, ''), 'Min bigård'), 'bigård', null)
  returning id into v_new;

  -- Kopier kube-struktur (kun konfigurasjon, ingen data).
  for h in
    select * from public.hives where demo_session_id = p_demo_session_id
  loop
    insert into public.hives (
      user_id, apiary_id, hive_number, name, type, strength, status,
      queen_year, queen_color
    ) values (
      p_user_id, v_new, null, h.name, h.type, h.strength, h.status,
      h.queen_year, h.queen_color
    );
  end loop;

  update public.bk_course_farms
    set status = 'converted'
    where demo_session_id = p_demo_session_id;

  return v_new;
end;
$$;

grant execute on function public.bk_create_real_apiary_from_farm(uuid, uuid, text) to authenticated, service_role;

-- ============================================================
-- 6. RLS
-- ============================================================
alter table public.bk_course_farm_templates enable row level security;
alter table public.bk_course_farms enable row level security;

-- Maler: lesbare for alle autentiserte (ikke sensitive); skriv staff.
drop policy if exists "bk_course_farm_templates_select" on public.bk_course_farm_templates;
create policy "bk_course_farm_templates_select"
  on public.bk_course_farm_templates for select to authenticated
  using (true);

drop policy if exists "bk_course_farm_templates_write" on public.bk_course_farm_templates;
create policy "bk_course_farm_templates_write"
  on public.bk_course_farm_templates for all to authenticated
  using (public.bk_is_staff()) with check (public.bk_is_staff());

-- Farmer: eieren ser egen; staff ser alle. Skriv: eier (INSERT/UPDATE) eller staff.
drop policy if exists "bk_course_farms_select" on public.bk_course_farms;
create policy "bk_course_farms_select"
  on public.bk_course_farms for select to authenticated
  using (user_id = auth.uid() or public.bk_is_staff());

drop policy if exists "bk_course_farms_write" on public.bk_course_farms;
create policy "bk_course_farms_write"
  on public.bk_course_farms for all to authenticated
  using (user_id = auth.uid() or public.bk_is_staff())
  with check (user_id = auth.uid() or public.bk_is_staff());

NOTIFY pgrst, 'reload schema';
