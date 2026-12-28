-- Mattilsynet-kontrollbesøk: egen tabell for kontrollresultater
-- Lagrer sjekkliste, merknader og resultat for hvert kontrollbesøk

CREATE TABLE IF NOT EXISTS public.control_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apiary_id UUID NOT NULL REFERENCES public.apiaries(id) ON DELETE CASCADE,
  inspector_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checklist JSONB NOT NULL DEFAULT '{}',
  notes TEXT,
  result TEXT NOT NULL CHECK (result IN ('godkjent', 'ikke_godkjent', 'merknader')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS control_inspections_apiary_idx
  ON public.control_inspections (apiary_id, created_at DESC);

ALTER TABLE public.control_inspections ENABLE ROW LEVEL SECURITY;

-- Mattilsynet/admin kan lese alle kontrollbesøk
CREATE POLICY "inspectors can view all control inspections"
ON public.control_inspections
FOR SELECT
USING (is_admin_or_inspector());

-- Eier kan lese kontrollbesøk for egne bigårder
CREATE POLICY "owners can view own apiary control inspections"
ON public.control_inspections
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.apiaries a
    WHERE a.id = control_inspections.apiary_id
      AND a.user_id = auth.uid()
  )
);

-- Mattilsynet/admin kan opprette kontrollbesøk
CREATE POLICY "inspectors can insert control inspections"
ON public.control_inspections
FOR INSERT
WITH CHECK (is_admin_or_inspector());

-- Mattilsynet/admin kan oppdatere kontrollbesøk
CREATE POLICY "inspectors can update control inspections"
ON public.control_inspections
FOR UPDATE
USING (is_admin_or_inspector());

-- Koble kontrollbesøk til bigårdsloggen
ALTER TABLE public.apiary_notes
ADD COLUMN IF NOT EXISTS control_inspection_id UUID
REFERENCES public.control_inspections(id) ON DELETE SET NULL;

-- Mattilsynet/admin kan legge til notater i bigårdsloggen (for kontrollbesøk)
DROP POLICY IF EXISTS "inspectors can insert apiary_notes" ON public.apiary_notes;
CREATE POLICY "inspectors can insert apiary_notes"
ON public.apiary_notes
FOR INSERT
WITH CHECK (is_admin_or_inspector());

-- Mattilsynet/admin kan lese bigårdsnotater
DROP POLICY IF EXISTS "inspectors can view apiary_notes" ON public.apiary_notes;
CREATE POLICY "inspectors can view apiary_notes"
ON public.apiary_notes
FOR SELECT
USING (is_admin_or_inspector());

-- Mattilsynet/admin kan lese sertifiseringer
DROP POLICY IF EXISTS "inspectors can view apiary certifications" ON public.apiary_certifications;
CREATE POLICY "inspectors can view apiary certifications"
ON public.apiary_certifications
FOR SELECT
USING (is_admin_or_inspector());

-- Mattilsynet/admin kan lese varroa-observasjoner
DROP POLICY IF EXISTS "inspectors can view varroa observations" ON public.varroa_observations;
CREATE POLICY "inspectors can view varroa observations"
ON public.varroa_observations
FOR SELECT
USING (is_admin_or_inspector());

NOTIFY pgrst, 'reload schema';
