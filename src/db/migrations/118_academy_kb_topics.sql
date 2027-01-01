-- ============================================================
-- Migrasjon 118: LEK-Bieakademiet™ — Knowledge Core-fagområde
-- ============================================================
-- Oppretter fagområdet «Bieakademiet» med ett tema (undertema)
-- per kursmodul i «Nybegynnerkurs i birøkt» (10 moduler).
--
-- Kun STRUKTUR (topics). Fagartikler (kb_entries) skrives av
-- kurator og lenkes til leksjoner via bk_lesson_entries.
--
-- Idempotent: ON CONFLICT (slug) DO NOTHING / NOT EXISTS.
-- ============================================================

-- 1) Toppnivå: fagområdet «Bieakademiet»
insert into public.kb_topics (slug, title, category, description, sort_order, status)
values (
  'bieakademiet',
  'Bieakademiet',
  'LEK-Bieakademiet',
  'Fagområde for LEK-Bieakademiet™. Ett tema per kursmodul i Nybegynnerkurs i birøkt.',
  20,
  'aktiv'
)
on conflict (slug) do nothing;

-- 2) Ett tema per kursmodul (10 moduler)
with parent as (select id from public.kb_topics where slug = 'bieakademiet')
insert into public.kb_topics (slug, title, category, parent_id, sort_order, status, description)
select s.slug, s.title, 'LEK-Bieakademiet', parent.id, s.sort_order, 'aktiv', s.description
from parent
cross join (values
  ('bieakademiet-bienes-biologi',     'Bienes biologi',                  10, 'Grunnleggende forståelse av honningbienes anatomi, sanser og samfunnsstruktur.'),
  ('bieakademiet-utstyr-verktoy',     'Utstyr og verktøy',               20, 'Kuber, rammer, verneutstyr og verktøy du trenger.'),
  ('bieakademiet-aret-bigarden-1',    'Året i bigården – del 1',         30, 'Vår og sommer: vekst, sverming og stell.'),
  ('bieakademiet-aret-bigarden-2',    'Året i bigården – del 2',         40, 'Høst og vinter: høsting, fôring og vinterro.'),
  ('bieakademiet-biehelse-sykdommer', 'Biehelse og sykdommer',           50, 'Varroa, sykdommer og godt smittevern.'),
  ('bieakademiet-trekkplanter',       'Trekkplanter og landskapet',      60, 'Godt trekk og birøkt i nærmiljøet.'),
  ('bieakademiet-praktisk-arbeid',    'Praktisk arbeid i bigården',      70, 'Inspeksjonsteknikk og dokumentasjon.'),
  ('bieakademiet-avleggere',          'Avleggere og formering',          80, 'Øke besetningen på en bærekraftig måte.'),
  ('bieakademiet-honning-voks',       'Honning og voks',                 90, 'Behandling av honning og voksprodukter.'),
  ('bieakademiet-okologisk',          'Økologisk birøkt og bærekraft',  100, 'Birøkt med respekt for naturen.')
) as s(slug, title, sort_order, description)
where not exists (select 1 from public.kb_topics t where t.slug = s.slug);

NOTIFY pgrst, 'reload schema';
