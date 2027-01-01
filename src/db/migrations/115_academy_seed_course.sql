-- ============================================================
-- Migrasjon 115: LEK-Bieakademiet™ — seed kursstruktur (Task 17)
-- ============================================================
-- Seeder Nybegynnerkurs i birøkt v1 med 10 moduler, leksjoner og
-- læringsmål. Kun STRUKTUR — fagartikler lenkes fra Knowledge Core
-- av instruktør senere.
--
-- Idempotent: hvis kurset med slug 'nybegynnerkurs-birokt' finnes,
-- gjøres ingenting.
-- ============================================================

do $$
declare
  v_course uuid;
  v_module uuid;
  v_lesson uuid;
begin
  if exists (select 1 from public.bk_courses where slug = 'nybegynnerkurs-birokt') then
    raise notice 'Seed hoppet over: kurset finnes allerede.';
    return;
  end if;

  insert into public.bk_courses (slug, title, description, version, total_hours, practical_hours_min, price_nok, status, published_at)
  values (
    'nybegynnerkurs-birokt',
    'Nybegynnerkurs i birøkt',
    'Et komplett grunnkurs i birøkt: bienes biologi, utstyr, året i bigården, biehelse, trekkplanter, praktisk arbeid, avleggere, honning og økologisk birøkt. Kurset kombinerer teori, quiz og praktiske oppgaver i appen.',
    1, 40, 15, 0, 'published', timezone('utc'::text, now())
  )
  returning id into v_course;

  -- Modul 1
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Bienes biologi', 'Grunnleggende forståelse av honningbienes anatomi, sanser og samfunnsstruktur.', 1, 4)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Bienes anatomi og sanser', 'Hvordan bien er bygd og hvordan den oppfatter verden.', 1, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Kjenne hoveddelene i biens kropp og deres funksjon', 1),
    (v_lesson, 'Forstå hvordan bien bruker syn, lukt og følesans', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Dronningen, arbeiderne og drone', 'De tre bienes rolle i samfunnet.', 2, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Forklare dronningens, arbeidernes og dronenes oppgaver', 1),
    (v_lesson, 'Forstå samfunnets årssyklus', 2);

  -- Modul 2
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Utstyr og verktøy', 'Kuber, rammer, verneutstyr og verktøy du trenger.', 2, 4)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Kuber og rammer', 'Ulike kubetyper og hvordan de brukes.', 1, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Kjenne til vanlige kubetyper og oppbygning', 1),
    (v_lesson, 'Forstå mål og bruk av rammer og vokstavler', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Verneutstyr og verktøy', 'Riktig utstyr for trygg og effektiv birøkt.', 2, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Velge riktig verneutstyr', 1),
    (v_lesson, 'Bruke birøktverktøy på en forsvarlig måte', 2);

  -- Modul 3
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Året i bigården – del 1', 'Vår og sommer: vekst, sverming og stell.', 3, 4)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Vårinspeksjon og vårstell', 'Hva du sjekker og gjør tidlig på våren.', 1, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Gjennomføre en vårinspeksjon', 1),
    (v_lesson, 'Vurdere samfunnets styrke og behov om våren', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Sverming og samfunnsvekst', 'Forebygge sverming og følge utviklingen.', 2, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Forklare hvorfor biene svermer', 1),
    (v_lesson, 'Iverksette tiltak mot sverming', 2);

  -- Modul 4
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Året i bigården – del 2', 'Høst og vinter: høsting, fôring og vinterro.', 4, 4)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Høststelling og fôring', 'Hvordan forberede samfunnet på vinteren.', 1, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Vurdere behov for fôr om høsten', 1),
    (v_lesson, 'Gjennomføre riktig høstfôring', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Vinterforberedelser', 'Sikre at samfunnet overlever vinteren.', 2, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Klargjøre kuben for vinteren', 1),
    (v_lesson, 'Forstå vinterbienes behov', 2);

  -- Modul 5
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Biehelse og sykdommer', 'Varroa, sykdommer og godt smittevern.', 5, 5)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Varroamidd', 'Forstå, overvåke og bekjempe varroa.', 1, 3, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Forklare varroamiddens livssyklus', 1),
    (v_lesson, 'Overvåke middetrykk i samfunnet', 2),
    (v_lesson, 'Velge og gjennomføre behandling', 3);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Sykdommer og skadegjørere', 'Gjenkjenne og håndtere vanlige trusler.', 2, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Gjenkjenne tegn på sykdom', 1),
    (v_lesson, 'Vite når myndighetene skal varsles', 2);

  -- Modul 6
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Trekkplanter og landskapet', 'Godt trekk og birøkt i nærmiljøet.', 6, 3)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Gode trekkplanter', 'Bienes viktigste næringsplanter.', 1, 2, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Kjenne igjen viktige trekkplanter', 1),
    (v_lesson, 'Legge til rette for godt trekk', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Birøkt i nærmiljøet', 'Hensyn til naboer, dyrevelferd og regelverk.', 2, 1, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Plassere bigården forsvarlig', 1),
    (v_lesson, 'Forstå regler for birøkt', 2);

  -- Modul 7
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Praktisk arbeid i bigården', 'Inspeksjonsteknikk og dokumentasjon.', 7, 5)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Inspeksjonsteknikk', 'Rolig og systematisk gjennomgang av kuben.', 1, 3, 'praksis') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Gjennomføre en rolig og systematisk inspeksjon', 1),
    (v_lesson, 'Vurdere yngle, mat og dronning', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Merking og journalføring', 'Dokumentere arbeidet i appen.', 2, 2, 'digital') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Føre journal i LEK-Biens Vokter', 1),
    (v_lesson, 'Bruke inspeksjonsdata til oppfølging', 2);

  -- Modul 8
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Avleggere og formering', 'Øke besetningen på en bærekraftig måte.', 8, 3)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Å lage avlegger', 'Praktisk metode for å lage nye samfunn.', 1, 3, 'praksis') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Lage en avlegger fra et sterkt samfunn', 1),
    (v_lesson, 'Følge opp avleggeren gjennom sesongen', 2);

  -- Modul 9
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Honning og voks', 'Behandling av honning og voksprodukter.', 9, 3)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Slynging og honningbehandling', 'Fra ramme til ferdig honning.', 1, 2, 'praksis') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Slynge og filtrere honning', 1),
    (v_lesson, 'Oppbevare honning riktig', 2);
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Voks og utstyr', 'Utnytte voksen og stelle utstyr.', 2, 1, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Rense og bruke voks', 1);

  -- Modul 10
  insert into public.bk_modules (course_id, title, description, sort_order, hours)
    values (v_course, 'Økologisk birøkt og bærekraft', 'Birøkt med respekt for naturen.', 10, 3)
    returning id into v_module;
  insert into public.bk_lessons (module_id, title, description, sort_order, hours, lesson_type)
    values (v_module, 'Økologiske prinsipper', 'Bærekraftig drift og dyrevelferd.', 1, 3, 'teori') returning id into v_lesson;
  insert into public.bk_learning_objectives (lesson_id, text, sort_order) values
    (v_lesson, 'Forstå prinsipper for økologisk birøkt', 1),
    (v_lesson, 'Drive bærekraftig over tid', 2);

  raise notice 'Seed fullført: kurs % med 10 moduler.', v_course;
end
$$;

-- Standard kursbigård-mal for kurset (gjenbrukes av bk_start_course_farm).
do $$
declare
  v_course uuid;
begin
  select id into v_course from public.bk_courses where slug = 'nybegynnerkurs-birokt';
  if v_course is null then
    return;
  end if;
  if exists (select 1 from public.bk_course_farm_templates where course_id = v_course) then
    return;
  end if;

  insert into public.bk_course_farm_templates (course_id, name, config)
  values (
    v_course,
    'Standard kursbigård',
    jsonb_build_object(
      'apiaries', jsonb_build_array(
        jsonb_build_object(
          'name', 'Kursbigården',
          'type', 'bigård',
          'location', 'Øvingsplass',
          'hives', jsonb_build_array(
            jsonb_build_object('name', 'Kube 1', 'type', 'PRODUKSJON', 'strength', 'sterk'),
            jsonb_build_object('name', 'Kube 2', 'type', 'PRODUKSJON', 'strength', 'medium'),
            jsonb_build_object('name', 'Kube 3', 'type', 'AVLEGGER', 'strength', 'svak')
          )
        )
      )
    )
  );
end
$$;

NOTIFY pgrst, 'reload schema';
