-- Sikkerhet: skru på RLS for public-tabeller som manglet det.
-- Alle disse tabellene aksesseres kun via service-role (admin client),
-- så RLS blokkerer kun anon-tilgang (ingen funksjonelle endringer).

ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Ingen policies lagt til: service-role omgår RLS uansett.
-- Hvis autentiserte brukere skal ha lesetilgang senere, legg til policies her.
