-- ============================================================
-- Migrasjon: Bildedimensjoner på varroa_submissions
-- ============================================================
--
-- Eksport til Roboflow trenger bildets faktiske dimensjoner for å
-- lage korrekt VOC-XML. Tidligere ble 2560x2560 hardkodet, noe som
-- fikk Roboflow til å skalere koordinatene feil (alle bokser forskjøvet
-- mot øvre venstre hjørne).
--
-- Additive: nye kolonner, ingen eksisterende data røres.

alter table public.varroa_submissions
  add column if not exists image_width integer,
  add column if not exists image_height integer;

-- Indeks for å finne innsendinger uten dimensjoner (for backfill).
create index if not exists varroa_submissions_missing_dims_idx
  on public.varroa_submissions (id)
  where image_width is null or image_height is null;
