-- Migrasjon 106: Rydd opp i nummerering — én kilde til sannhet (DB)
--
-- Rotårsak til nummereringsproblemer:
--   1. member_number_seq sto på 100011 mens største eksisterende var 109148
--      (sekvensen ble aldri synkronisert riktig).
--   2. apiary_number / hive_number ble generert klient-side (max+1) på 8 steder
--      i stedet for av DB. To samtidige inserts gir kollisjon.
--   3. hives manglet en "name"-kolonne, så fritekst havnet i hive_number.
--   4. "Oppstart"-type laget OS- numre som ikke hørte hjemme.
--
-- Denne migrasjonen:
--   - Renummererer member_number (100001+) sekvensielt etter created_at
--   - Legger til name-kolonne på hives
--   - Flytter fritekst fra *_number til name
--   - Konverterer OS- → BG-
--   - Renummererer apiary_number (per bruker, per type: BG-/LG-/BIL-)
--   - Renummererer hive_number (per bruker: KUBE-)
--   - Oppretter DB-triggere for generering av apiary_number / hive_number
--   - Setter type='oppstart' → 'bigård'

BEGIN;

-- ═══════════════════════════════════════════════════════════════════
-- 1. member_number: renummerer sekvensielt (100001+)
-- ═══════════════════════════════════════════════════════════════════
DO $$
DECLARE
    r RECORD;
    counter integer := 100001;
BEGIN
    FOR r IN
        SELECT id
        FROM public.profiles
        ORDER BY created_at ASC, id ASC
    LOOP
        UPDATE public.profiles
        SET member_number = counter::text
        WHERE id = r.id;
        counter := counter + 1;
    END LOOP;
END $$;

-- Synkroniser sekvensen til høyeste member_number + 1
SELECT setval(
    'public.member_number_seq',
    (SELECT COALESCE(MAX(member_number::integer), 100001) + 1
     FROM public.profiles
     WHERE member_number ~ '^[0-9]+$'),
    false
);

-- Legg til UNIQUE constraint på member_number (først fjern duplikater hvis noen)
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT member_number, count(*)
        FROM public.profiles
        WHERE member_number IS NOT NULL
        GROUP BY member_number
        HAVING count(*) > 1
    LOOP
        -- For hvert duplikat, legg til en løpende suffiks på de siste radene
        EXECUTE format(
            'UPDATE public.profiles SET member_number = %L || ''_dup'' WHERE id IN (
                SELECT id FROM public.profiles WHERE member_number = %L ORDER BY created_at DESC OFFSET 1
            )',
            r.member_number, r.member_number
        );
    END LOOP;
END $$;

ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_member_number_key UNIQUE (member_number);

-- ═══════════════════════════════════════════════════════════════════
-- 2. Legg til name-kolonne på hives
-- ═══════════════════════════════════════════════════════════════════
ALTER TABLE public.hives ADD COLUMN IF NOT EXISTS name text;

-- Gjør *_number midlertidig nullable (for å flytte fritekst til name før renummerering)
ALTER TABLE public.hives ALTER COLUMN hive_number DROP NOT NULL;
ALTER TABLE public.apiaries ALTER COLUMN apiary_number DROP NOT NULL;

-- ═══════════════════════════════════════════════════════════════════
-- 3. Flytt fritekst fra hive_number → name, sett hive_number = NULL
--    (hvis hive_number ikke matcher KUBE-\d+)
-- ═══════════════════════════════════════════════════════════════════
UPDATE public.hives
SET name = hive_number,
    hive_number = NULL
WHERE hive_number IS NOT NULL
  AND hive_number !~ '^KUBE-\d+$';

-- ═══════════════════════════════════════════════════════════════════
-- 4. Flytt fritekst fra apiary_number → name, sett apiary_number = NULL
--    (hvis apiary_number ikke matcher (BG|LG|BIL|OS)-\d+)
-- ═══════════════════════════════════════════════════════════════════
UPDATE public.apiaries
SET name = COALESCE(NULLIF(name, ''), apiary_number),
    apiary_number = NULL
WHERE apiary_number IS NOT NULL
  AND apiary_number !~ '^(BG|LG|BIL|OS)-\d+$';

-- OS- numre konverteres til BG- automatisk i renummereringstrinnet nedenfor.
-- Bare sørg for at type er riktig.
UPDATE public.apiaries
SET type = 'bigård'
WHERE type = 'oppstart';

-- Nullstill alle nummer FØR renummerering (unngår unique-kollisjoner midt i prosessen)
UPDATE public.apiaries SET apiary_number = NULL;
UPDATE public.hives SET hive_number = NULL;

-- ═══════════════════════════════════════════════════════════════════
-- 6. Renummerer apiary_number per (user_id, type)
--    bigård → BG-001, BG-002, ...
--    lager  → LG-001, LG-002, ...
--    bil    → BIL-001, BIL-002, ...
-- ═══════════════════════════════════════════════════════════════════
DO $$
DECLARE
    r RECORD;
    counter integer;
    prefix text;
    prev_user uuid;
    prev_type text;
BEGIN
    FOR r IN
        SELECT id, user_id, type
        FROM public.apiaries
        ORDER BY user_id, type, created_at, id
    LOOP
        IF r.type = 'lager' THEN
            prefix := 'LG';
        ELSIF r.type = 'bil' THEN
            prefix := 'BIL';
        ELSE
            prefix := 'BG';
        END IF;

        IF prev_user IS DISTINCT FROM r.user_id OR prev_type IS DISTINCT FROM r.type THEN
            counter := 1;
        ELSE
            counter := counter + 1;
        END IF;

        UPDATE public.apiaries
        SET apiary_number = prefix || '-' || LPAD(counter::text, 3, '0')
        WHERE id = r.id;

        prev_user := r.user_id;
        prev_type := r.type;
    END LOOP;
END $$;

-- ═══════════════════════════════════════════════════════════════════
-- 7. Renummerer hive_number per user_id → KUBE-001, KUBE-002, ...
-- ═══════════════════════════════════════════════════════════════════
DO $$
DECLARE
    r RECORD;
    counter integer;
    prev_user uuid;
BEGIN
    FOR r IN
        SELECT id, user_id
        FROM public.hives
        ORDER BY user_id, created_at, id
    LOOP
        IF prev_user IS DISTINCT FROM r.user_id THEN
            counter := 1;
        ELSE
            counter := counter + 1;
        END IF;

        UPDATE public.hives
        SET hive_number = 'KUBE-' || LPAD(counter::text, 3, '0')
        WHERE id = r.id;

        prev_user := r.user_id;
    END LOOP;
END $$;

-- ═══════════════════════════════════════════════════════════════════
-- 8. DB-trigger: apiary_number (max+1 per user_id + type)
-- ═══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.generate_apiary_number()
RETURNS TRIGGER AS $$
DECLARE
    prefix text;
    next_num integer;
BEGIN
    IF NEW.apiary_number IS NULL OR NEW.apiary_number = '' THEN
        IF NEW.type = 'lager' THEN
            prefix := 'LG';
        ELSIF NEW.type = 'bil' THEN
            prefix := 'BIL';
        ELSE
            prefix := 'BG';
        END IF;

        SELECT COALESCE(MAX(CAST(SUBSTRING(apiary_number FROM '^[A-Z]+-([0-9]+)$') AS integer)), 0) + 1
        INTO next_num
        FROM public.apiaries
        WHERE user_id = NEW.user_id
          AND apiary_number ~ ('^' || prefix || '-[0-9]+$');

        NEW.apiary_number := prefix || '-' || LPAD(next_num::text, 3, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_apiary_number_trigger ON public.apiaries;
CREATE TRIGGER set_apiary_number_trigger
BEFORE INSERT ON public.apiaries
FOR EACH ROW
EXECUTE FUNCTION public.generate_apiary_number();

-- ═══════════════════════════════════════════════════════════════════
-- 9. DB-trigger: hive_number (max+1 per user_id)
-- ═══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.generate_hive_number()
RETURNS TRIGGER AS $$
DECLARE
    next_num integer;
BEGIN
    IF NEW.hive_number IS NULL OR NEW.hive_number = '' THEN
        SELECT COALESCE(MAX(CAST(SUBSTRING(hive_number FROM '^KUBE-([0-9]+)$') AS integer)), 0) + 1
        INTO next_num
        FROM public.hives
        WHERE user_id = NEW.user_id
          AND hive_number ~ '^KUBE-[0-9]+$';

        NEW.hive_number := 'KUBE-' || LPAD(next_num::text, 3, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_hive_number_trigger ON public.hives;
CREATE TRIGGER set_hive_number_trigger
BEFORE INSERT ON public.hives
FOR EACH ROW
EXECUTE FUNCTION public.generate_hive_number();

-- ═══════════════════════════════════════════════════════════════════
-- 10. Legg tilbake NOT NULL på *_number (alle har nå verdier)
-- ═══════════════════════════════════════════════════════════════════
ALTER TABLE public.hives ALTER COLUMN hive_number SET NOT NULL;
ALTER TABLE public.apiaries ALTER COLUMN apiary_number SET NOT NULL;

COMMIT;
