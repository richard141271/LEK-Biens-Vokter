-- ============================================================
-- Migrasjon 95: Varroa-innsendinger (frittstående, ikke knyttet til kube)
-- ============================================================
--
-- Lar birøkter laste opp bunnbrett-bilder til LEK-VarroaScan™
-- for demoscener og treningsdata. Bildene er IKKE knyttet til
-- noen kube — kun eier-ID for statistikk og takk.
--
-- Alle bilder lagres (også dårlige), men bare gode sendes til
-- Roboflow for trening. Dårlige bilder markeres som 'ignored'
-- for statistikk over bildekvalitet.
--
-- Additive: nye tabeller, ingen eksisterende data røres.

-- ============================================================
-- 1. TABELL: varroa_submissions
-- ============================================================

create table if not exists public.varroa_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  image_url text not null,
  image_path text not null,
  status text not null default 'new'
    check (status in (
      'new',            -- AI har merket, venter på admin
      'in_progress',    -- admin jobber med det
      'review',         -- sendt til kontroll
      'approved',       -- godkjent av admin
      'ready_for_training', -- klart for trening
      'sent_to_roboflow',-- eksportert til Roboflow
      'archived',       -- ferdigbehandlet, arkivert
      'ignored'         -- dårlig bilde, beholdes kun for statistikk
    )),
  assigned_to uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  ai_mite_count integer not null default 0,
  manual_mite_count integer,
  ai_annotations jsonb not null default '[]'::jsonb,
  manual_annotations jsonb not null default '[]'::jsonb,
  model_version text,
  quality_score numeric,            -- auto-beregnet (0–1)
  quality_note text,                -- manuell overstyring hvis forskjellig
  comment text,
  flagged_for_training boolean not null default false,
  roboflow_image_id text,
  sent_to_roboflow_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists varroa_submissions_status_idx
  on public.varroa_submissions (status, created_at desc);
create index if not exists varroa_submissions_owner_idx
  on public.varroa_submissions (owner_id, created_at desc);
create index if not exists varroa_submissions_assigned_idx
  on public.varroa_submissions (assigned_to, status);

-- auto-oppdater updated_at
create or replace function public.touch_varroa_submission_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists trg_varroa_submissions_updated on public.varroa_submissions;
create trigger trg_varroa_submissions_updated
  before update on public.varroa_submissions
  for each row execute function public.touch_varroa_submission_updated_at();

-- ============================================================
-- 2. RLS
-- ============================================================

alter table public.varroa_submissions enable row level security;

-- Eier kan lese SIN egen innsending (for status/takk)
create policy "varroa_submissions_select_owner"
  on public.varroa_submissions for select
  to authenticated
  using (owner_id = auth.uid());

-- Admin kan lese og oppdatere alle (profiles.role = 'admin')
create policy "varroa_submissions_all_admin"
  on public.varroa_submissions for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(p.role) = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(p.role) = 'admin'
    )
  );

-- Autentisert bruker kan opprette en innsending (sin egen)
create policy "varroa_submissions_insert_owner"
  on public.varroa_submissions for insert
  to authenticated
  with check (owner_id = auth.uid());

-- ============================================================
-- 3. STORAGE: varroa-training-images bucket
-- ============================================================
-- Public slik at Roboflow kan hente bildene. Skriving er admin-only
-- via service-role (server-side), men brukere laster opp via
-- signerte URL-er generert av serveren.

insert into storage.buckets (id, name, public)
values ('varroa-training-images', 'varroa-training-images', true)
on conflict (id) do nothing;

-- Alle kan lese (public bucket)
create policy "varroa_training_images_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'varroa-training-images');

-- Autentiserte brukere kan laste opp EGNE bilder (under {user_id}/)
create policy "varroa_training_images_insert_owner"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'varroa-training-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Admin kan oppdatere/slette alle
create policy "varroa_training_images_all_admin"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'varroa-training-images'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(p.role) = 'admin'
    )
  );
