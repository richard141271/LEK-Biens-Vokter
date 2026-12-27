-- Migrasjon 102: Fjern lek_core-skjema (konsolider til public som én sannhet)
--
-- lek_core ble bygget for en "delt kjerne på tvers av produkter" som aldri har skjedd.
-- I dag speiler den bare public.hives/apiaries med egne numre, noe som skaper forvirring.
-- Mattilsynet-registeret vil nå lese direkte fra public.
--
-- Dette er en non-destruktiv migrasjon for brukerdata:
--   - core_apiary_id / core_hive_id fjernes (de var bare pekere til lek_core)
--   - lek_core-skjemaet droppes
--   - member_number beholdes og får egen DB-sekvens + trigger

-- 1. Fjern kolonner som peker til lek_core
ALTER TABLE public.apiaries DROP COLUMN IF EXISTS core_apiary_id;
ALTER TABLE public.hives DROP COLUMN IF EXISTS core_hive_id;

-- 2. Dropp public-views som eksponerer lek_core (disse er avhengigheter av skjemaet)
DROP VIEW IF EXISTS public.lek_core_beekeepers CASCADE;
DROP VIEW IF EXISTS public.lek_core_apiaries CASCADE;
DROP VIEW IF EXISTS public.lek_core_hives CASCADE;

-- 3. Dropp hele lek_core-skjemaet
DROP SCHEMA IF EXISTS lek_core CASCADE;

-- 4. Opprett member_number-sekvens og trigger (hvis de ikke finnes)
--    Tidligere ble member_number generert av lek_core (BR-NNNNNN).
--    Nå håndteres det av en DB-sekvens direkte på profiles.
CREATE SEQUENCE IF NOT EXISTS public.member_number_seq START 100001;

CREATE OR REPLACE FUNCTION public.generate_member_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.member_number IS NULL OR NEW.member_number = '' THEN
    NEW.member_number := nextval('public.member_number_seq')::TEXT;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_member_number_trigger ON public.profiles;
CREATE TRIGGER set_member_number_trigger
BEFORE INSERT ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.generate_member_number();

-- 5. Synkroniser sekvensen til høyeste eksisterende member_number + 1
--    (lek_core brukte tall fra 100001, så sekvensen må være høyere enn alle eksisterende)
DO $$
DECLARE
    max_mem text;
    max_num integer;
    curr_seq bigint;
BEGIN
    SELECT max(member_number) INTO max_mem FROM public.profiles WHERE member_number ~ '^\d+$';
    max_num := COALESCE(NULLIF(max_mem, '')::integer, 0);

    IF max_num > 0 THEN
        PERFORM setval('public.member_number_seq', GREATEST(max_num + 1, (SELECT last_value FROM public.member_number_seq)));
    END IF;
END $$;

-- 6. Backfill profiler som mangler member_number
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT id FROM public.profiles WHERE member_number IS NULL OR member_number = ''
    LOOP
        UPDATE public.profiles
        SET member_number = nextval('public.member_number_seq')::TEXT
        WHERE id = r.id;
    END LOOP;
END $$;
