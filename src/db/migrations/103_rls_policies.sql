-- Migrasjon 103: RLS policies for tabeller uten policies
--
-- Tabeller med RLS på men ingen policies: users, companies, stock_settings
-- Tabell med for løse policies: warroom_daily_focus (alle autentiserte kan slette)

-- ── users ──────────────────────────────────────────────────────
-- Brukere kan se seg selv og andre i samme selskap
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own" ON public.users
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_insert_own" ON public.users;
CREATE POLICY "users_insert_own" ON public.users
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ── companies ──────────────────────────────────────────────────
-- Autentiserte brukere kan lese selskaper (for nedtrekksmenyer)
DROP POLICY IF EXISTS "companies_read_auth" ON public.companies;
CREATE POLICY "companies_read_auth" ON public.companies
  FOR SELECT USING (auth.role() = 'authenticated');

-- Bare admin kan oppdatere/opprette selskaper
DROP POLICY IF EXISTS "companies_admin_write" ON public.companies;
CREATE POLICY "companies_admin_write" ON public.companies
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- ── stock_settings ─────────────────────────────────────────────
-- Autentiserte brukere kan lese (for visning)
DROP POLICY IF EXISTS "stock_settings_read_auth" ON public.stock_settings;
CREATE POLICY "stock_settings_read_auth" ON public.stock_settings
  FOR SELECT USING (auth.role() = 'authenticated');

-- Bare admin kan endre
DROP POLICY IF EXISTS "stock_settings_admin_write" ON public.stock_settings;
CREATE POLICY "stock_settings_admin_write" ON public.stock_settings
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- ── warroom_daily_focus ────────────────────────────────────────
-- Alle autentiserte kan lese dagens fokus
DROP POLICY IF EXISTS "warroom_read_auth" ON public.warroom_daily_focus;
CREATE POLICY "warroom_read_auth" ON public.warroom_daily_focus
  FOR SELECT USING (auth.role() = 'authenticated');

-- Alle autentiserte kan opprette
DROP POLICY IF EXISTS "warroom_insert_auth" ON public.warroom_daily_focus;
CREATE POLICY "warroom_insert_auth" ON public.warroom_daily_focus
  FOR INSERT WITH CHECK (auth.uid() = created_by);

-- Bare oppretter eller admin kan endre/slette
DROP POLICY IF EXISTS "warroom_update_owner" ON public.warroom_daily_focus;
CREATE POLICY "warroom_update_owner" ON public.warroom_daily_focus
  FOR UPDATE USING (
    auth.uid() = created_by OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  ) WITH CHECK (
    auth.uid() = created_by OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "warroom_delete_owner" ON public.warroom_daily_focus;
CREATE POLICY "warroom_delete_owner" ON public.warroom_daily_focus
  FOR DELETE USING (
    auth.uid() = created_by OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- Fjern de gamle for løse policies
DROP POLICY IF EXISTS "Manage daily focus" ON public.warroom_daily_focus;
DROP POLICY IF EXISTS "View daily focus" ON public.warroom_daily_focus;
