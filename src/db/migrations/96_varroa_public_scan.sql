-- ============================================================
-- Migrasjon 96: Offentlig LEK-VarroaScan™ (uten innlogging)
-- ============================================================
--
-- Oppretter en egen storage-bucket for bilder lastet opp av
-- anonyme besøkende via den offentlige skanneren.
--
-- Bildene er PUBLIC (Roboflow skal hente dem), men skriving
-- skjer utelukkende via service-role (server-side i
-- /api/varroa/public/scan) — ingen kan laste opp direkte.
--
-- Additive: ingen eksisterende data røres.

-- ============================================================
-- 1. STORAGE: varroa-public-images bucket
-- ============================================================

insert into storage.buckets (id, name, public)
values ('varroa-public-images', 'varroa-public-images', true)
on conflict (id) do nothing;

-- Alle kan lese (public bucket — Roboflow trenger tilgang)
create policy "varroa_public_images_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'varroa-public-images');

-- Ingen anonym skriving — kun service-role laster opp via server.
-- Denne policyen blokkerer anon/authenticated insert.
create policy "varroa_public_images_no_client_insert"
  on storage.objects for insert
  to public
  with check (false);

create policy "varroa_public_images_no_client_insert_auth"
  on storage.objects for insert
  to authenticated
  with check (false);

-- Service-role har all tilgang (trenger ingen policy — den
-- omgår RLS). Denne policyen er bare for å gjøre eksplisitt
-- at admin også kan slette/oppdatere.
create policy "varroa_public_images_all_admin"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'varroa-public-images'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(p.role) = 'admin'
    )
  );
