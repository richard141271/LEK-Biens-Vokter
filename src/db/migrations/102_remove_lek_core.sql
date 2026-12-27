-- Migrasjon 102: Fjern lek_core-skjema (konsolider til public som én sannhet)
--
-- lek_core ble bygget for en "delt kjerne på tvers av produkter" som aldri har skjedd.
-- I dag speiler den bare public.hives/apiaries med egne numre, noe som skaper forvirring.
-- Mattilsynet-registeret vil nå lese direkte fra public.
--
-- Dette er en non-destruktiv migrasjon for brukerdata:
--   - core_apiary_id / core_hive_id fjernes (de var bare pekere til lek_core)
--   - lek_core-skjemaet droppes
--   - member_number beholdes (har egen sekvens i public.profiles)

-- 1. Fjern kolonner som peker til lek_core
ALTER TABLE public.apiaries DROP COLUMN IF EXISTS core_apiary_id;
ALTER TABLE public.hives DROP COLUMN IF EXISTS core_hive_id;

-- 2. Dropp public-views som eksponerer lek_core (disse er avhengigheter av skjemaet)
DROP VIEW IF EXISTS public.lek_core_beekeepers CASCADE;
DROP VIEW IF EXISTS public.lek_core_apiaries CASCADE;
DROP VIEW IF EXISTS public.lek_core_hives CASCADE;

-- 3. Dropp hele lek_core-skjemaet
DROP SCHEMA IF EXISTS lek_core CASCADE;

-- 4. Sørg for at member_number-sekvensen er høyere enn alle eksisterende member_number
--    (tidligere ble member_number overskrevet med tallet fra lek_core.beekeeper_id som startet på 100001)
DO $$
DECLARE
    max_mem text;
    max_num integer;
    curr_seq bigint;
BEGIN
    SELECT max(member_number) INTO max_mem FROM public.profiles WHERE member_number ~ '^\d+$';
    max_num := COALESCE(NULLIF(max_mem, '')::integer, 0);

    -- Advance member_number_seq til minst max_num + 1, slik at nye brukere ikke får kollisjon
    IF max_num > 0 THEN
        PERFORM setval('public.member_number_seq', GREATEST(max_num + 1, (SELECT last_value FROM public.member_number_seq)));
    END IF;
END $$;
