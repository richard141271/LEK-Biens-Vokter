-- ============================================================
-- Migrasjon 97: Bunnbrett-referanser for ML-klassifisering
-- ============================================================
--
-- Lagrer embeddings (512-dim CLIP-vektorer) for referanse-bilder
-- av bunnbrett. Disse brukes til å avgjøre om et nytt bilde er et
-- bunnbrett ved å sammenligne dets embedding med referansene
-- (cosine-likhet, k-NN).
--
-- Admin kan legge til referanser fra VarroaScan-admin (marker en
-- innsending som "dette er et bunnbrett") — systemet trekker ut
-- embeddingen og lagrer den her.
--
-- Additive: ingen eksisterende data røres.

-- ============================================================
-- Tabell: bottom_board_references
-- ============================================================

create table if not exists public.bottom_board_references (
  id uuid primary key default gen_random_uuid(),
  image_path text not null,
  image_url text not null,
  embedding float8[] not null,
  source_submission_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- RLS: bare admin kan lese/skrive.
alter table public.bottom_board_references enable row level security;

create policy "bottom_board_references_admin_read"
  on public.bottom_board_references for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(p.role) = 'admin'
    )
  );

create policy "bottom_board_references_admin_insert"
  on public.bottom_board_references for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(p.role) = 'admin'
    )
  );

create policy "bottom_board_references_admin_delete"
  on public.bottom_board_references for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(p.role) = 'admin'
    )
  );

-- Indeks på created_at for sortering.
create index if not exists idx_bb_references_created_at
  on public.bottom_board_references (created_at);
