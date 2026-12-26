-- 101_inspections_owner_update_policy.sql
--
-- Eier av en kube skal kunne oppdatere sine egne inspeksjoner.
--
-- Bakgrunn: "Users can insert own inspections" og "Users can view own inspections"
-- eksisterer, men det manglet en UPDATE-policy for eieren. Dette førte til at
-- auto-save (persistInspection) gjorde INSERT OK, men UPDATE av eksisterende
-- inspeksjon feilet stille (0 rows affected, ingen error). Resultat: varroa-notater
-- og andre oppdateringer forsvant.
--
-- RLS gjelder kun for authenticated-rollen (ikke postgres/service_role som
-- omgås RLS).

DROP POLICY IF EXISTS "Users can update own inspections" ON inspections;
CREATE POLICY "Users can update own inspections"
  ON inspections
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
