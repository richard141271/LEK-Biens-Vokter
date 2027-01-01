-- ============================================================
-- Migrasjon 119: Knowledge Core — Varroa-fagartikler
-- ============================================================
-- Seeder de 11 godkjente fagartiklene under fagområdet
-- «Varroa og midd» (topic slug 'varroa' fra migrasjon 98).
--
-- Kilde: artikler skrevet av kurator i staging. Kopien gjelder kun
-- kb_entries — det fantes ingen kilder, relasjoner eller reviews på
-- disse radene i staging.
--
-- Sortering i filen følger created_at fra staging.
--
-- Idempotent: hver setning krever at topic 'varroa' finnes OG at
-- artikkelens slug ikke allerede er satt inn.
-- ============================================================

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'varroamiddens-biologi-og-livssyklus', t.id, 'Varroamiddens biologi og livssyklus', 'Varroa destructor har to hovedfaser i livssyklusen: en spredningsfase der voksne hunnmidd oppholder seg på voksne bier, og en reproduksjonsfase der hunnmidden formerer seg i forseglede yngelceller. Midden er avhengig av honningbier for å fullføre livssyklusen. Den foretrekker droneyngel fremfor arbeideryngel, og kan bidra til spredning av virus som skader bifolket.', '# Varroamiddens biologi og livssyklus

## 1. Innledning

Varroamidden (*Varroa destructor*) er en parasittisk midd som lever på honningbier (*Apis*). Den er en av de mest betydningsfulle skadegjørerne i moderne birøkt.

Midden gjennomfører livssyklusen sin i tilknytning til honningbier. Den har to hovedfaser: en spredningsfase på voksne bier og en reproduksjonsfase inne i forseglede yngelceller.

Kunnskap om disse fasene er nødvendig for å forstå hvordan middbestanden utvikler seg i et bifolk, hvordan midden spres, og hvorfor målinger må tolkes i sammenheng med yngelmengde og årstid.

## 2. Spredningsfasen – midden på voksne bier

I spredningsfasen oppholder voksne hunnmidd seg på voksne bier. De transporteres rundt i bifolket og kan på denne måten finne nye yngelceller der de kan formere seg.

Midden finnes ofte på unge arbeidsbier som arbeider i yngelområdet. Disse biene har nær kontakt med yngelen og gir midden gode muligheter til å finne en egnet celle.

Spredningsfasen omtales også ofte som den phoretiske fasen i faglitteraturen.

Det er viktig å forstå at denne fasen ikke bare handler om transport. Midden kan også ta til seg næring fra vertsbien.

Forskning har vist at Varroa destructor ernærer seg av bienes fettlegemer. Dette gjelder både voksne bier og bier under utvikling.

## 3. Reproduksjonsfasen – midden i yngelcellene

Reproduksjonen skjer inne i forseglede yngelceller.

En voksen, befruktet hunnmidd forlater vertsbien og går inn i en yngelcelle kort tid før cellen forsegles av arbeidsbiene.

Når cellen er forseglet, starter reproduksjonsprosessen. Hunnmidden etablerer et næringssted på den utviklende bien og legger egg.

Det første egget utvikler seg til en hannmidd. De påfølgende eggene utvikler seg til hunnmidd.

Avkommet gjennomgår flere utviklingsstadier før hunnmiddene blir kjønnsmodne. Parring skjer inne i den forseglede yngelcellen.

Når den voksne bien klekkes, kan den opprinnelige hunnmidden og modne døtre forlate cellen sammen med bien.

Hannmidd og umodne hunnmidd forlater normalt ikke cellen. De er avhengige av forholdene inne i yngelcellen for å overleve og fullføre utviklingen.

## 4. Forskjell mellom droneyngel og arbeideryngel

Varroamidden foretrekker droneyngel fremfor arbeideryngel.

En viktig forklaring er at droneyngel har lengre utviklingstid enn arbeideryngel. Dette gir middene bedre tid til å utvikle seg og bli kjønnsmodne før bien klekkes.

USDA beskriver at en hunnmidd typisk kan produsere 1–2 modne døtre i arbeiderceller og 2–3 i droneceller. Dette er faglige beskrivelser av typiske resultater, ikke en garanti for hva som skjer i hver enkelt celle.

Forskjellen mellom droneyngel og arbeideryngel er viktig når man skal forstå formeringspotensialet og utviklingen av en Varroa-bestand.

## 5. Spredning mellom bifolk

Varroamidd kan spres mellom bifolk når bier med midd kommer i kontakt med bier fra andre samfunn.

Aktuelle spredningsveier omfatter blant annet:
- Røving mellom bifolk.
- Feilflyging og drift av bier mellom kuber.
- Flytting av bier eller yngel som inneholder midd.

Dette betyr at Varroa-utviklingen i en bigård ikke bare påvirkes av formeringen inne i den enkelte kuben. Spredning mellom samfunn kan også påvirke utviklingen.

## 6. Varroa og virus

Varroamidden er ikke bare en parasitt som svekker bien gjennom næringsopptak. Den kan også fungere som vektor for flere virus som rammer honningbier.

Blant virusene som er knyttet til Varroa, finner vi:
- Deformed Wing Virus (DWV).
- Acute Bee Paralysis Virus (ABPV).
- Israeli Acute Paralysis Virus (IAPV).
- Kashmir Bee Virus (KBV).

Særlig Deformed Wing Virus er nært knyttet til Varroa-infeksjoner.

Virusoverføring og parasittbelastning kan sammen påvirke bienes helse, utvikling og overlevelsesevne.

## 7. Betydningen for overvåking og måling

Varroamiddens livssyklus har direkte betydning for hvordan en birøkter skal forstå måleresultater.

Midd som befinner seg på voksne bier, er bare én del av den samlede middbestanden. En annen del befinner seg inne i forseglede yngelceller.

Derfor vil en måling av midd som faller ned på bunnbrettet, ikke nødvendigvis vise hele bestanden i bifolket.

Resultatet påvirkes blant annet av:
- Mengden forseglet yngel.
- Årstid og yngelaktivitet.
- Middens reproduksjon.
- Naturlig middedødelighet.
- Eventuelle behandlinger.
- Hvor lenge målingen har pågått.

En måling av naturlig nedfall må derfor ikke uten videre likestilles med en direkte telling av alle midd i kuben.

For LEK-VarroaScan™️ er dette et sentralt faglig prinsipp: Bildeanalyse og telling av midd på bunnbrett må forstås som en observasjon av et bestemt målegrunnlag, ikke som en fullstendig opptelling av alle midd i bifolket.

## 8. Faglig avgrensning

Denne artikkelen beskriver Varroamiddens biologi og livssyklus.

Den fastsetter ikke behandlingsgrenser, anbefalte behandlingstidspunkter eller terskelverdier for akseptabel middbelastning.

Slike vurderinger krever egne kunnskapsartikler med dokumenterte metoder, relevante måledata og faglig vurdering.

---

## Kilder og dokumentasjon

**1. USDA – Agricultural Research Service**

*Varroa Mite Life Cycle and Reproduction.*

USDA beskriver reproduksjon i arbeider- og droneyngel, eggutvikling og forskjellen i antall modne døtre.

https://www.ars.usda.gov/pacific-west-area/tucson-az/carl-hayden-bee-research-center/research/varroa/varroa-mite-life-cycle-and-reproduction/

**2. Taylor, T. & Rangel, J. (2022)**

*Understanding the Enemy: A Review of the Genetics, Behavior and Chemical Ecology of Varroa destructor, the Parasitic Mite of Apis mellifera.*

Journal of Insect Science, 22(1), 18.

Vitenskapelig oversiktsartikkel om Varroas biologi, atferd, spredning, ernæring og virus.

https://pmc.ncbi.nlm.nih.gov/articles/PMC8825774/

**3. World Organisation for Animal Health (WOAH) (2021)**

*Terrestrial Manual, Chapter 3.2.7 – Varroosis of honey bees.*

Internasjonal faglig referanse om Varroas livssyklus, spredning, reproduksjon, diagnostikk og virus.

https://www.woah.org/fileadmin/Home/eng/Health_standards/tahm/3.02.07_VARROOSIS.pdf

**4. Ramsey et al. (2019)**

*Varroa destructor feeds primarily on honey bee fat body tissue and not hemolymph.*

Proceedings of the National Academy of Sciences (PNAS).

Forskningsarbeid som dokumenterer betydningen av bienes fettlegemer som næringskilde for Varroa.

https://doi.org/10.1073/pnas.1818371116

---

**Faglig status:** Utkast – krever faglig gjennomgang før godkjenning og publisering.

**Avgrensning:** Artikkelen beskriver dokumentert biologi. Den skal ikke brukes alene som grunnlag for behandlingsbeslutninger.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'varroamiddens-biologi-og-livssyklus');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'naturlig-middnedfall-måling-og-tolkning-på-bunnbrett', t.id, 'Naturlig middnedfall – måling og tolkning på bunnbrett', 'Naturlig middnedfall på bunnbrett kan brukes til å overvåke Varroa-utviklingen i et bifolk. Antall midd som registreres i en måleperiode, gir et mål på naturlig nedfall, men er ikke en direkte opptelling av den totale middbestanden eller en sikker bestemmelse av angrepsgraden. Resultatet må tolkes i sammenheng med måleperiodens lengde, årstid, yngelstatus, bifolkets tilstand og eventuelle behandlinger.', '# Naturlig middnedfall – måling og tolkning på bunnbrett

## 1. Innledning

Naturlig middnedfall er en metode for å overvåke Varroa destructor i honningbifolk.

Metoden bygger på at midd faller ned fra biene eller fjernes fra yngelceller og havner på bunnbrettet. Ved å samle opp og telle middene over en bestemt tidsperiode kan birøkteren få informasjon om det naturlige middnedfallet i bifolket.

Metoden er relativt lite forstyrrende for bifolket og kan brukes til gjentatte observasjoner gjennom sesongen.

Det er imidlertid viktig å forstå begrensningene: Naturlig middnedfall viser hvor mange midd som er registrert på bunnbrettet i måleperioden. Det gir ikke en direkte opptelling av alle midd som befinner seg på voksne bier og i forseglede yngelceller.

## 2. Hvordan naturlig middnedfall oppstår

Midd kan havne på bunnbrettet gjennom flere prosesser:

- Voksne hunnmidd faller av bier.
- Bier kan gjennom stelleatferd fjerne midd fra seg selv eller andre bier.
- Midd kan falle ut fra infiserte yngelceller når bier rydder ut døde eller skadede individer.
- Midd kan dø naturlig og falle ned fra biene.

Naturlig middnedfall kan derfor gi informasjon om både middens naturlige dødelighet og bienes evne til å fjerne midd.

Antallet som registreres, påvirkes av biologiske forhold i bifolket. Det er ikke nødvendigvis slik at et høyt nedfall alltid betyr en tilsvarende høy total middbestand.

## 3. Utstyr og oppsett

For å gjennomføre en måling brukes vanligvis:

- Et bunnbrett eller en innsats som kan trekkes ut.
- Et ventilert eller nettingbasert bunnsystem som gjør at midd kan falle ned.
- En lys, egnet telleflate.
- En klebrig eller oljet overflate som hindrer middene i å forsvinne eller krype tilbake.
- Beskyttelse mot maur og andre dyr som kan fjerne middene.
- Mulighet for å registrere dato og måleperiode.

Telleflaten bør være utformet slik at bier ikke kommer i direkte kontakt med klebemiddelet.

Det er viktig at oppsettet ikke blokkerer ventilasjon eller inngang til kuben.

## 4. Gjennomføring av målingen

En måling gjennomføres ved å plassere telleflaten under bifolket og la den ligge i kuben i en dokumentert tidsperiode.

Fremgangsmåte:

1. Kontroller at bunnbrettet er rent før målingen starter.
2. Plasser telleflaten på riktig sted under nettingbunnen.
3. Registrer dato og klokkeslett for oppstart.
4. La telleflaten ligge i kuben gjennom hele måleperioden.
5. Ta ut telleflaten og registrer dato og klokkeslett for avslutning.
6. Tell identifiserte Varroamidd.
7. Registrer totalt antall og beregn gjennomsnittlig nedfall per døgn.

Faglige veiledninger bruker forskjellige måleperioder. USDA beskriver en metode med tre døgn, mens britiske National Bee Unit anbefaler minst sju døgn ved naturlig middnedfall om sommeren, fordi den daglige dødeligheten kan variere.

Måleperioden må derfor alltid dokumenteres. Resultater fra ulike måleperioder skal ikke sammenlignes direkte uten å ta hensyn til tidsforskjellen.

## 5. Beregning av naturlig middnedfall

Gjennomsnittlig naturlig middnedfall per døgn beregnes slik:

Gjennomsnittlig nedfall per døgn = totalt antall registrerte midd / antall måledøgn.

Eksempel:

- Registrerte midd: 42
- Måleperiode: 7 døgn
- Gjennomsnittlig nedfall: 6 midd per døgn.

Dette betyr at det i gjennomsnitt ble registrert seks midd per døgn i den aktuelle måleperioden.

Det betyr ikke at bifolket har nøyaktig seks midd per døgn i dødelighet, eller at den totale middbestanden kan beregnes sikkert ut fra dette tallet alene.

## 6. Årstid og yngelstatus påvirker resultatet

Naturlig middnedfall varierer gjennom året.

En viktig årsak er at Varroamidden fordeler seg mellom voksne bier og forseglede yngelceller.

Når bifolket har mye yngel, vil en betydelig del av middbestanden befinne seg inne i forseglede yngelceller. Når yngelproduksjonen avtar eller opphører, endres fordelingen mellom midd i yngel og midd på voksne bier.

Dette påvirker hvordan naturlig nedfall skal forstås.

Andre faktorer som kan påvirke måleresultatet, er:

- Størrelsen på bifolket.
- Mengden og utviklingen av yngel.
- Bienes stelleatferd.
- Temperatur og værforhold.
- Naturlig middedødelighet.
- Tidligere eller pågående behandling.
- Andre forhold som påvirker bifolkets helse.

En måling fra vår, sommer og vinter kan derfor ikke uten videre vurderes etter samme referanseverdi.

## 7. Begrensninger ved metoden

Naturlig middnedfall er en indirekte målemetode.

Den viser midd som faktisk har falt ned og blitt fanget opp. Midd som fortsatt sitter på voksne bier eller befinner seg inne i forseglede yngelceller, blir ikke registrert direkte.

Verdens dyrehelseorganisasjon WOAH beskriver at naturlig middnedfall og undersøkelser av voksne bier og yngel har begrensninger som diagnostiske metoder. Påliteligheten påvirkes blant annet av angrepsnivået, yngelmengden og bifolkets tilstand.

Naturlig middnedfall bør derfor ikke alene brukes til å fastslå nøyaktig angrepsgrad eller total middbestand.

Andre metoder, som alkoholvask eller sukkerprøve av voksne bier, kan gi supplerende informasjon om middbelastningen på voksne bier.

Valg av målemetode må tilpasses formålet og forholdene i bifolket.

## 8. Tolkning av måleresultater

Et registrert middnedfall må alltid vurderes i sammenheng med måleforholdene.

Et enkelt måleresultat gir begrenset informasjon om utviklingen over tid.

Gjentatte målinger i samme kube kan gi et bedre bilde av om middnedfallet øker, avtar eller holder seg stabilt.

Ved sammenligning bør følgende forhold være kjent:

- Hvilken kube målingen gjelder.
- Hvilken bigård kuben tilhører.
- Dato og klokkeslett.
- Måleperiodens varighet.
- Antall registrerte midd.
- Gjennomsnittlig nedfall per døgn.
- Yngelstatus dersom denne er kjent.
- Om bifolket er behandlet.
- Hvilken metode og type bunnbrett som er brukt.

Resultater fra ulike kuber kan også være vanskelige å sammenligne dersom måleforholdene er forskjellige.

## 9. Betydning for LEK-VarroaScan™

LEK-VarroaScan™ analyserer bilder av bunnbrett for å identifisere og telle Varroamidd.

Systemets resultat må forstås som en bildebasert observasjon av den delen av middnedfallet som er synlig på bildet.

Det er viktig å skille mellom:

1. **Bildebasert telling:** Antall midd systemet identifiserer på bildet.
2. **Kontrollert telling:** Antall midd som er manuelt kontrollert av en bruker.
3. **Målt middnedfall:** Antall registrerte midd i en dokumentert måleperiode.
4. **Gjennomsnittlig daglig nedfall:** Antall registrerte midd dividert med antall måledøgn.
5. **Total middbestand:** Den samlede bestanden av midd i bifolket. Denne kan ikke fastslås sikkert fra ett bunnbrettbilde.

LEK-VarroaScan™ skal derfor ikke automatisk omgjøre et bildebasert antall til en beregnet total middbestand.

Systemet skal kunne vise antall registrerte midd, måleperioden og gjennomsnittlig nedfall per døgn når måledataene er tilgjengelige.

Hvis måleperioden ikke er kjent, skal systemet ikke presentere et døgnsnitt.

Dersom bildeanalysen er usikker, skal dette fremgå av resultatet.

## 10. Faglig konklusjon

Naturlig middnedfall er en nyttig metode for å overvåke utviklingen av Varroa i et bifolk.

Metoden er enkel å gjennomføre og kan gi verdifull informasjon når målingene gjentas og dokumenteres over tid.

Resultatene må likevel tolkes med forsiktighet. Naturlig middnedfall er ikke det samme som total middbestand eller direkte angrepsgrad.

For LEK-VarroaScan™ er dette et grunnleggende prinsipp: Systemet skal rapportere det som faktisk er observert og målt, og ikke fremstille indirekte målinger som sikrere kunnskap enn de gir grunnlag for.

---

## Kilder og dokumentasjon

**1. World Organisation for Animal Health (WOAH)**

*Terrestrial Manual, Chapter 3.2.7 – Varroosis of honey bees.*

Beskriver diagnostiske metoder, naturlig middnedfall, begrensninger og betydningen av yngelmengde og bifolkets tilstand.

https://www.woah.org/fileadmin/Home/eng/Health_standards/tahm/3.02.07_VARROOSIS.pdf

**2. National Bee Unit – Animal and Plant Health Agency, Storbritannia (2024)**

*Estimating Varroa mite populations.*

Beskriver måling av naturlig middnedfall, måleperiode, beregning av gjennomsnittlig daglig nedfall og begrensninger ved metoden.

https://www.nationalbeeunit.com/assets/PDFs/3_Resources_for_beekeepers/Fact_Sheets/Fact_13_Estimating_Varroa_mite_populations.pdf

**3. USDA – Agricultural Research Service**

*Varroa mite sampling with a sticky board.*

Praktisk veiledning om oppsett, innsamling og telling av midd på klebebrett.

https://www.ars.usda.gov/pacific-west-area/tucson-az/carl-hayden-bee-research-center/research/varroa/how-to-monitor-sample-and-treat-for-varroa/sticky-board/

**4. University of Florida – IFAS Extension**

*How to Quantify Varroa destructor in Honey Bee Colonies.*

Gjennomgår flere målemetoder og forklarer hvorfor naturlig middnedfall har begrenset nøyaktighet ved vurdering av angrepsgrad.

https://ask.ifas.ufl.edu/publication/IN1257

---

**Faglig status:** Utkast – krever faglig gjennomgang før godkjenning og publisering.

**Avgrensning:** Denne artikkelen fastsetter ingen universelle behandlingsgrenser. Terskelverdier må knyttes til dokumentert metode, sesong, geografisk område og faglige anbefalinger.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'naturlig-middnedfall-måling-og-tolkning-på-bunnbrett');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'identifikasjon-av-varroamidd-på-bunnbrett-kjennetegn-og-forvekslingsarter', t.id, 'Identifikasjon av Varroamidd på bunnbrett – kjennetegn og forvekslingsarter', 'Voksne hunnmidd av Varroa destructor kjennetegnes av en flat, bredt oval kropp og rødbrun til mørk brun farge. De har fire beinpar, altså åtte bein. Sikker identifikasjon krever at flere kjennetegn vurderes samlet. På bilder av bunnbrett kan smuss, voksrester, pollen, insektdeler og andre smådyr ligne midd. Dersom nødvendige kjennetegn ikke er synlige, skal funnet klassifiseres som usikkert fremfor å telles som en bekreftet Varroamidd.', '# Identifikasjon av Varroamidd på bunnbrett – kjennetegn og forvekslingsarter

## 1. Innledning

Riktig identifikasjon av Varroamidd er en forutsetning for pålitelig overvåking av Varroa destructor.

Ved manuell kontroll av bunnbrett kan en erfaren birøkter ofte kjenne igjen voksne hunnmidd på form, størrelse og farge. Ved automatisk bildeanalyse må systemet lære å skille disse kjennetegnene fra andre objekter som finnes på bunnbrettet.

Det er viktig å skille mellom:
- Et objekt som ligner en Varroamidd.
- Et objekt som sannsynligvis er en Varroamidd.
- En identifisert Varroamidd med tilstrekkelige synlige kjennetegn.

LEK-VarroaScan™ skal ikke rapportere usikre observasjoner som bekreftede funn.

## 2. Kjennetegn på voksen hunnmidd

Den voksne hunnmidden er det utviklingsstadiet man vanligvis finner ved telling av midd på bunnbrett.

Typiske kjennetegn:

**Kroppsform**
- Bredt oval kropp.
- Flattrykt kroppsform.
- Skallignende ryggside.
- Kroppen er bredere enn den er lang.

**Farge**
- Rødbrun til mørk brun.
- Fargen kan variere med alder, utviklingsstadium, lysforhold og bildebehandling.

**Størrelse**
- Omtrent 1,1 mm lang.
- Omtrent 1,5–1,7 mm bred.

Målene er omtrentlige og varierer mellom individer og beskrivelser i faglitteraturen.

**Bein**
- Fire beinpar, totalt åtte bein.
- Beina sitter på undersiden av kroppen.
- De kan være vanskelige å se på bilder tatt ovenfra.

**Overflate**
- Kroppen har små hår eller børster, såkalte setae.
- Den har en tydelig ryggplate som dekker store deler av oversiden.

Disse kjennetegnene bør vurderes samlet. Farge alene er ikke tilstrekkelig for sikker identifikasjon.

## 3. Forskjell mellom hunnmidd, hannmidd og umodne stadier

Det er viktig å kjenne til at Varroa har flere utviklingsstadier.

**Voksen hunnmidd**

- Rødbrun til mørk brun.
- Bredt oval og flattrykt kropp.
- Omtrent 1,1 mm lang og 1,5–1,7 mm bred.
- Fire beinpar.

Dette er det vanligste stadiet som registreres på bunnbrett.

**Voksen hannmidd**

- Lys gulaktig til hvit.
- Mindre enn den voksne hunnmidden.
- Mer rundlig eller pæreformet kropp.
- Fire beinpar.

Hannmidd finnes normalt inne i forseglede yngelceller og er ikke vanlig å finne på bunnbrettet som levende, selvstendige midd.

**Umodne stadier**

- Vanligvis lyse eller nesten gjennomsiktige.
- Kan ha en annen kroppsform enn voksne hunnmidd.
- Kan være vanskelige å identifisere uten forstørrelse.

LEK-VarroaScan™ må derfor ikke bruke utseendet til en voksen hunnmidd som eneste referanse dersom man ønsker å identifisere alle utviklingsstadier.

## 4. Forvekslingsart: Bielus (Braula coeca)

Bielus, *Braula coeca*, er et vingeløst insekt som lever i tilknytning til honningbier.

Den kan forveksles med Varroamidd fordi begge kan ha en liten, oval kropp.

Det finnes likevel viktige forskjeller:

**Varroamidd**
- Er en midd.
- Har åtte bein.
- Har en bred, flattrykt og oval kropp.
- Har en tydelig ryggplate.

**Bielus**
- Er et insekt.
- Har seks bein.
- Har en annen kroppsbygning enn Varroamidden.
- Har ikke samme brede, skallignende ryggplate.

Antall bein er et viktig kjennetegn når beina er synlige.

På et bilde med lav oppløsning kan det være umulig å se beina. I slike tilfeller skal systemet ikke avgjøre identiteten utelukkende ut fra farge og omriss.

## 5. Andre objekter som kan forveksles med Varroamidd

Et bunnbrett inneholder mange typer biologisk materiale og avfall.

Eksempler på objekter som kan ligne en midd i et bilde:

- Voksrester.
- Pollenklumper.
- Propolis.
- Små plantedeler.
- Biedeler og insektrester.
- Små insekter.
- Andre midd.
- Smuss og partikler fra kuben.

Disse objektene kan ha lignende farge, størrelse eller form som Varroamidd.

Det finnes også andre middarter som kan forekomme i tilknytning til bier og bikuber.

Det er derfor ikke faglig forsvarlig å klassifisere alle små, brune og ovale objekter som Varroa.

## 6. Betydningen av bilde og synlighet

Identifikasjon på bunnbrett er avhengig av bildekvaliteten.

Følgende forhold kan gjøre identifikasjonen vanskelig:

- Lav oppløsning.
- Uskarpt bilde.
- Dårlig lys.
- Refleksjoner.
- Skygger.
- Overlapping mellom objekter.
- Midd som ligger delvis skjult.
- Smuss eller voks som dekker deler av kroppen.
- For liten avstand mellom kamera og objekt.
- Ujevn eller forstyrrende bakgrunn.

En midd som ligger med ryggsiden opp, kan ha en annen synlig kontur enn en midd som ligger på siden eller med undersiden opp.

En del av beina kan også være skjult under kroppen.

Systemet må derfor kunne håndtere variasjoner i hvordan midden ligger på bunnbrettet.

## 7. Identifikasjon i LEK-VarroaScan™

LEK-VarroaScan™ skal bruke flere synlige kjennetegn ved identifikasjon.

Aktuelle kjennetegn er:

1. Kroppens bredde og lengde.
2. Oval og flattrykt form.
3. Rødbrun eller mørk brun farge.
4. Synlig ryggplate.
5. Synlige beinpar der bildekvaliteten tillater det.
6. Overflate og kroppsstruktur.
7. Størrelse i forhold til en kjent referanse i bildet.

Ingen enkeltfaktor skal alene være avgjørende for en sikker identifikasjon.

### Klassifisering av observasjoner

For å unngå falske tellinger bør systemet skille mellom tre utfall:

**A. Bekreftet Varroa**
Flere relevante kjennetegn er synlige og støtter identifikasjonen.

**B. Usikkert objekt**
Objektet har enkelte kjennetegn som ligner Varroa, men bildekvaliteten eller synligheten gir ikke tilstrekkelig grunnlag for en sikker identifikasjon.

**C. Ikke Varroa**
Objektet har kjennetegn som tydelig viser at det ikke er en Varroamidd.

Bare bekreftede funn skal inngå i den ordinære bekreftede tellingen.

Usikre objekter skal kunne vises separat for manuell kontroll.

### Viktig om AI-resultater

En modellberegnet sannsynlighet er ikke det samme som en faglig bekreftet identifikasjon.

Systemet skal kunne vise modellens konfidensverdi, men den må ikke presenteres som en garanti for korrekt identifikasjon.

Et bilde med dårlig kvalitet skal kunne gi resultatet «utilstrekkelig bildekvalitet» eller «krever manuell kontroll».

## 8. Manuell kontroll og korrigering

Automatisk identifikasjon skal kunne kontrolleres av en bruker.

Dersom en birøkter oppdager at systemet har:
- Talt et objekt som ikke er Varroa.
- Oversett en synlig Varroamidd.
- Talt samme midd flere ganger.
- Feilklassifisert et objekt.

Skal brukeren kunne korrigere resultatet.

Følgende informasjon bør bevares:

- Opprinnelig automatisk telling.
- Korrigert telling.
- Hvem som utførte korrigeringen.
- Tidspunkt for korrigeringen.
- Eventuell begrunnelse.
- Hvilke objekter som ble endret.

Den opprinnelige AI-tellingen skal aldri overskrives eller slettes.

Korrigerte observasjoner kan senere brukes i kvalitetssikring og trening av bildegjenkjenningsmodellen. De må likevel ha en egen kvalitetsstatus før de brukes som fasit i treningsdata.

## 9. Faglig avgrensning

Denne artikkelen beskriver morfologiske kjennetegn og prinsipper for identifikasjon.

Den fastsetter ikke:
- Behandlingsgrenser.
- Middbestand i bifolket.
- Sikker angrepsgrad.
- Automatisk behandling av bifolk.
- En universell konfidensgrense for AI-modellen.

Disse forholdene krever egne faglige vurderinger og dokumentasjon.

## 10. Faglig konklusjon

Voksne hunnmidd av Varroa destructor har en karakteristisk bred, oval og flattrykt kropp med rødbrun til mørk brun farge.

Sikker identifikasjon krever at flere kjennetegn vurderes samlet. Bielus og andre små objekter kan forveksles med Varroamidd, særlig når bildekvaliteten er dårlig eller viktige detaljer ikke er synlige.

For LEK-VarroaScan™ er det derfor avgjørende at systemet skiller mellom bekreftede funn og usikre observasjoner.

Det er bedre å rapportere et usikkert objekt enn å presentere en feilaktig telling som et sikkert resultat.

---

## Kilder og dokumentasjon

**1. World Organisation for Animal Health (WOAH)**

*Terrestrial Manual – Chapter 3.2.7: Varroosis of honey bees.*

Dokumenterer morfologiske kjennetegn på hunnmidd, hannmidd og forskjeller mellom Varroa og bielus.

https://www.woah.org/fileadmin/Home/eng/Health_standards/tahm/3.02.07_VARROOSIS.pdf

**2. University of Florida – IFAS Extension**

*Varroa destructor – EENY-473 / IN855.*

Beskriver størrelse, farge, kroppsform, bein og forveksling med bielus.

https://ask.ifas.ufl.edu/publication/IN855

**3. Journal of Insect Science (2021)**

*Integrated Pest Management Control of Varroa destructor, the Most Damaging Pest of Apis mellifera Colonies.*

Fagfellevurdert oversiktsartikkel som beskriver morfologi, identifikasjon og biologiske kjennetegn.

https://academic.oup.com/jinsectscience/article/21/5/6/6372257

**4. Agriculture Victoria**

*About Varroa mite of honey bees.*

Offentlig faglig beskrivelse av hunnmiddens størrelse, form og farge, samt forskjeller mellom hunn og hann.

https://agriculture.vic.gov.au/biosecurity/pest-insects-and-mites/priority-pest-insects-and-mites/varroa-mite-of-honey-bees/about-varroa-mite-of-honey-bees

---

**Faglig status:** Utkast – krever faglig gjennomgang før godkjenning og publisering.

**Avgrensning:** Morfologisk identifikasjon fra bilder kan være usikker. Ved utilstrekkelig synlige kjennetegn skal objektet ikke presenteres som en bekreftet Varroamidd.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'identifikasjon-av-varroamidd-på-bunnbrett-kjennetegn-og-forvekslingsarter');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'bildekvalitet-og-standardisering-av-bilder-av-bunnbrett', t.id, 'Bildekvalitet og standardisering av bilder av bunnbrett', 'Pålitelig bildebasert identifikasjon og telling av Varroamidd forutsetter at bildene har tilstrekkelig oppløsning, skarphet, lys og synlighet av objektene. Kameravinkel, refleksjoner, skygger, smuss, overlapping og manglende målestokk kan påvirke identifikasjonen og størrelsesvurderingen. Standardiserte opptaksforhold og dokumentasjon av bildegrunnlaget gjør resultatene mer sammenlignbare og gir bedre forutsetninger for kvalitetssikring og trening av bildegjenkjenningsmodeller.', '# Bildekvalitet og standardisering av bilder av bunnbrett

## 1. Innledning

Bildekvalitet er en avgjørende faktor for automatisk identifikasjon og telling av Varroamidd på bunnbrett.

LEK-VarroaScan™ bruker bilder som grunnlag for å identifisere objekter og skille Varroamidd fra andre partikler og biologisk materiale.

Et bilde kan inneholde faktiske Varroamidd, men også voks, pollen, propolis, smuss, insektdeler og andre smådyr. Dersom bildet har dårlig kvalitet, kan selv en riktig trent modell få problemer med å identifisere objektene.

For å oppnå mest mulig pålitelige resultater må bildene tas og behandles etter mest mulig ensartede prinsipper.

Det er viktig å skille mellom to forhold:

1. Bildekvalitet – hvor godt bildet viser objektene.
2. Målekvalitet – hvor godt bildet representerer den faktiske prøven fra bifolket.

Et teknisk godt bilde er ikke nødvendigvis en representativ prøve av hele bifolkets middbestand.

## 2. Oppløsning og detaljnivå

Varroamidden er liten. Voksne hunnmidd er omtrent 1,1 mm lange og 1,5–1,7 mm brede.

For at en bildegjenkjenningsmodell skal kunne identifisere slike objekter, må tilstrekkelig mange bildepunkter beskrive kroppen og de synlige kjennetegnene.

Lav oppløsning kan føre til at:
- Kroppens form blir utydelig.
- Bein og kroppskanter forsvinner.
- Små objekter smelter sammen med bakgrunnen.
- Flere objekter blir oppfattet som ett.
- AI-modellen får problemer med å skille Varroa fra andre partikler.

En forskningsstudie publisert i Sensors i 2024 brukte bilder på 8064 × 6048 piksler, tilsvarende omtrent 48 megapiksler. Bildene ble tatt med forskjellige smarttelefonkameraer under varierende lysforhold.

Studien viser at høyoppløselige bilder kan brukes i utvikling av automatisk Varroa-analyse, men den fastsetter ikke at 48 megapiksler er et nødvendig krav for alle systemer.

Den faktiske oppløsningen som kreves for LEK-VarroaScan™, må bestemmes gjennom testing med egne bilder.

## 3. Avstand mellom kamera og bunnbrett

Avstanden mellom kameraet og bunnbrettet påvirker hvor mange piksler som beskriver hver enkelt midd.

Hvis kameraet holdes for langt unna:
- Blir middene små i bildet.
- Forsvinner viktige detaljer.
- Kan identifikasjonen bli mer usikker.

Hvis kameraet holdes svært nær:
- Kan deler av bunnbrettet falle utenfor bildet.
- Kan fokusområdet bli for lite.
- Kan bildet få større perspektivforskjeller.

Det er ønskelig å fotografere hele telleflaten med tilstrekkelig detaljnivå.

Ved behov kan det tas flere overlappende nærbilder av områder med mange objekter. Slike bilder må kobles til samme prøve og ikke telles som separate prøver.

## 4. Kameravinkel og perspektiv

Bildet bør tas mest mulig vinkelrett på bunnbrettet.

En skrå kameravinkel kan føre til:
- Perspektivforvrengning.
- Ulik størrelse på objekter avhengig av plassering.
- Ujevn skarphet.
- Vanskeligere sammenligning mellom ulike deler av bunnbrettet.

Et bilde tatt rett ovenfra gir et bedre grunnlag for å sammenligne objektenes størrelse og form.

For LEK-VarroaScan™ anbefales derfor en mest mulig stabil og vinkelrett kameravinkel.

## 5. Lysforhold

God belysning er nødvendig for at objektene skal være synlige.

Dårlig lys kan gi:
- Mørke områder.
- Tap av detaljer.
- Bildestøy.
- Feilaktig fargegjengivelse.

Sterkt direkte lys kan på sin side skape refleksjoner i klebeoverflaten.

Refleksjoner kan skjule deler av en midd og gjøre det vanskelig å skille den fra andre objekter.

Anbefalte prinsipper:

- Bruk jevnt og diffust lys.
- Unngå direkte sollys på blanke flater.
- Unngå sterke skygger.
- Sørg for at hele telleflaten er belyst.
- Unngå automatisk blitz dersom den gir kraftige refleksjoner.

Lysforholdene bør være mest mulig like mellom bilder som skal sammenlignes.

## 6. Fokus og skarphet

Bildet må være skarpt nok til at kroppens form og detaljer kan vurderes.

Bevegelse under fotografering kan føre til uskarphet.

Autofokus kan også låse seg på feil område, for eksempel på riper, støv eller selve bunnbrettet i stedet for objektene.

Følgende bør kontrolleres:

- Middene er i fokus.
- Bildet er ikke bevegelsesuskarpt.
- Små objekter har tydelige kanter.
- Ingen vesentlige områder er ute av fokus.
- Bildet er ikke overbehandlet med digital skarphet.

Et bilde med tydelig uskarphet skal kunne avvises før analyse.

## 7. Bakgrunn og kontrast

Bakgrunnens utforming har stor betydning for automatisk identifikasjon.

Voksne hunnmidd er vanligvis rødbrune til mørkebrune. En lys bakgrunn kan gjøre dem lettere å oppdage visuelt.

Likevel kan bakgrunnen inneholde mange andre objekter med lignende farge.

Følgende forhold bør vurderes:

- Bakgrunnens farge.
- Kontrast mellom midd og underlag.
- Mengden smuss og biologisk materiale.
- Refleksjoner fra klebemiddelet.
- Mønster og struktur i underlaget.

Et rutenett på telleflaten kan gjøre manuell telling og dokumentasjon enklere.

Et rutenett skal imidlertid ikke forveksles med en fysisk målestokk med mindre rutestørrelsen er kjent og kontrollert.

## 8. Målestokk og fysisk referanse

For å kunne vurdere størrelsen på objekter i et bilde må systemet kjenne sammenhengen mellom piksler og fysisk avstand.

Uten en kjent referanse kan et objekt som fyller 20 piksler i ett bilde, ikke uten videre sammenlignes med et objekt som fyller 20 piksler i et annet bilde.

En fysisk referanse kan for eksempel være:
- En kalibrert målestokk.
- En kjent rutestørrelse.
- En annen kontrollert referanse med dokumenterte mål.

Referansen må være plassert i samme plan som objektene som skal måles.

En målestokk som ligger høyere eller lavere enn telleflaten, kan gi målefeil på grunn av perspektiv.

For LEK-VarroaScan™ bør det vurderes en standardisert referanse som kan brukes ved fotografering.

Dette vil kunne gi bedre grunnlag for å:
- Beregne objektenes fysiske størrelse.
- Skille Varroamidd fra andre objekter.
- Sammenligne bilder fra forskjellige kameraer.
- Dokumentere variasjoner i bildematerialet.

Dersom bildet ikke har en kjent fysisk referanse, skal systemet ikke presentere pikselbaserte størrelsesmålinger som sikre millimetermål.

## 9. Overlapping og tettliggende objekter

På enkelte bunnbrett kan mange midd og andre partikler ligge tett sammen.

Når objekter overlapper, kan det være vanskelig å avgjøre:
- Hvor mange separate objekter som finnes.
- Om en midd er helt eller delvis skjult.
- Om to objekter har blitt tolket som ett.
- Om én midd har blitt telt flere ganger i overlappende bilder.

LEK-VarroaScan™ må kunne håndtere slike situasjoner.

Dersom systemet ikke klarer å skille objektene sikkert, skal resultatet markeres som usikkert og eventuelt sendes til manuell kontroll.

## 10. Standardisert fotograferingsprotokoll

For å gjøre bilder mer sammenlignbare anbefales følgende fremgangsmåte:

1. Fjern telleflaten forsiktig fra kuben.
2. Sørg for at prøvens identifikasjon er registrert.
3. Plasser telleflaten på et stabilt og plant underlag.
4. Sørg for jevnt lys.
5. Plasser kameraet mest mulig vinkelrett over telleflaten.
6. Kontroller fokus før bildet tas.
7. Ta et oversiktsbilde av hele telleflaten.
8. Ta eventuelle nærbilder av områder med mange eller usikre objekter.
9. Kontroller at bildene ikke er uskarpe eller overeksponerte.
10. Bevar originalbildet.

Dersom det brukes flere bilder av samme telleflate, må disse registreres som bilder fra samme prøve.

Dette er viktig for å unngå dobbelttelling.

## 11. Metadata som bør følge bildet

For å kunne tolke og sammenligne bildene bør følgende informasjon lagres:

**Identifikasjon**
- Bigård.
- Kube.
- Prøve-ID.
- Birøkter eller innsender.

**Tidspunkt**
- Dato for fotografering.
- Tidspunkt for fotografering.
- Start og slutt på måleperioden dersom kjent.

**Utstyr**
- Kameratype.
- Kameramodell dersom tilgjengelig.
- Bildeoppløsning.
- Eventuell målestokk.
- Eventuell lyssetting.

**Prøveforhold**
- Type bunnbrett.
- Type telleflate.
- Om klebemiddel er brukt.
- Om bildet er tatt før eller etter behandling.
- Eventuelle forhold som påvirker bildekvaliteten.

Manglende informasjon skal registreres som ukjent, ikke fylles inn med antakelser.

## 12. Originalbilder og bildebehandling

Originalbildet skal bevares uendret.

Dersom bildet behandles før analyse, skal behandlingen dokumenteres.

Eksempler på behandling:
- Beskjæring.
- Endring av størrelse.
- Kontrastjustering.
- Fargejustering.
- Støyreduksjon.
- Skarphetsjustering.

Det bør være mulig å spore fra analysen tilbake til originalbildet.

Bildebehandling må ikke fjerne eller endre biologiske detaljer slik at identifikasjonen påvirkes.

Originalbildet skal brukes ved etterkontroll og kvalitetssikring.

## 13. Kvalitetskontroll før AI-analyse

LEK-VarroaScan™ bør gjennomføre en kvalitetskontroll før selve tellingen starter.

Aktuelle kontrollpunkter:

- Er bildet lesbart?
- Er telleflaten tilstrekkelig synlig?
- Er fokus tilfredsstillende?
- Er lysforholdene gode nok?
- Er det store refleksjoner?
- Er deler av telleflaten skjult?
- Er oppløsningen tilstrekkelig?
- Er det mange overlappende objekter?

Bildet bør kunne få én av følgende kvalitetsstatuser:

**Godkjent for analyse**

Bildet har tilstrekkelig kvalitet til at analysen kan gjennomføres.

**Godkjent med begrensninger**

Bildet kan analyseres, men enkelte områder eller objekter har usikker kvalitet.

**Krever nytt bilde**

Bildet har så dårlig kvalitet at resultatet ikke kan forventes å være pålitelig.

**Krever manuell kontroll**

Bildet inneholder objekter eller områder som modellen ikke kan identifisere sikkert.

Kvalitetsstatus må holdes adskilt fra selve Varroa-tellingen.

## 14. Betydning for trening av AI-modellen

Et godt treningsdatasett må inneholde variasjon i reelle fotograferingsforhold.

Hvis modellen bare trenes på perfekte bilder, kan den få problemer med bilder fra virkelige bigårder.

Treningsmaterialet bør derfor inneholde:
- Ulike kameratyper.
- Ulike lysforhold.
- Ulike bakgrunner.
- Ulike typer bunnbrett.
- Midd i forskjellige retninger.
- Midd med delvis skjulte kjennetegn.
- Tette ansamlinger av objekter.
- Smuss og andre forvekslingsobjekter.
- Bilder med varierende kvalitet.

Det må også finnes faglig kontrollerte merkinger av objektene.

En modell må ikke lære at alle brune prikker er Varroamidd.

Usikre objekter bør kunne merkes separat fra bekreftede Varroamidd.

## 15. Faglig konklusjon

Standardisering av fotografering er en viktig forutsetning for pålitelig automatisk analyse av Varroamidd.

Oppløsning, fokus, lys, kameravinkel, bakgrunn og målestokk påvirker hvor godt middene kan identifiseres.

For LEK-VarroaScan™ bør det derfor etableres en standardisert fotograferingsprotokoll og en egen kvalitetskontroll før AI-analysen.

Systemet skal bevare originalbildene, dokumentere bildebehandling og registrere hvilke forhold som ligger til grunn for analysen.

Dersom bildekvaliteten ikke er tilstrekkelig, skal systemet kunne avstå fra å gi en sikker telling.

---

## Kilder og dokumentasjon

**1. Sensors (2024)**

*Analysis of Varroa Mite Colony Infestation Level Using New Open Software Based on Deep Learning Techniques.*

Vitenskapelig studie som beskriver bruk av høyoppløselige bilder av klebebrett, varierende lysforhold, ulike smarttelefonkameraer og utfordringer med bakgrunnsstøy og smuss.

https://www.mdpi.com/1424-8220/24/12/3828

**2. VarroaDataset – TU Wien (2020)**

*VarroaDataset.*

Et åpent datasett med bilder og manuelle annotasjoner av honningbier og Varroa destructor. Dokumenterer betydningen av merkede bilder og separate trenings-, test- og valideringssett.

https://zenodo.org/records/4085044

**3. University of Florida – IFAS Extension**

*How to Quantify Varroa destructor in Honey Bee Colonies.*

Beskriver bruk av klebebrett, skjerm, telleflate og praktiske forhold som påvirker innsamling og telling.

https://ask.ifas.ufl.edu/publication/IN1257

**4. Ontario Ministry of Agriculture, Food and Agribusiness**

*Varroa mites.*

Beskriver oppsett og bruk av klebebrett, samt betydningen av måleperiode og registrering.

https://www.ontario.ca/page/varroa-mites

---

**Faglig status:** Utkast – krever faglig gjennomgang før godkjenning og publisering.

**Viktig avgrensning:** De konkrete tekniske kravene til oppløsning, avstand, målestokk og lyssetting for LEK-VarroaScan™ må fastsettes gjennom testing med egne bilder. Kildene dokumenterer prinsippene, men gir ikke én universell kamerastandard.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'bildekvalitet-og-standardisering-av-bilder-av-bunnbrett');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'systematisk-telling-av-varroamidd-manuell-kontroll-og-kvalitetssikring', t.id, 'Systematisk telling av Varroamidd – manuell kontroll og kvalitetssikring', 'Pålitelig telling av Varroamidd på bunnbrett krever en systematisk gjennomgang av hele telleflaten, konsekvent identifikasjon av objekter og rutiner som forebygger dobbeltelling og oversette funn. Manuell kontroll kan brukes til å kvalitetssikre automatiske tellinger, men usikre objekter må holdes adskilt fra bekreftede funn. Opprinnelig AI-resultat, manuelle korrigeringer og kontrollhistorikk skal dokumenteres separat.', '# Systematisk telling av Varroamidd – manuell kontroll og kvalitetssikring

## 1. Innledning

En korrekt telling av Varroamidd er avhengig av at objektene identifiseres riktig, at hele telleflaten undersøkes systematisk, og at samme midd ikke telles flere ganger.

Ved manuell telling av midd på bunnbrett må birøkteren kunne skille Varroamidd fra andre partikler og smådyr. Ved automatisk bildeanalyse må tilsvarende prinsipper bygges inn i bildegjenkjenningssystemet.

For LEK-VarroaScan™ er manuell kontroll viktig av tre grunner:

1. Kontrollere om AI-modellen har identifisert riktige objekter.
2. Oppdage midd som modellen har oversett.
3. Bygge et kvalitetssikret datagrunnlag for videre utvikling og trening av modellen.

En telling skal kunne spores tilbake til originalbildet og de observasjonene som ligger til grunn for resultatet.

## 2. Forberedelse før telling

Før tellingen starter, bør følgende kontrolleres:

- At telleflaten tilhører riktig kube.
- At prøvens identifikasjon er kjent.
- At måleperioden er dokumentert dersom den er kjent.
- At bildet viser hele eller en tydelig avgrenset del av telleflaten.
- At bildekvaliteten er tilstrekkelig.
- At det ikke finnes flere bilder av samme område som allerede er telt.

Dersom en telleflate er fotografert i flere overlappende bilder, må bildene behandles som deler av samme prøve. De skal ikke automatisk summeres uten kontroll for overlapp.

Originalbildet skal bevares.

## 3. Systematisk manuell telling

En manuell telling bør gjennomføres på en måte som gjør at hele telleflaten undersøkes uten at områder blir glemt eller telt flere ganger.

En praktisk metode er å dele telleflaten inn i et rutenett.

Fremgangsmåte:

1. Kontroller hele bildet før tellingen starter.
2. Del telleflaten inn i tydelige rader og kolonner.
3. Start i et bestemt hjørne.
4. Gå systematisk gjennom én rute om gangen.
5. Registrer hvert bekreftede Varroa-objekt.
6. Merk eller registrer usikre objekter separat.
7. Fortsett til hele telleflaten er gjennomgått.
8. Kontroller at alle rutene er behandlet.

En fast retning, for eksempel fra øverst til venstre mot høyre og deretter videre nedover, reduserer risikoen for at områder blir oversett.

Rutenettet er et hjelpemiddel for tellingen. Det er ikke i seg selv en garanti for korrekt identifikasjon.

## 4. Identifikasjon under telling

Hvert objekt må vurderes etter dokumenterte morfologiske kjennetegn for Varroa destructor.

For voksne hunnmidd vurderes blant annet:

- Bredt oval kroppsform.
- Flattrykt kropp.
- Rødbrun til mørk brun farge.
- Størrelse i forhold til andre objekter.
- Synlig ryggplate.
- Bein og andre kjennetegn når de er synlige.

Farge alene er ikke tilstrekkelig for å bekrefte en Varroamidd.

Objekter som ikke kan identifiseres sikkert, skal ikke automatisk inngå i den bekreftede tellingen.

De skal registreres separat for eventuell manuell kontroll.

## 5. Forebygging av dobbeltelling

Dobbeltelling kan oppstå når samme objekt registreres mer enn én gang.

Dette kan skje ved:

- Overlappende bilder.
- Flere utsnitt av samme område.
- Objekter som ligger på grensen mellom to ruter.
- Gjentatt analyse av samme bilde.
- AI-modeller som oppretter flere deteksjoner rundt samme midd.

For å redusere risikoen bør følgende prinsipper brukes:

**Ved manuell telling:**

- Tell hvert objekt én gang.
- Bruk en fast gjennomgangsretning.
- Registrer objekter i én bestemt rute.
- Ha en fast regel for objekter som ligger på rutegrenser.

**Ved automatisk telling:**

- Hvert fysisk objekt skal ha én unik deteksjon innenfor samme analyse.
- Overlappende deteksjoner må kontrolleres.
- Flere bilder av samme prøve må kunne kobles sammen.
- Systemet må unngå å summere samme objekt fra overlappende bildeområder.

Dersom det er usikkert om to deteksjoner representerer samme objekt, skal dette kunne sendes til manuell kontroll.

## 6. Telling ved store mengder midd

Når det er svært mange midd på telleflaten, kan en fullstendig manuell telling bli tidkrevende.

WOAH beskriver at delprøvetelling kan benyttes ved høyt middnedfall. En metode er å dele telleflaten inn i ruter og telle et utvalg av disse.

Dersom en delprøve brukes, må metoden dokumenteres.

Eksempel:

- Hele telleflaten deles inn i 100 like store ruter.
- 25 ruter velges etter en dokumentert utvalgsmetode.
- Det registreres 40 bekreftede midd i de valgte rutene.
- Dersom rutene er et representativt utvalg, kan et estimat beregnes ved å multiplisere med 4.

Estimert antall: 40 × 4 = 160 midd.

Dette er et statistisk estimat, ikke en fullstendig telling.

Forutsetningen er at utvalget er representativt. Dersom middene er ujevnt fordelt, kan estimatet bli misvisende.

LEK-VarroaScan™ skal derfor skille mellom:
- Fullstendig telling.
- Delprøvetelling.
- Beregnet estimat.

Et estimat skal aldri presenteres som en eksakt telling.

## 7. Uavhengig kontrolltelling

For å kontrollere kvaliteten på en telling kan en annen person gjennomgå samme bilde uavhengig.

Dette er særlig nyttig ved:

- Utvikling av nye AI-modeller.
- Kontroll av treningsdata.
- Bilder med mange objekter.
- Bilder med lav kontrast.
- Bilder med mange usikre identifikasjoner.

Den andre kontrolløren bør gjennomføre tellingen uten først å se den første tellingen.

Deretter sammenlignes resultatene.

Ved uenighet bør de aktuelle objektene gjennomgås særskilt.

Det skal ikke automatisk velges det høyeste eller laveste antallet som korrekt resultat.

Uenighet kan skyldes:
- Ulik identifikasjon av objekter.
- Oversette midd.
- Dobbeltelling.
- Ulike vurderinger av usikre objekter.
- Utilstrekkelig bildekvalitet.

Ved behov kan en tredje fagkyndig person vurdere uenigheten.

## 8. Kvalitetsstatus for manuell kontroll

LEK-VarroaScan™ bør støtte følgende kontrollstatuser:

**Ikke kontrollert**

AI-resultatet er ikke gjennomgått manuelt.

**Under kontroll**

En bruker har startet gjennomgangen, men den er ikke ferdig.

**Manuelt kontrollert**

Hele det aktuelle bildegrunnlaget er gjennomgått av en bruker.

**Uavhengig dobbeltkontrollert**

Tellingen er gjennomgått av to uavhengige kontrollører.

**Uavklart**

Det finnes uenighet eller usikre objekter som ikke er avklart.

Disse statusene beskriver kontrollprosessen. De er ikke i seg selv en garanti for at tellingen er korrekt.

## 9. Korrigering av AI-telling

Når en bruker oppdager feil i AI-resultatet, skal resultatet kunne korrigeres.

Eksempler:

- AI har telt et voksfragment som Varroa.
- AI har oversett en tydelig Varroamidd.
- Samme midd er telt to ganger.
- En usikker observasjon er feilaktig registrert som bekreftet.

Følgende informasjon skal bevares:

1. Opprinnelig AI-telling.
2. Opprinnelige objektdeteksjoner.
3. Korrigert telling.
4. Hvilke objekter som er lagt til, fjernet eller endret.
5. Hvem som utførte korrigeringen.
6. Tidspunkt for korrigeringen.
7. Eventuell begrunnelse.
8. Kontrollstatus.

Den opprinnelige AI-tellingen skal aldri overskrives.

Korrigeringen skal lagres som en ny hendelse eller versjon slik at hele historikken kan spores.

## 10. Kvalitetssikring av treningsdata

Manuelt kontrollerte bilder kan brukes som grunnlag for videre trening av AI-modellen.

Det er imidlertid viktig å skille mellom ulike kvalitetsnivåer:

**AI-genererte merkinger**

Objekter som modellen selv har identifisert. Disse er ikke automatisk fasit.

**Manuelt merkede objekter**

Objekter som en bruker har identifisert og merket.

**Faglig kontrollerte merkinger**

Merkinger som er gjennomgått og godkjent etter en definert kontrollrutine.

**Uavklarte objekter**

Objekter der identiteten ikke kan bestemmes sikkert.

Uavklarte objekter skal ikke brukes som bekreftede Varroa-eksempler i treningsdata.

Et treningsdatasett bør også inneholde negative eksempler, det vil si objekter som ligner Varroamidd, men som ikke er Varroa.

Dette er viktig for å redusere falske positive identifikasjoner.

## 11. Måling av kvalitet

For å vurdere hvor godt LEK-VarroaScan™ fungerer, bør resultatene sammenlignes med en faglig kontrollert manuell telling.

Aktuelle måltall:

**Sant positive (True Positives)**

Varroamidd som både AI og kontrolltelling identifiserer korrekt.

**Falskt positive (False Positives)**

Objekter AI teller som Varroa, men som ikke er Varroamidd.

**Falskt negative (False Negatives)**

Varroamidd som finnes på bildet, men som AI ikke oppdager.

**Presisjon (Precision)**

Andelen av AI-ens positive identifikasjoner som faktisk er Varroamidd.

Presisjon = sant positive / (sant positive + falskt positive).

**Gjenfinningsgrad (Recall)**

Andelen av alle faktiske Varroamidd som AI klarer å oppdage.

Recall = sant positive / (sant positive + falskt negative).

Begge måltallene er viktige.

En modell som teller svært få objekter, kan ha høy presisjon, men samtidig overse mange midd. En modell som teller svært mange objekter, kan ha høy gjenfinningsgrad, men også mange falske positive.

Det er derfor ikke tilstrekkelig å vurdere modellen ut fra ett enkelt kvalitetsmål.

## 12. Faglig konklusjon

Systematisk telling og manuell kontroll er avgjørende for å sikre kvaliteten på Varroa-observasjoner.

Hele telleflaten må gjennomgås etter en fast metode. Usikre objekter må holdes adskilt fra bekreftede funn, og dobbeltelling må forebygges.

For LEK-VarroaScan™ skal manuelle korrigeringer aldri overskrive det opprinnelige AI-resultatet.

Alle endringer skal kunne spores, og kvalitetssikrede observasjoner skal kunne brukes til å forbedre fremtidige modeller.

Dette gir et mer pålitelig grunnlag for både telling, rapportering og videre utvikling av bildeanalysen.

---

## Kilder og dokumentasjon

**1. World Organisation for Animal Health (WOAH)**

*Terrestrial Manual – Chapter 3.2.7: Varroosis of honey bees.*

Beskriver bruk av klebebrett, telling av midd, bruk av rutenett og muligheten for delprøvetelling når middnedfallet er høyt.

https://www.woah.org/fileadmin/Home/eng/Health_standards/tahm/3.02.07_VARROOSIS.pdf

**2. Government of Alberta**

*The Beekeeper''s Role: Caring for and Protecting Alberta''s Honey Bees.*

Beskriver bruk av rutenett, systematisk telling og begrensninger ved klebebrettmetoden.

https://www.alberta.ca/system/files/agi-alberta-beekeeper-handbook-afac.pdf

**3. Ontario Ministry of Agriculture, Food and Agribusiness**

*Varroa mites.*

Beskriver gjennomføring av telling på klebebrett, bruk av forstørrelse og beregning av gjennomsnittlig daglig middnedfall.

https://www.ontario.ca/page/varroa-mites

**4. Ultralytics**

*Data Collection and Annotation Guide.*

Beskriver kvalitetssikring av annoterte treningsdata, kontroll av merkinger og uavhengig gjennomgang.

https://docs.ultralytics.com/guides/data-collection-and-annotation

**5. Virginia Tech Extension (2025)**

*Varroa Mite Sampling Methods.*

Gjennomgår ulike målemetoder og forskjellen mellom kvalitative og kvantitative metoder.

https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/ENTO/ENTO-332/ENTO-332.html

---

**Faglig status:** Utkast – krever faglig gjennomgang før godkjenning og publisering.

**Avgrensning:** Denne artikkelen beskriver prinsipper for telling og kvalitetssikring. Den fastsetter ikke en universell akseptgrense for AI-modellens feilrate. Slike krav må etableres gjennom testing mot faglig kontrollerte bilder.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'systematisk-telling-av-varroamidd-manuell-kontroll-og-kvalitetssikring');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'varroa-observasjoner-over-tid-utvikling-trender-og-sammenligning-mellom-kuber', t.id, 'Varroa-observasjoner over tid – utvikling, trender og sammenligning mellom kuber', 'Gjentatte og dokumenterte Varroa-observasjoner kan brukes til å følge utviklingen i et bifolk over tid. For at målinger skal kunne sammenlignes, må metode, måleperiode, årstid og relevante forhold i bifolket dokumenteres. Naturlig middnedfall er en indirekte måling og kan ikke alene fastslå den totale middbestanden. Sammenligning mellom kuber krever derfor at forskjeller i måleforhold og biologiske forhold tas med i vurderingen.', '# Varroa-observasjoner over tid – utvikling, trender og sammenligning mellom kuber

## 1. Innledning

En enkelt Varroa-måling gir et øyeblikksbilde av en bestemt observasjon. Gjentatte målinger gjør det mulig å følge utviklingen i et bifolk over tid.

For birøkteren er det viktig å vite om middforekomsten øker, avtar eller holder seg stabil. Dette kan gi et bedre grunnlag for overvåking, vurdering av tiltak og oppfølging av bifolkets helse.

Varroa-observasjoner kan imidlertid ikke tolkes isolert. Resultatet påvirkes blant annet av årstid, yngelmengde, målemetode, måleperiode, bifolkets størrelse og tidligere behandling.

Denne artikkelen beskriver hvordan observasjoner kan registreres, sammenlignes og brukes til å følge utviklingen i den enkelte kuben.

## 2. Hvorfor historiske observasjoner er viktige

Varroamiddens bestand kan utvikle seg gjennom sesongen.

Når bifolket produserer yngel, får midden mulighet til å formere seg i forseglede yngelceller. Bestandens utvikling påvirkes derfor av yngelproduksjonen og størrelsen på bifolket.

En enkelt måling kan ikke vise hele utviklingsforløpet.

Ved å samle flere observasjoner kan birøkteren blant annet undersøke:

- Om middnedfallet øker eller avtar.
- Om utviklingen endres etter en behandling.
- Om det oppstår nye perioder med økt middforekomst.
- Om enkelte kuber har vedvarende høyere registrerte verdier enn andre.
- Om observasjonene varierer mellom år.

Gjentatte målinger gir et bedre grunnlag for å forstå utviklingen enn enkeltstående målinger.

## 3. Observasjoner må være sammenlignbare

For å kunne sammenligne målinger må det være kjent hvordan de er gjennomført.

En observasjon av naturlig middnedfall bør som minimum inneholde:

- Kubeidentifikasjon.
- Bigård.
- Observasjonsdato.
- Startdato for måleperioden.
- Sluttdato for måleperioden.
- Totalt antall registrerte midd.
- Målemetode.
- Gjennomsnittlig nedfall per døgn dersom måleperioden er kjent.

Det bør også registreres relevante tilleggsopplysninger:

- Yngelstatus.
- Bifolkets styrke.
- Type bunnbrett.
- Om telleflaten er beskyttet mot maur og andre dyr.
- Eventuell behandling.
- Andre forhold som kan påvirke målingen.

Dersom viktige opplysninger mangler, skal de registreres som ukjente.

Systemet skal ikke fylle inn manglende opplysninger med antakelser.

## 4. Sammenligning av målinger fra samme kube

Den mest nyttige sammenligningen er ofte mellom observasjoner fra samme kube.

Når målingene er gjennomført med samme metode og under sammenlignbare forhold, kan de gi informasjon om utviklingen.

Eksempel:

| Observasjon | Midd | Måleperiode | Nedfall per døgn |
|---|---:|---:|---:|
| 1 | 21 | 7 døgn | 3 |
| 2 | 42 | 7 døgn | 6 |
| 3 | 28 | 7 døgn | 4 |

I dette eksempelet økte det registrerte daglige middnedfallet fra første til andre observasjon, før det avtok ved tredje observasjon.

Dette viser en utvikling i registrert middnedfall.

Det beviser ikke alene at den totale middbestanden først doblet seg og deretter ble redusert. For å vurdere dette må andre forhold også undersøkes.

## 5. Sammenligning mellom ulike kuber

Varroa-belastningen kan variere betydelig mellom kuber i samme bigård.

Forskjellene kan skyldes blant annet:

- Ulik yngelmengde.
- Ulik størrelse på bifolkene.
- Forskjeller i dronningens egglegging.
- Ulik stelleatferd.
- Forskjeller i middens reproduksjon.
- Røving og drift mellom kuber.
- Ulik behandling og behandlingshistorikk.

Det er derfor viktig å skille mellom registrert middnedfall og faktisk middbelastning.

Når flere kuber sammenlignes, bør målingene være gjennomført med samme metode, tilsvarende måleperiode og så langt som mulig under sammenlignbare forhold.

Resultatene bør presenteres som observasjoner, ikke som en sikker rangering av hvilke bifolk som har størst total middbestand.

## 6. Årstidens betydning

Årstiden påvirker hvordan Varroa-målinger skal tolkes.

Når det finnes mye forseglet yngel, kan en stor andel av middbestanden befinne seg inne i yngelcellene.

Når yngelproduksjonen avtar, endres fordelingen mellom midd i yngel og midd på voksne bier.

Dette betyr at samme registrerte naturlige middnedfall kan ha ulik biologisk betydning på forskjellige tidspunkter av året.

National Bee Unit beskriver også at naturlig middnedfall har varierende nøyaktighet gjennom sesongen.

WOAH understreker at naturlig middnedfall må tolkes i lys av biologiske forhold og begrensningene ved metoden.

Derfor bør historiske målinger sammenlignes med særlig oppmerksomhet på tidspunktet de ble gjennomført.

## 7. Før og etter behandling

Observasjoner før og etter behandling kan gi viktig informasjon om utviklingen i et bifolk.

Det er likevel viktig å skille mellom:

**Naturlig middnedfall**

Midd som faller ned uten at en behandling er satt inn.

**Middnedfall etter behandling**

Midd som faller ned som følge av behandling og naturlig dødelighet i måleperioden.

**Kontroll av behandlingseffekt**

En etterfølgende måling som brukes til å undersøke om behandlingen har hatt ønsket effekt.

Et høyt middnedfall etter behandling kan være et tegn på at mange midd er drept eller fjernet fra bifolket. Det betyr ikke automatisk at behandlingen har vært mislykket.

Tilsvarende betyr et lavt nedfall etter behandling ikke nødvendigvis at alle midd er borte.

Behandlingsresultater må vurderes med hensyn til behandlingsmetode, tidspunkt, varighet og en egnet kontrollmetode.

Observasjoner før og etter behandling skal derfor merkes tydelig slik at de ikke blandes sammen i historikken.

## 8. Trendanalyse og visualisering

Når en kube har flere dokumenterte observasjoner, kan utviklingen presenteres grafisk.

Aktuelle visninger er:

**A. Middnedfall over tid**

Viser registrert antall midd per døgn på ulike observasjonstidspunkter.

**B. Samlet registrert middnedfall**

Viser totalt antall midd i hver dokumenterte måleperiode.

**C. Sammenligning mellom kuber**

Viser registrerte verdier for flere kuber med tydelig angivelse av metode og måleperiode.

**D. Behandlingshistorikk**

Viser observasjoner før og etter behandling sammen med dato og behandlingsinformasjon.

**E. Årsoversikt**

Viser observasjoner gjennom en hel sesong eller et helt år.

Grafene skal alltid vise hvilken type måling som presenteres.

Det skal ikke blandes sammen:
- Totalt antall midd.
- Midd per døgn.
- Midd per 100 bier.
- Estimert total middbestand.

Dette er forskjellige måleverdier.

## 9. Manglende målinger og usikkerhet

Det er ikke alltid mulig å gjennomføre målinger med jevne mellomrom.

En kube kan mangle observasjoner i enkelte perioder, eller måleforholdene kan være forskjellige fra gang til gang.

Systemet skal derfor:

- Vise når observasjoner mangler.
- Bevare faktiske måledatoer.
- Ikke konstruere manglende verdier.
- Ikke fylle hull i historikken med beregnede tall uten tydelig merking.
- Vise når observasjoner ikke er direkte sammenlignbare.
- Skille mellom registrerte verdier og beregnede trender.

Dersom en trendlinje beregnes, skal det fremgå at den er en statistisk fremstilling av registrerte observasjoner.

En trendlinje er ikke en direkte måling av middbestanden.

## 10. Betydning for LEK-VarroaScan™

LEK-VarroaScan™ skal kunne knytte hver analyse til en bestemt kube og en bestemt observasjon.

Hver observasjon bør ha en unik identifikasjon og inneholde:

- Bigård.
- Kube.
- Observasjonsdato.
- Originalbilde.
- AI-generert telling.
- Eventuell manuell korrigering.
- Kontrollstatus.
- Målemetode.
- Måleperiodens start og slutt.
- Beregnet daglig nedfall dersom grunnlaget er kjent.
- Relevant behandlingshistorikk.
- Eventuelle faglige merknader.

Systemet skal kunne hente frem historiske observasjoner for én kube og vise dem kronologisk.

Det skal også kunne sammenstille observasjoner for flere kuber i samme bigård.

### Viktig skille mellom observasjon og tolkning

LEK-VarroaScan™ skal skille mellom:

1. Hva kameraet faktisk har registrert.
2. Hva AI-modellen har identifisert.
3. Hva en bruker har kontrollert eller korrigert.
4. Hvilken måleverdi som er beregnet.
5. Hvilken faglig tolkning som eventuelt er gjort.

Dette gjør det mulig å gå tilbake til originalbildet og forstå hvordan et resultat ble til.

En beregnet trend skal aldri presenteres som en direkte måling av den totale middbestanden.

## 11. Faglig konklusjon

Gjentatte Varroa-observasjoner gir et verdifullt grunnlag for å følge utviklingen i den enkelte kuben og undersøke forskjeller mellom bifolk.

For at observasjonene skal være nyttige over tid, må målemetode, dato, måleperiode og relevante biologiske forhold dokumenteres.

Naturlig middnedfall er en indirekte måling. Resultatene må derfor tolkes forsiktig og ikke brukes alene som et sikkert mål på total middbestand.

For LEK-VarroaScan™ er det avgjørende at hver observasjon lagres med sin egen historikk, sitt opprinnelige bilde og sin egen kontrollstatus.

Dette gir birøkteren et bedre grunnlag for å forstå utviklingen i bifolket og gir LEK-Biens Vokter™ et dokumentert grunnlag for historikk, sammenligning og rapportering.

---

## Kilder og dokumentasjon

**1. National Bee Unit – Animal and Plant Health Agency (2024)**

*Estimating Varroa mite populations.*

Beskriver overvåking gjennom sesongen, naturlig middnedfall og hvordan årstid påvirker tolkningen av målingene.

https://www.nationalbeeunit.com/assets/PDFs/3_Resources_for_beekeepers/Fact_Sheets/Fact_13_Estimating_Varroa_mite_populations.pdf

**2. World Organisation for Animal Health (WOAH)**

*Terrestrial Manual – Chapter 3.2.7: Varroosis of honey bees.*

Beskriver diagnostiske metoder, naturlig middnedfall, biologiske forhold og begrensninger ved sammenligning av observasjoner.

https://www.woah.org/fileadmin/Home/eng/Health_standards/tahm/3.02.07_VARROOSIS.pdf

**3. University of Florida – IFAS Extension**

*How to Quantify Varroa destructor in Honey Bee Colonies.*

Beskriver overvåking, målemetoder og behovet for gjentatte målinger gjennom sesongen.

https://ask.ifas.ufl.edu/publication/IN1257

**4. Honey Bee Health Coalition**

*Tools for Varroa Management: A Guide to Effective Varroa Sampling and Control.*

Beskriver systematisk overvåking, dokumentasjon og vurdering av Varroa gjennom sesongen.

https://honeybeehealthcoalition.org/resources/varroa-management/

**5. Journal of Insect Science (2019)**

*Diagnosis of Varroa Mite (Varroa destructor) and Sustainable Control in Honey Bee (Apis mellifera) Colonies – A Review.*

Gjennomgår diagnostiske metoder og betydningen av historiske målinger for å følge utviklingen av middforekomsten.

https://doi.org/10.3390/d11120243

---

**Faglig status:** Utkast – krever faglig gjennomgang før godkjenning og publisering.

**Avgrensning:** Historiske trender i naturlig middnedfall kan brukes til overvåking, men skal ikke alene tolkes som sikker utvikling i total middbestand eller som automatisk behandlingsanbefaling.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'varroa-observasjoner-over-tid-utvikling-trender-og-sammenligning-mellom-kuber');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'hvordan-behandling-påvirker-målinger-og-hvordan-behandlingseffekt-dokumenteres', t.id, 'Hvordan behandling påvirker målinger og hvordan behandlingseffekt dokumenteres', 'Behandling mot Varroamidd kan påvirke antallet midd som faller ned på bunnbrettet. Derfor må målinger før, under og etter behandling registreres som separate observasjoner med tydelig tidsperiode og behandlingshistorikk. Et høyt middfall etter behandling betyr ikke automatisk at behandlingen har mislyktes, og et lavt middfall alene dokumenterer ikke at behandlingen har vært effektiv.', '## Brødtekst

### 1. Hvorfor behandlingshistorikk er viktig

Varroamålinger må alltid tolkes i lys av hva som har skjedd i bifolket. En måling før behandling beskriver situasjonen før tiltaket. En måling under eller etter behandling kan vise en helt annen situasjon.

Behandling kan føre til at midd dør og faller ned på bunnbrettet. Dette kan gi en betydelig økning i registrert middfall. Et slikt utslag må ikke automatisk tolkes som at middmengden i bifolket har økt.

Det er derfor nødvendig å skille mellom:

- Naturlig middnedfall før behandling.
- Middnedfall mens behandling pågår.
- Middnedfall etter avsluttet behandling.
- Kontrollmåling etter behandling.

Disse målingene beskriver forskjellige forhold og skal ikke blandes sammen.

### 2. Måling før behandling

En måling før behandling gir et utgangspunkt for å vurdere middsituasjonen.

For at resultatet skal kunne brukes senere, bør følgende registreres:

- Hvilken bigård og kube målingen gjelder.
- Dato for oppstart og avslutning av måleperioden.
- Samlet antall registrerte midd.
- Antall dager målingen har pågått.
- Beregnet gjennomsnittlig middnedfall per døgn.
- Hvilken målemetode som er brukt.
- Eventuelle forhold som kan påvirke resultatet, for eksempel yngelmengde og bifolkets styrke.

Målingen bør registreres før behandlingen starter, slik at man har et dokumentert sammenligningsgrunnlag.

### 3. Middnedfall under behandling

Når en behandling påvirker midden, kan døde midd falle ned på bunnbrettet.

Dette betyr at middnedfallet under behandlingen ikke kan tolkes på samme måte som naturlig middnedfall.

Et høyt antall registrerte midd under denne perioden kan være et tegn på at behandlingen har ført til midd-dødelighet. Men selve antallet forteller ikke alene hvor stor andel av den samlede middbestanden som er fjernet.

Målinger under behandling skal derfor merkes tydelig med behandlingsstatus.

Det bør registreres:

- Behandlingens startdato.
- Behandlingens sluttdato.
- Hvilket preparat eller hvilken metode som er brukt.
- Aktivt virkestoff, dersom dette er relevant.
- Om behandlingen er gjennomført etter gjeldende bruksanvisning.
- Eventuelle avvik fra anbefalt bruk.
- Relevante temperatur- og værforhold.
- Eventuelle observasjoner av bivirkninger eller påvirkning på bifolket.

### 4. Kontrollmåling etter behandling

En kontrollmåling etter behandling er viktig for å undersøke hvordan middsituasjonen utvikler seg videre.

Et lavt middnedfall etter behandling er ikke alene bevis på at behandlingen har vært vellykket. Det kan blant annet skyldes at det er få midd som faller naturlig, at midd fortsatt befinner seg i forseglede yngelceller, eller at måleperioden ikke fanger opp situasjonen godt nok.

På samme måte betyr ikke et høyt middnedfall etter behandling automatisk at behandlingen har mislyktes.

Resultatet må vurderes sammen med:
- Målingen før behandling.
- Behandlingsmetode og gjennomføring.
- Tidspunktet for kontrollmålingen.
- Yngelsituasjonen.
- Bifolkets styrke og tilstand.
- Eventuell ny smitte eller reinfestasjon.
- Resultater fra andre relevante målemetoder.

Ved behov må kontrollen suppleres med en egnet diagnostisk metode.

### 5. Behandlingseffekt må vurderes med flere opplysninger

For å vurdere behandlingseffekt må man se på utviklingen, ikke bare ett enkelt tall.

Det europeiske legemiddelbyrået EMA beskriver i sine retningslinjer for dokumentasjon av behandlingseffekt at målinger før, under og etter behandling er viktige. Retningslinjene legger også vekt på å registrere forhold ved bifolket og miljøet som kan påvirke resultatet.

Det betyr at LEK bør kunne vise hele forløpet:

1. Registrert middsituasjon før behandling.
2. Behandlingen som ble gjennomført.
3. Registrerte observasjoner under behandlingen.
4. Kontrollmåling etter behandlingen.
5. Samlet vurdering av utviklingen.

En enkelt måling skal ikke automatisk gi en konklusjon om behandlingens effekt.

### 6. Behandling og yngelsituasjon

Yngelsituasjonen har betydning for hvordan ulike behandlinger virker.

Varroamidd som befinner seg i forseglede yngelceller, kan være mindre tilgjengelige for enkelte behandlingsmetoder.

Den norske terapianbefalingen fra Direktoratet for medisinske produkter beskriver blant annet at oksalsyre ikke dreper midd inne i forseglede yngelceller. Dette viser hvorfor tidspunktet for behandling og yngelsituasjonen må dokumenteres.

LEK bør derfor kunne registrere om bifolket hadde:
- Ingen synlig yngel.
- Begrenset yngelmengde.
- Normal yngelproduksjon.
- Stor yngelmengde.
- Ukjent yngelsituasjon.

Registreringen skal beskrive observasjonen, ikke automatisk avgjøre om behandlingen var riktig eller feil.

### 7. Behandling må følge norske regler og faglige anbefalinger

Behandling mot Varroa skal gjennomføres i samsvar med gjeldende norske regler og relevante preparatopplysninger.

Bier regnes som matproduserende dyr. Det er derfor viktig å bruke legemidler i samsvar med regelverket og gjeldende krav til forskrivning og bruk.

LEK skal ikke gi egne doseringsråd eller foreslå behandlingsopplegg basert på generelle middtall.

Informasjon om preparater, bruksområder, dosering og behandlingsvilkår må hentes fra oppdaterte og autoritative kilder.

### 8. Hvordan LEK-VarroaScan skal bruke behandlingsinformasjonen

LEK-VarroaScan skal kunne vise middobservasjoner i sammenheng med behandlingshistorikken.

Systemet må skille mellom:
- Naturlig middnedfall.
- Middnedfall under behandling.
- Middnedfall etter behandling.
- Kontrollmålinger.
- Manuelle observasjoner.
- AI-baserte tellinger fra bilder.

Når en bruker åpner historikken for en kube, bør det være mulig å se behandlinger og målinger i samme tidslinje.

Det skal være tydelig om en registrering er gjort før, under eller etter behandling.

AI-tellingen skal aldri overskrive en tidligere registrert telling. Dersom brukeren korrigerer en telling, skal både opprinnelig AI-resultat og korrigert resultat bevares, sammen med tidspunkt og hvem som utførte korrigeringen.

### 9. Anbefalte opplysninger i behandlingsregisteret

For å sikre god dokumentasjon bør LEK kunne lagre følgende:

| Opplysning | Beskrivelse |
|---|---|
| Bigård | Hvilken bigård behandlingen gjelder |
| Kube | Hvilken kube som er behandlet |
| Behandlingsmetode | Kjemisk eller bioteknisk metode |
| Preparat | Navn på brukt preparat, hvis relevant |
| Virkestoff | Aktivt virkestoff, hvis relevant |
| Startdato | Når behandlingen startet |
| Sluttdato | Når behandlingen ble avsluttet |
| Gjennomføring | Registrering av hvordan behandlingen ble utført |
| Avvik | Eventuelle avvik fra bruksanvisning eller anbefaling |
| Yngelsituasjon | Registrert yngelstatus |
| Målinger før | Dokumentert middsituasjon før behandling |
| Målinger under | Observasjoner mens behandling pågår |
| Målinger etter | Observasjoner etter avsluttet behandling |
| Kontroll | Eventuell supplerende kontroll eller diagnostikk |
| Kommentar | Andre relevante observasjoner |

Opplysninger som ikke er kjent, skal kunne stå som ukjent. Systemet skal ikke fylle inn manglende verdier automatisk.

### 10. Viktig begrensning ved tolkning

Det finnes ikke ett universelt middtall som alene kan dokumentere om en behandling har virket.

Ulike målemetoder, årstider, yngelsituasjoner og behandlingsmetoder påvirker resultatene.

Terskelverdier og anbefalinger fra andre land kan ikke uten videre overføres til norske forhold.

LEK skal derfor presentere dokumenterte målinger og utvikling over tid, og tydelig skille mellom registrerte fakta og faglige vurderinger.

### 11. Konklusjon

God dokumentasjon av Varroa-behandling krever at målinger før, under og etter behandling registreres hver for seg.

Behandlingseffekt må vurderes ut fra flere opplysninger, ikke ett enkelt middtall.

LEK-VarroaScan skal bidra til bedre dokumentasjon ved å knytte sammen middobservasjoner, bilder, behandlinger og kontrollmålinger i én sammenhengende historikk per kube.

Målet er å gi birøkteren et bedre faglig grunnlag for å forstå utviklingen i bifolket og vurdere behovet for videre oppfølging.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'hvordan-behandling-påvirker-målinger-og-hvordan-behandlingseffekt-dokumenteres');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'varroamidd-og-virus-sammenhengen-mellom-midd-virus-og-bifolkets-helse', t.id, 'Varroamidd og virus: Sammenhengen mellom midd, virus og bifolkets helse', 'Varroamidd kan bidra til spredning og oppformering av virus hos honningbier. Midden kan overføre virus når den spiser på biene, og et bifolk med høy middbelastning kan derfor få økt risiko for virussykdom og svekket helse. Middmengde alene forteller likevel ikke hvilke virus som finnes i bifolket eller hvor alvorlig en eventuell virusinfeksjon er.', '## Brødtekst

### 1. Hvorfor sammenhengen mellom Varroa og virus er viktig

Varroamidd er ikke bare en parasitt som skader biene direkte. Midden kan også fungere som smittebærer for flere virus som rammer honningbier.

Når midden spiser på en bie eller utviklende yngel, kan virus overføres mellom individer. Dette gjør at Varroa kan bidra til at virusinfeksjoner etablerer seg og utvikler seg i bifolket.

Virus kan være til stede uten at biene viser synlige sykdomstegn. Derfor kan et bifolk ha virusinfeksjon selv om birøkteren ikke ser deformerte vinger eller andre tydelige symptomer.

### 2. Deformert vingevirus – DWV

Deformert vingevirus (Deformed Wing Virus, DWV) er et av de viktigste virusene i sammenhengen mellom Varroa og honningbier.

Viruset kan forekomme uten synlige symptomer, men ved alvorlig infeksjon kan det føre til:
- Deformerte eller uutviklede vinger.
- Forkortet levetid hos bier.
- Svekket funksjon og overlevelsesevne.
- Redusert evne til å bidra til bifolkets normale aktiviteter.

Bier med tydelig deformerte vinger er et mulig tegn på alvorlig DWV-infeksjon. Slike symptomer skal likevel ikke brukes alene til å fastslå hvilken virusvariant som er til stede.

DWV finnes i ulike varianter, blant annet DWV-A og DWV-B. Forskning viser at Varroamidd har en viktig rolle i spredningen av disse virusene.

### 3. Hvordan Varroamidd bidrar til virusspredning

Varroamidd kan fungere som en biologisk smittebærer.

Når en midd flytter seg mellom bier og tar næring fra dem, kan den overføre virus. Dette kan skje både mellom voksne bier og mellom midd og utviklende yngel.

For enkelte virus er det også dokumentert at viruset kan formere seg i selve midden. Dette betyr at Varroa i noen tilfeller ikke bare transporterer virus, men også kan bidra til å opprettholde eller forsterke virusmengden.

Det er viktig å skille mellom virusene. Ikke alle honningbievirus oppfører seg likt, og det er ikke dokumentert at alle virus som finnes i bier, formerer seg i Varroamidd.

### 4. Andre virus som forbindes med Varroa

Forskning har knyttet Varroamidd til flere virus hos honningbier.

Eksempler er:

| Virus | Forkortelse | Betydning |
|---|---|---|
| Deformert vingevirus | DWV | Kan gi deformerte vinger og redusert overlevelse. |
| Akutt bieparalysevirus | ABPV | Kan gi lammelse og rask svekkelse av bier. |
| Israelsk akutt bieparalysevirus | IAPV | Virus som er undersøkt i forbindelse med Varroa og bifolks helse. |
| Kashmir bievirus | KBV | Virus som kan gi sykdom hos honningbier. |
| Sekkebroddykevirus | SBV | Angriper yngel og kan gi sykdom i yngelstadiet. |

Varroamidd er en viktig smittevei for flere av disse virusene, men det betyr ikke at alle virusene hovedsakelig spres gjennom Varroa.

### 5. Hvordan virus påvirker bifolkets helse

Et bifolk kan være utsatt for flere belastninger samtidig.

Varroamidd skader biene direkte gjennom næringsopptak og parasittering. Samtidig kan virusinfeksjoner påvirke bienes utvikling, levetid og funksjon.

Når flere belastninger virker sammen, kan bifolkets evne til å opprettholde en normal bestand bli redusert.

Mulige tegn på svekket bifolk kan være:
- Bier med deformerte vinger.
- Krypende eller unormalt bevegelige bier.
- Økt forekomst av døde bier.
- Ujevn eller svekket yngelutvikling.
- Redusert bifolksstyrke.

Disse tegnene er ikke spesifikke for én bestemt virusinfeksjon. Andre sykdommer, parasitter, forgiftning og miljøforhold kan gi lignende symptomer.

### 6. Hvorfor middtelling ikke er det samme som virustesting

En viktig forskjell i LEK-systemet er at middtelling og virusdiagnostikk må behandles som to forskjellige typer kunnskap.

En høy middbelastning kan øke risikoen for virusproblemer, men middtallet forteller ikke:
- Hvilke virus bifolket har.
- Hvilken virusvariant som finnes.
- Hvor stor virusmengden er.
- Hvor stor andel av biene som er infisert.
- Om biene har en aktiv eller symptomgivende infeksjon.

For å påvise og undersøke bestemte virus kan laboratoriemetoder som RT-PCR benyttes. Slike analyser kan identifisere virusmateriale og i relevante analyser også bidra til å måle virusmengde.

Synlige symptomer kan gi grunn til nærmere undersøkelse, men laboratorieanalyse er nødvendig dersom man skal fastslå hvilke virus som er til stede.

### 7. Hva dette betyr for birøkteren

Birøkteren bør følge med på både middsituasjonen og bifolkets generelle helse.

Det er særlig viktig å:
- Registrere middobservasjoner systematisk.
- Følge utviklingen i hver enkelt kube.
- Se etter unormale bier og yngel.
- Dokumentere tidspunkt og omfang av synlige symptomer.
- Registrere behandling og kontrollmålinger.
- Vurdere laboratorieundersøkelse ved mistanke om virusproblemer.

Et bifolk med synlige deformerte vinger bør undersøkes nærmere. Samtidig må man være oppmerksom på at fravær av synlige symptomer ikke utelukker virusinfeksjon.

### 8. Betydning for LEK-VarroaScan

LEK-VarroaScan skal analysere bilder av bunnbrett for å identifisere og telle Varroamidd.

Systemet må derfor ha en tydelig faglig grense:

**LEK-VarroaScan kan registrere middobservasjoner, men kan ikke fastslå virusinfeksjon ut fra et middtall eller et vanlig bilde av bunnbrettet.**

Kunnskapsbasen kan likevel bruke sammenhengen mellom Varroa og virus til å forklare hvorfor systematisk overvåking er viktig.

På sikt kan LEK registrere separate observasjoner knyttet til:
- Synlige symptomer hos voksne bier.
- Observasjoner av deformerte vinger.
- Unormal yngelutvikling.
- Laboratoriebekreftede virusfunn.
- Middmålinger og behandlingshistorikk.

Virusobservasjoner må ha egen kilde, dokumentasjonsstatus og eventuell laboratoriereferanse. En mistanke skal aldri automatisk registreres som en bekreftet virusdiagnose.

### 9. Konklusjon

Varroamidd kan bidra til spredning og oppformering av alvorlige virus hos honningbier. DWV er særlig viktig fordi viruset kan føre til deformerte vinger, redusert overlevelse og svekket bifolk.

God Varroa-kontroll er derfor også et viktig tiltak for å redusere risikoen for Varroa-relaterte virusproblemer.

Middtelling, observasjon av bier og laboratoriediagnostikk gir forskjellige typer informasjon. Disse må holdes adskilt, men ses i sammenheng når bifolkets helse vurderes.

For LEK betyr dette at systemet skal dokumentere det som faktisk er observert, og aldri konkludere med virusinfeksjon uten tilstrekkelig dokumentasjon.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'varroamidd-og-virus-sammenhengen-mellom-midd-virus-og-bifolkets-helse');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'spredning-av-varroamidd-røving-drifting-og-flytting-av-bifolk', t.id, 'Spredning av Varroamidd: Røving, drifting og flytting av bifolk', 'Varroamidd kan spre seg mellom bifolk gjennom kontakt mellom bier, røving, drifting og flytting av infiserte bier eller bifolk. Spredning kan skje både innenfor samme bigård og mellom bigårder. Derfor må middutvikling vurderes i lys av både kubens egen situasjon og mulig smittepress utenfra.', '## Brødtekst

### 1. Hvordan Varroamidd sprer seg

Varroamidd kan ikke fly selv. Midden er avhengig av honningbier for å bevege seg mellom bifolk.

Spredning skjer hovedsakelig ved at midd som sitter på en bie, blir transportert til en annen kube. Dette kan skje naturlig gjennom bienes bevegelser, men også gjennom birøkterens håndtering og flytting av bier og utstyr.

Det er nyttig å skille mellom:
- Røving.
- Drifting.
- Flytting av bier, yngel og tavler.
- Sverming.
- Flytting av hele bifolk mellom bigårder.

### 2. Røving

Røving skjer når bier fra én kube trenger inn i en annen kube for å hente honning eller andre ressurser.

Svake eller sterkt svekkede bifolk kan være særlig utsatt. Dersom en røvende bie kommer i kontakt med Varroamidd i en infisert kube, kan midden bli med tilbake til røverkubens bigård.

Forskning har vist at røving kan være en viktig spredningsvei for Varroamidd mellom bifolk.

Birøkteren bør være oppmerksom på:
- Unormalt mye bieaktivitet ved flyåpningen.
- Bier som forsøker å komme inn fra andre retninger enn vanlig.
- Svake bifolk som ikke klarer å forsvare flyåpningen.
- Søl av honning eller sukkerfôr som kan tiltrekke bier.
- Døde eller kollapsende bifolk som kan bli utsatt for røving.

Røving kan føre til at midd flyttes fra et svekket bifolk til sterkere bifolk i nærheten.

### 3. Drifting

Drifting betyr at bier flyr inn i feil kube i stedet for å returnere til sin egen.

Dette kan skje når bier forveksler kuber, særlig i bigårder med mange kuber som står tett.

Arbeidsbier og droner kan dermed flytte Varroamidd mellom bifolk.

Risikoen for drifting kan påvirkes av:
- Avstanden mellom kubene.
- Lik plassering og utseende på kubene.
- Retningen på flyåpningene.
- Terreng og lysforhold.
- Vind og vær.
- Bigårdens utforming.

Ulike farger, mønstre og tydelige kjennetegn på kubene kan bidra til at biene lettere finner tilbake til riktig kube.

### 4. Sverming

Når et bifolk svermer, forlater dronningen og en del av arbeiderbiene den opprinnelige kuben for å etablere et nytt samfunn.

Bier som forlater kuben, kan ha Varroamidd på seg. Svermen kan derfor ta med seg midd til det nye bostedet.

Dette er en naturlig spredningsvei for Varroa mellom bifolk.

En ny sverm kan etablere seg i en tom kube, et hulrom eller et annet egnet sted. Dersom svermen har med seg midd, kan parasitten etablere seg i det nye bifolket.

Sverming må derfor tas med i vurderingen når man følger Varroa-utviklingen i en bigård.

### 5. Flytting av bier, yngel og tavler

Birøkteren kan utilsiktet flytte Varroamidd mellom kuber gjennom vanlig drift.

Eksempler er:
- Flytting av yngeltavler mellom kuber.
- Flytting av bier ved sammenslåing av bifolk.
- Overføring av tavler med påsittende bier.
- Flytting av dronninger med følgebier.
- Bruk av utstyr som inneholder levende bier.

En tavle med yngel og påsittende bier kan inneholde Varroamidd. Dersom tavlen flyttes til et annet bifolk, kan midden følge med.

Flytting av bier og yngel bør derfor dokumenteres, særlig når man arbeider med flere bigårder.

### 6. Flytting av hele bifolk mellom bigårder

Flytting av bifolk kan spre Varroa over større geografiske avstander.

Dette kan skje ved:
- Flytting til lyngtrekk eller andre trekksteder.
- Kjøp og salg av bifolk.
- Flytting av avleggere.
- Transport av svermer.
- Flytting av kuber mellom egne bigårder.

En kube som flyttes til en ny bigård, kan ta med seg midd og etablere smitte der det tidligere var lite eller ingen Varroa.

I Norge er dette særlig viktig fordi det finnes områder med særskilte restriksjoner knyttet til Varroa. Flytting av bier og bifolk må derfor følge gjeldende norske regler og sonebestemmelser.

Birøkteren må kontrollere gjeldende regelverk før flytting. LEK skal ikke anta at en flytting er tillatt bare fordi den skjer mellom egne bigårder.

### 7. Spredning mellom bigårder og geografiske områder

Spredning mellom bigårder kan skje både gjennom bienes egne bevegelser og gjennom menneskelig aktivitet.

Mulige spredningsveier er:
- Flytting av infiserte bifolk.
- Svermer som etablerer seg nye steder.
- Røving mellom nærliggende bigårder.
- Drifting mellom kuber i områder med høy bifolktetthet.
- Flytting av bier og yngel mellom birøktere.

Hvor raskt Varroa sprer seg, påvirkes blant annet av avstanden mellom bigårder, tettheten av bifolk og hvor mye bier og utstyr flyttes.

Varroamidd har ikke et frittlevende stadium i naturen. Midden er avhengig av honningbier for å overleve og spre seg over tid.

### 8. Forebyggende tiltak

Det er ikke mulig å hindre all spredning av Varroa, men gode rutiner kan redusere risikoen.

Aktuelle forebyggende tiltak er:

- Følg med på styrken og helsetilstanden til alle bifolk.
- Undersøk svake bifolk og følg opp tegn på røving.
- Unngå unødvendig flytting av bier og yngel mellom kuber.
- Registrer flytting av tavler og bifolk.
- Bruk tydelige farger og kjennetegn på kubene for å redusere drifting.
- Følg opp svermer og nye bifolk.
- Kontroller middsituasjonen ved kjøp og flytting av bifolk.
- Følg gjeldende norske flytteregler og sonebestemmelser.

Forebygging erstatter ikke systematisk middmåling og nødvendig oppfølging.

### 9. Hva dette betyr for LEK

LEK bør kunne dokumentere forhold som kan forklare at middmengden endrer seg i en kube.

For hver kube bør systemet kunne registrere:
- Hvilken bigård kuben tilhører.
- Historikk over flytting mellom bigårder.
- Flytting av yngel og tavler.
- Sammenslåing eller deling av bifolk.
- Sverming og etablering av nye bifolk.
- Observasjoner av røving eller drifting.
- Middmålinger før og etter flytting.

Når en kube får økt middnedfall, skal systemet kunne vise tidligere observasjoner og registrerte hendelser.

Det er viktig at LEK skiller mellom en dokumentert hendelse og en mulig forklaring. Økt middnedfall etter flytting kan være forenlig med ny smitte, men dokumenterer ikke alene hvor midden kom fra.

### 10. Betydning for LEK-VarroaScan

LEK-VarroaScan analyserer bilder og registrerer middobservasjoner på bunnbrett.

Systemet kan ikke fastslå smittekilden ut fra et bilde alene.

Når middmengden øker, kan LEK vise:
- Tidligere middmålinger.
- Registrerte flyttinger.
- Behandlingshistorikk.
- Endringer i bifolkets situasjon.
- Registrerte hendelser i bigården.

Dette kan hjelpe birøkteren med å undersøke mulige årsaker til utviklingen.

### 11. Konklusjon

Varroamidd sprer seg hovedsakelig ved å følge honningbier mellom bifolk. Røving, drifting, sverming og flytting av bier eller yngel er viktige spredningsveier.

Birøkterens egne rutiner kan både begrense og bidra til spredning.

Systematisk dokumentasjon av flytting, observasjoner og middmålinger gjør det lettere å forstå utviklingen i den enkelte kube og i hele bigården.

LEK skal bidra med oversikt og dokumentasjon, men skal ikke fastslå smittekilde uten tilstrekkelig grunnlag.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'spredning-av-varroamidd-røving-drifting-og-flytting-av-bifolk');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'integrert-varroa-kontroll-ipm-overvåking-forebygging-og-tiltak', t.id, 'Integrert Varroa-kontroll (IPM): Overvåking, forebygging og tiltak', 'Integrert bekjempelse av Varroamidd (Integrated Pest Management, IPM) innebærer å kombinere systematisk overvåking, forebyggende driftstiltak og godkjente bekjempelsesmetoder. Tiltak må vurderes ut fra middsituasjon, årstid, yngelforhold og gjeldende regelverk. Ingen enkelt måling eller metode gir alene et fullstendig bilde av middbelastningen.', '## Brødtekst

### 1. Hva betyr integrert Varroa-kontroll?

Integrert bekjempelse av Varroamidd (Integrated Pest Management, IPM) er en helhetlig strategi der flere metoder brukes sammen for å holde middbelastningen under kontroll.

Målet er ikke bare å behandle når middmengden blir høy. Målet er å følge utviklingen gjennom sesongen, oppdage økning tidlig og bruke riktige tiltak på riktig tidspunkt.

En IPM-strategi bygger på fem hovedprinsipper:

1. Systematisk overvåking av middsituasjonen.
2. Kunnskap om bienes og middenes livssyklus.
3. Forebyggende driftsrutiner.
4. Kombinasjon av aktuelle bekjempelsesmetoder.
5. Kontroll av resultatet etter gjennomførte tiltak.

Det finnes ingen enkelt metode som passer for alle bifolk og alle årstider.

### 2. Overvåking er grunnlaget

Birøkteren må vite noe om middsituasjonen før det er mulig å vurdere hvilke tiltak som er nødvendige.

Overvåking bør gjennomføres regelmessig og dokumenteres slik at utviklingen kan følges over tid.

Aktuelle metoder er:

- Registrering av naturlig middnedfall på bunnbrett.
- Undersøkelse av voksne bier med en egnet prøvemetode.
- Undersøkelse av yngel.
- Observasjon av synlige midd og symptomer.
- Oppfølging etter gjennomført behandling.

Ulike metoder måler forskjellige forhold. Naturlig middnedfall er ikke det samme som en direkte måling av samlet middbestand.

Ved å kombinere flere observasjoner får birøkteren et bedre grunnlag for å vurdere situasjonen.

### 3. Forebyggende driftsmetoder

Forebyggende tiltak kan bidra til å bremse oppformeringen av Varroamidd og redusere risikoen for spredning.

Eksempler på slike tiltak er:

- Fjerning av forseglet droneyngel.
- Kontroll med flytting av bier og yngeltavler.
- Oppfølging av svake bifolk og røving.
- Systematisk kontroll av alle kuber.
- God dokumentasjon av sverming og deling av bifolk.
- Oppfølging av bifolk som flyttes mellom bigårder.

Fjerning av forseglet droneyngel kan redusere middoppformeringen fordi Varroamidd foretrekker droneyngel til reproduksjon.

Effekten avhenger av at metoden gjennomføres riktig og på riktig tidspunkt. Biotekniske tiltak må ikke automatisk regnes som tilstrekkelig bekjempelse alene.

### 4. Biotekniske og kjemiske metoder

Varroa-kontroll kan omfatte både biotekniske metoder og behandling med godkjente legemidler.

Biotekniske metoder påvirker bienes eller middenes livssyklus uten bruk av kjemiske legemidler.

Eksempler er:
- Fjerning av droneyngel.
- Yngelavbrudd.
- Deling av bifolk.
- Andre metoder som påvirker yngelproduksjonen og middenes formering.

Kjemisk behandling kan være nødvendig når middsituasjonen tilsier det.

I Norge beskriver Direktoratet for medisinske produkter (DMP) aktuelle behandlingsmetoder og faglige hensyn i sin terapianbefaling for bekjempelse av Varroa destructor.

Valg av behandling må vurderes ut fra blant annet:
- Årstid.
- Yngelsituasjon.
- Bifolkets tilstand.
- Temperatur og miljøforhold.
- Honningproduksjon og eventuelle honningtavler.
- Godkjente preparater og gjeldende bruksanvisninger.

LEK skal ikke anbefale dosering eller behandlingsopplegg uten at dette bygger på oppdaterte norske faglige kilder og gjeldende preparatopplysninger.

### 5. Hvorfor tidspunktet er viktig

Varroamidd og honningbier har forskjellige utviklingsforløp gjennom året.

Midden formerer seg i forseglede yngelceller, mens en stor del av middbestanden i perioder befinner seg på voksne bier.

Dette påvirker hvor tilgjengelig midden er for ulike tiltak.

Et tiltak som er egnet i en periode, kan ha en annen effekt når bifolket har mye forseglet yngel.

Birøkteren må derfor vurdere:
- Hvor mye yngel bifolket har.
- Om droneyngel er til stede.
- Om bifolket er i vekst eller reduksjon.
- Om det er trekk og honningproduksjon.
- Om bifolket er på vei inn i vinterperioden.

Tidspunktet for tiltak må følge norske faglige anbefalinger og preparatenes godkjente bruksområder.

### 6. Unngå ensidig bruk av samme behandling

Gjentatt bruk av samme virkestoff eller behandlingsmetode kan bidra til utvikling av resistens.

Resistens betyr at midd over tid kan utvikle egenskaper som gjør at en behandling får redusert effekt.

Dette er en viktig grunn til at IPM bygger på flere metoder og systematisk kontroll.

Birøkteren bør:
- Følge med på behandlingseffekten.
- Dokumentere hvilket virkestoff som er brukt.
- Registrere eventuelle behandlingssvikt.
- Bruke biotekniske metoder der de er hensiktsmessige.
- Følge opp med kontrollmålinger.
- Følge gjeldende anbefalinger om valg og bruk av behandling.

Ulike preparater skal ikke blandes eller brukes i en tilfeldig rotasjon. Valg av behandling må følge godkjente preparatopplysninger og norske anbefalinger.

### 7. Kontroller at tiltakene har virket

En viktig del av IPM er å undersøke resultatet etter at et tiltak er gjennomført.

Det er ikke tilstrekkelig å registrere at en behandling er utført. Birøkteren må også følge med på hvordan middsituasjonen utvikler seg etterpå.

Kontrollen kan omfatte:
- Ny middmåling.
- Sammenligning med målingen før tiltaket.
- Registrering av målemetode og tidsperiode.
- Vurdering av yngelsituasjonen.
- Eventuell supplerende diagnostikk.

Målinger før og etter behandling må være tydelig merket. Middnedfall under behandling må ikke blandes sammen med naturlig middnedfall.

En lav måling etter behandling dokumenterer ikke alene at hele middbestanden er fjernet.

### 8. Hvorfor hver kube må følges separat

Middsituasjonen kan variere betydelig mellom kuber i samme bigård.

Forskjeller kan skyldes:
- Ulik yngelmengde.
- Forskjellig bifolksstyrke.
- Ulik historikk.
- Røving og drifting.
- Tidligere behandling.
- Reinfestasjon.
- Forskjeller i driftsrutiner.

Det er derfor viktig å ikke bruke én kube som fasit for alle de andre.

En IPM-strategi bør bygge på observasjoner fra hvert enkelt bifolk, samtidig som birøkteren har oversikt over hele bigården.

### 9. Hva dette betyr for LEK-Biens Vokter

LEK bør kunne samle informasjonen som trengs for å følge en IPM-strategi.

Dette innebærer at systemet bør kunne knytte sammen:

- Middmålinger.
- Bilder fra bunnbrett.
- Manuelle tellinger.
- Behandlingshistorikk.
- Biotekniske tiltak.
- Yngelsituasjon.
- Bifolkets styrke og utvikling.
- Flytting mellom bigårder.
- Kontrollmålinger etter tiltak.

Opplysningene må kunne vises både per kube og samlet for bigården.

Systemet skal skille mellom registrerte observasjoner, faglige anbefalinger og automatiske beregninger.

### 10. LEK-VarroaScan som del av IPM

LEK-VarroaScan er én del av en større strategi for Varroa-kontroll.

Modulen kan bidra med:
- Automatisk telling av midd på bunnbrettbilder.
- Registrering av middnedfall over tid.
- Historikk per kube.
- Sammenligning av observasjoner.
- Dokumentasjon før og etter tiltak.
- Varsling om utvikling som bør undersøkes nærmere.

LEK-VarroaScan kan ikke alene avgjøre hvilken behandling som skal brukes, eller fastslå at et bifolk er fritt for midd.

Systemet skal gi birøkteren bedre oversikt og et bedre dokumentert grunnlag for egne faglige vurderinger.

### 11. Viktig om terskelverdier

Terskelverdier for behandling varierer med målemetode, årstid, region og bifolkets situasjon.

Anbefalinger fra USA, Canada, Storbritannia eller andre land kan ikke uten videre brukes som norske behandlingsgrenser.

LEK skal derfor ikke legge inn én universell middgrense som automatisk utløser behandlingsråd.

Dersom systemet senere skal vise terskelverdier, må hver verdi være knyttet til:
- Kilde.
- Land eller geografisk område.
- Målemetode.
- Måletidspunkt eller sesong.
- Faglig gyldighetsområde.
- Dato for siste faglige oppdatering.

### 12. Konklusjon

Integrert Varroa-kontroll handler om å kombinere kunnskap, overvåking, forebygging og riktige tiltak.

Systematisk måling gir oversikt. Forebyggende driftsmetoder kan redusere middoppformering og spredning. Behandling må vurderes ut fra den faktiske situasjonen og gjeldende norske anbefalinger.

Kontroll etter tiltak er nødvendig for å vurdere resultatet.

For LEK er målet å gjøre denne dokumentasjonen tilgjengelig gjennom hele sesongen, fra den enkelte kube til hele bigården.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'integrert-varroa-kontroll-ipm-overvåking-forebygging-og-tiltak');

insert into public.kb_entries (slug, topic_id, title, statement, body, status, version)
select 'resistens-mot-varroa-behandling-årsaker-tegn-og-dokumentasjon', t.id, 'Resistens mot Varroa-behandling: Årsaker, tegn og dokumentasjon', 'Varroamidd kan utvikle resistens mot virkestoffer som brukes i bekjempelse. Resistens kan føre til redusert behandlingseffekt, men et høyt middfall eller en svak behandlingseffekt er ikke alene bevis på resistens. For å vurdere mulig resistens må behandlingsgjennomføring, målemetode, tidspunkt, yngelsituasjon og andre mulige forklaringer undersøkes.', '## Brødtekst

### 1. Hva betyr resistens?

Resistens betyr at en middpopulasjon har utviklet redusert følsomhet for et bestemt virkestoff.

Det innebærer at en behandling som tidligere hadde god effekt, etter hvert kan få dårligere virkning mot enkelte eller flere midd i populasjonen.

Resistens utvikles gjennom naturlig seleksjon. Når en behandling brukes, vil følsomme midd i større grad bli drept, mens midd med egenskaper som gir økt overlevelse, kan føre disse egenskapene videre.

Over flere generasjoner kan andelen resistente midd øke.

Resistens betyr ikke nødvendigvis at alle midd i en kube er resistente.

### 2. Hvordan oppstår resistens?

Gjentatt eksponering for samme virkestoff kan gi seleksjonspress på middpopulasjonen.

Dersom enkelte midd har arvelige egenskaper som gjør dem mindre følsomme, kan disse overleve behandlingen og formere seg.

Faktorer som kan bidra til utvikling av resistens, er blant annet:

- Gjentatt bruk av samme virkestoff.
- Feil eller ufullstendig gjennomført behandling.
- Bruk utenfor godkjent bruksanvisning.
- Overlevende midd som formerer seg videre.
- Spredning av resistente midd mellom bifolk.

Det er viktig å skille mellom resistens og feil ved gjennomføringen. En behandling som ikke virker som forventet, betyr ikke automatisk at midden er resistent.

### 3. Kjente resistensmekanismer

Forskning har dokumentert flere mekanismer som kan gjøre Varroamidd mindre følsom for bekjempelsesmidler.

**Målstedresistens**

Midden kan utvikle endringer i strukturen som virkestoffet normalt påvirker. Virkestoffet får da dårligere evne til å påvirke sitt biologiske mål.

**Metabolsk resistens**

Midden kan utvikle eller regulere enzymer som bryter ned eller omdanner virkestoffet raskere. Dermed kan mindre av virkestoffet nå fram til det biologiske målet.

**Redusert opptak eller økt utskillelse**

Endringer i middens fysiologi kan redusere hvor mye virkestoff som kommer inn i kroppen, eller øke hvor raskt det fjernes.

Disse mekanismene kan forekomme på ulike måter og er ikke nødvendigvis like godt dokumentert for alle virkestoffer.

### 4. Resistens mot ulike virkestoffer

Resistens mot flere syntetiske virkestoffer er dokumentert i ulike deler av verden.

| Virkestoffgruppe | Eksempel | Dokumentert kunnskap |
|---|---|---|
| Pyretroider | Tau-fluvalinat og flumetrin | Resistens er dokumentert i flere europeiske land og andre deler av verden. |
| Formamidiner | Amitraz | Redusert følsomhet og resistens er rapportert i flere land. |
| Organofosfater | Kumafos (coumaphos) | Resistens er dokumentert i enkelte middpopulasjoner. |

Det er viktig å forstå at resistenssituasjonen kan variere mellom geografiske områder og mellom bigårder.

At resistens er dokumentert i et annet land, betyr ikke at den er påvist i en bestemt norsk bigård.

### 5. Hvorfor en behandling kan se ut til å mislykkes

Dersom det fortsatt registreres mye midd etter behandling, finnes det flere mulige forklaringer.

Eksempler er:

- Resistens mot virkestoffet.
- Feil bruk eller gjennomføring av behandlingen.
- Behandling på et tidspunkt hvor mye midd befinner seg i forseglede yngelceller.
- Uegnede temperatur- eller miljøforhold.
- Reinfestasjon fra andre bifolk.
- Feil ved målemetoden eller måleperioden.
- Mangelfull dokumentasjon av middsituasjonen før behandling.

Disse forklaringene må vurderes før man konkluderer med resistens.

### 6. Hvordan undersøkes mulig resistens?

Mistanke om resistens bør undersøkes systematisk.

Det finnes flere metoder:

**Feltundersøkelse**

Man undersøker behandlingseffekten i bifolk under dokumenterte forhold. Resultatet må vurderes sammen med behandlingsgjennomføring, middsituasjon før behandling og muligheten for reinfestasjon.

**Laboratorietest**

Midd eksponeres for bestemte konsentrasjoner av et virkestoff under kontrollerte forhold. Overlevelsen sammenlignes med forventet følsomhet.

**Genetiske undersøkelser**

Genetiske analyser kan identifisere bestemte mutasjoner som er forbundet med resistens mot enkelte virkestoffgrupper.

Et kjent eksempel er mutasjoner i middenes spenningsstyrte natriumkanal, som er knyttet til pyretroidresistens.

En genetisk markør kan likevel ikke uten videre brukes til å fastslå resistens mot alle virkestoffer.

### 7. Hvordan redusere risikoen for resistens?

God resistenshåndtering bygger på systematisk og faglig begrunnet bruk av bekjempelsesmetoder.

Aktuelle prinsipper er:

- Følg gjeldende norske behandlingsanbefalinger.
- Bruk bare godkjente preparater og metoder.
- Følg preparatets bruksanvisning.
- Unngå gjentatt og ukritisk bruk av samme virkestoff.
- Bruk aktuelle biotekniske tiltak som del av en samlet strategi.
- Dokumenter behandling og kontrollmålinger.
- Undersøk mulig behandlingssvikt i stedet for å anta årsaken.

Ulike virkestoffer skal ikke blandes eller byttes tilfeldig. Rotasjon mellom behandlingsgrupper må bare skje når dette er faglig og regelverksmessig forsvarlig.

Det er heller ikke riktig å anta at alle organiske syrer eller naturlige behandlingsmidler er fullstendig beskyttet mot redusert effekt eller resistens.

### 8. Resistens og spredning mellom bigårder

Resistente midd kan spre seg mellom bifolk på samme måte som andre Varroamidd.

Røving, drifting, sverming og flytting av bier kan bidra til spredning.

Dette betyr at resistens ikke nødvendigvis oppstår uavhengig i hver enkelt bigård.

En middpopulasjon med redusert følsomhet kan bli introdusert gjennom flytting av bifolk eller naturlig kontakt mellom bier.

Derfor er dokumentasjon av flytting, middmålinger og behandlingshistorikk relevant også når man undersøker mulig resistens.

### 9. Hva dette betyr for LEK-Biens Vokter

LEK bør kunne samle opplysninger som gjør det mulig å oppdage mønstre som kan gi grunn til å undersøke mulig resistens.

Systemet bør kunne registrere:

- Hvilket preparat som er brukt.
- Hvilket virkestoff som er brukt.
- Behandlingens start- og sluttdato.
- Registrert gjennomføring.
- Middmåling før behandling.
- Middmåling under behandling.
- Kontrollmåling etter behandling.
- Yngelsituasjon.
- Temperatur og relevante miljøforhold.
- Eventuell reinfestasjon eller flytting.
- Eventuelle laboratorieundersøkelser.

Opplysningene må kunne sammenlignes over tid og mellom kuber.

### 10. Hvordan LEK-VarroaScan skal håndtere mulig resistens

LEK-VarroaScan skal ikke automatisk konkludere med resistens.

Dersom systemet registrerer en uventet utvikling etter behandling, kan det vise en nøytral melding om at behandlingsresultatet bør undersøkes nærmere.

Eksempel:

«Det er registrert midd etter avsluttet behandling. Dette kan ha flere årsaker. Kontroller behandlingshistorikk, måleperiode, yngelsituasjon og eventuell reinfestasjon. Resultatet dokumenterer ikke alene resistens.»

Systemet bør skille mellom følgende statuser:

- Ingen mistanke registrert.
- Mulig redusert behandlingseffekt.
- Resistens mistenkt – trenger undersøkelse.
- Resistens undersøkt.
- Resistens laboratoriebekreftet.

En laboratoriebekreftelse må knyttes til den konkrete undersøkelsen, prøven og laboratorierapporten.

### 11. Viktig om norske forhold

Internasjonale forskningsresultater viser at resistens mot flere syntetiske virkestoffer forekommer hos Varroamidd.

Dette betyr ikke at den samme resistenssituasjonen er dokumentert i Norge.

LEK skal derfor ikke presentere utenlandske resistensfunn som norske funn eller bruke dem som grunnlag for automatiske behandlingsråd.

Eventuelle norske resistensdata må ha en dokumentert kilde, geografisk tilhørighet, prøvetidspunkt og metode.

### 12. Konklusjon

Resistens er en viktig utfordring i langsiktig bekjempelse av Varroamidd.

Gjentatt seleksjon kan føre til at middpopulasjoner blir mindre følsomme for enkelte virkestoffer. Samtidig kan feil gjennomføring, reinfestasjon og målefeil gi et bilde som ligner resistens.

God dokumentasjon av behandling og kontrollmålinger er derfor avgjørende.

LEK skal hjelpe birøkteren med å oppdage uventede mønstre og samle dokumentasjon. Systemet skal ikke fastslå resistens uten tilstrekkelig faglig eller laboratoriemessig grunnlag.', 'godkjent', 1
from public.kb_topics t
where t.slug = 'varroa'
  and not exists (select 1 from public.kb_entries x where x.slug = 'resistens-mot-varroa-behandling-årsaker-tegn-og-dokumentasjon');


NOTIFY pgrst, 'reload schema';
