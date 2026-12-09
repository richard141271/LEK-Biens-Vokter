/**
 * Aurora: Trekk ut oppgaveforslag fra fri tekst (birøktnotater).
 *
 * Helt ren modulfuksjon: tar tekst, returnerer oppgaver. Ingen React-
 * avhengigheter, ingen sideeffekter. Kan testes i isolasjon og flyttes
 * hvor som helst uten å påvirke andre deler av appen.
 */

export type AuroraTask = { key: string; title: string };

export function suggestTasksFromText(raw: string): AuroraTask[] {
  const input = String(raw || '').trim();
  if (!input) return [];

  // ── Oppgave-signaler ──────────────────────────────────────────
  // Sterke handlingsverb (imperativ): setningen er en oppgave uansett tema.
  const STRONG_VERBS = [
    'rydd', 'rydde', 'flytt', 'flytte', 'reparer', 'reparere', 'hent', 'hente',
    'skaff', 'fiks', 'fikse', 'ordne', 'sjekk', 'sjekke', 'rengjør', 'rengjøre',
    'bekjemp', 'forbered', 'forberede', 'planlegg', 'planlegge', 'husk', 'huske',
    'kjøp', 'kjøpe', 'handle', 'beskjer', 'mate', 'vifte', 'røyke', 'tett', 'tette',
    'mal', 'male', 'bytt', 'bytte', 'stokk', 'stokke', 'ta med',
  ];

  // Birøkt-/bigård-nøkkelord: kreves sammen med et plikt-verb for å være en oppgave.
  const BEEKEEPING_NOUNS = [
    'kube', 'bikube', 'bigård', 'birøkt', 'honning', 'bier', 'bi', 'dronning',
    'larve', 'larver', 'svampe', 'lopp', 'lopper', 'varroa', 'sykdom', 'vifte',
    'røyk', 'røykere', 'ramm', 'ramme', 'bikkje', 'stikk', 'sukkersirup', 'vokter',
    'vakt', 'ugress', 'vei', 'hull', 'tak', 'panel', 'steg', 'rekkverk', 'skjerm',
    'foredling', 'rokk', 'avl', 'stamme', 'egg', 'salm', 'spadille', 'spade',
    'ryddesag', 'sveiper', 'sag', 'beskyt', 'isol', 'luft', 'kasse', 'grus',
    'bøtte', 'maling', 'nett', 'kull',
  ];

  // Plikt-/ønske-verb: bare gyldige oppgaver hvis de også har et birøkt-nøkkelord.
  const OBLIGATION_MODALS = [
    'må', 'måtte', 'skal', 'skulle', 'bør', 'burde', 'trenger', 'trenger å',
    'ønsker', 'ønsker å', 'vil', 'vil ha', 'tenker', 'tenker å', 'bør ha',
    'må ha', 'må fikse', 'skal fikse',
  ];

  // "Mangler/ødelagt"-ord: signaliserer at noe må gjøres.
  const MISSING_BROKEN = ['mangler', 'ødelagt', 'knust', 'sprekke', 'sprekker', 'hull i', 'hull på'];

  const hasWord = (text: string, words: string[], requireBoundary = false) =>
    words.some((w) => {
      const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const suffix = requireBoundary ? '\\b' : '';
      return new RegExp(`(^|\\s)${escaped}${suffix}`, 'i').test(text);
    });

  // Verb-matcher som aksepterer norske bøyningsendelser (e, et, er, en, de, te)
  // slik at f.eks. 'ryddet' matcher 'rydd', men 'kjøpt' ikke matcher 'kjøp'.
  const hasVerb = (text: string, verbs: string[]) =>
    verbs.some((w) => {
      const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|\\s)${escaped}(e|et|er|en|de|te)?\\b`, 'i').test(text);
    });

  const verbRegexSrc = STRONG_VERBS
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

  const isTaskSentence = (text: string): boolean => {
    const t = text.toLowerCase();
    if (hasVerb(t, STRONG_VERBS)) return true;
    if (MISSING_BROKEN.some((w) => t.includes(w))) return true;
    if (hasVerb(t, OBLIGATION_MODALS) && hasWord(t, BEEKEEPING_NOUNS)) return true;
    // Korte utstyrsfraser uten verb (f.eks. "en spade", "15 rammer").
    if (t.length < 40 && hasWord(t, BEEKEEPING_NOUNS) &&
        !MISSING_BROKEN.some((w) => t.includes(w))) return true;
    return false;
  };

  // Del opp i setninger; del også lange setninger på komma for å finne
  // oppgaver gjemt inne i langprat.
  const splitIntoChunks = (line: string): string[] => {
    const sentences = line.split(/[.!?]/g);
    const result: string[] = [];
    // Del lange setninger på komma, semikolon og vanlige norske
    // koblingsord slik at hver oppgave blir sin egen chunk. Gjenta
    // inntil ingen chunk er lenger enn 60 tegn.
    const splitRe = /[,;]|\s+(?:og|så|da|samtidig som|i tillegg|jeg må|jeg skal|jeg bør|jeg vil|jeg tenker)\s+/g;
    const splitLong = (s: string): string[] => {
      const t = s.trim();
      if (!t) return [];
      if (t.length <= 60) return [t];
      const parts = t.split(splitRe).map((p) => p.trim()).filter(Boolean);
      if (parts.length === 1) return [t];
      return parts.flatMap(splitLong);
    };
    for (const s of sentences) {
      result.push(...splitLong(s));
    }
    return result;
  };

  const chunks = input
    .split('\n')
    .flatMap(splitIntoChunks)
    .map((s) => s.replace(/^[•*\-\u2022]\s+/, '').trim())
    .filter((s) => s && isTaskSentence(s))
    .slice(0, 12);

  // Finn selve kjernen i oppgaven: start ved signalordet og kutt ved
  // første setningsskille for å fjerne langprat etter selve oppgaven.
  const extractTaskCore = (phrase: string): string => {
    let p = String(phrase || '').trim().replace(/\s+/g, ' ');
    if (!p) return '';
    const lower = p.toLowerCase();

    // Velg startpunktet for kjernen. Prioriter sterke handlingsverb (selve
    // handlingen), så mangler/ødelag-ord, så plikt-modal. Dette unngår at vi
    // starter på et 'skal' eller 'bør' som bare er en innledning.
    const strongVerbRe = new RegExp(`(^|\\s)(${verbRegexSrc})(e|et|er|en|de|te)?\\b`, 'i');
    const missingRe = new RegExp(`(${MISSING_BROKEN.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'i');
    const modalRe = new RegExp(`\\b(${OBLIGATION_MODALS.join('|')})\\b`, 'i');
    const sm = strongVerbRe.exec(lower);
    const mm = missingRe.exec(lower);
    const om = modalRe.exec(lower);
    let startIdx = -1;
    if (sm) startIdx = sm.index;
    else if (mm) startIdx = mm.index;
    else if (om) startIdx = om.index;
    if (startIdx > 0) p = p.slice(startIdx).trim();

    // Kutt ved første klauseskille ( komma, semikolon, eller koblingsord )
    // slik at vi ikke drar med forklaringer etter selve oppgaven.
    const cutRe = /(?:,|;|\s+(?:og|så|da|når|fordi|hvis|derfor|for å|ettersom|jeg må|jeg skal|jeg bør|jeg vil|jeg tenker)\s+)/i;
    const cutMatch = cutRe.exec(p);
    if (cutMatch) p = p.slice(0, cutMatch.index).trim();

    // Maks lengde for å unngå altfor lange titler; kutt ved siste mellomrom.
    const MAX = 70;
    if (p.length > MAX) {
      const spaceIdx = p.lastIndexOf(' ', MAX);
      p = spaceIdx > 10 ? p.slice(0, spaceIdx) : p.slice(0, MAX);
    }
    return p.trim();
  };

  const normalizeTitle = (phrase: string) => {
    let p = extractTaskCore(phrase);
    p = p.replace(/^[•*\-\u2022]\s+/, '').trim();
    if (!p) return '';

    const lower = p.toLowerCase();
    const stripPrefixes = [
      'må ', 'trenger å ', 'bør ', 'burde ', 'skal ', 'måtte ', 'notat: ',
      'huske på å ', 'huske på ', 'husk på å ', 'husk på ', 'husk å ', 'husk ',
      'ønsker å ', 'vil ', 'tenker å ',
    ];
    for (const pref of stripPrefixes) {
      if (lower.startsWith(pref)) {
        p = p.slice(pref.length).trim();
        break;
      }
    }

    const lower2 = p.toLowerCase();
    if (lower2.startsWith('mangler ')) {
      const rest = p.slice('mangler '.length).trim();
      return rest ? `Skaff ${rest}` : 'Skaff utstyr';
    }
    if (lower2.startsWith("hull i ") || lower2.startsWith("hull på ")) {
      return `Fiks: ${p.charAt(0).toUpperCase() + p.slice(1)}`;
    }

    const startsWithVerb = new RegExp(`^(${verbRegexSrc})(e|et|er|en|de|te)?\\b`, 'i').test(p);
    if (startsWithVerb) {
      return p.charAt(0).toUpperCase() + p.slice(1);
    }

    // Utstyr uten verb (f.eks. "en spade") → "Ta med en spade".
    if (hasWord(p.toLowerCase(), BEEKEEPING_NOUNS)) {
      return `Ta med ${p.charAt(0).toLowerCase() + p.slice(1)}`;
    }

    return `Følg opp: ${p}`;
  };

  const suggestions: AuroraTask[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const title = normalizeTitle(chunks[i]);
    if (!title) continue;
    const key = `${i}-${title.toLowerCase()}`;
    if (suggestions.some((s) => s.key === key)) continue;
    suggestions.push({ key, title });
  }

  // ── Slå sammen nesten-duplikater ────────────────────────────────
  // Hvis en oppgaves tekst (etter stemming) er inneholdt i en annen,
  // behold bare den lengste (den har mest info). F.eks. slås
  // "Rydde rundt bikubene" og "Rydde rundt bikuber ta med en ryddesag"
  // sammen til den siste.
  const stemWord = (w: string) =>
    w.toLowerCase().replace(/(ene|ene|ene|er|en|et|e|a|r|n|s)$/, '');
  const normalizeForCompare = (t: string) => {
    let s = t.toLowerCase();
    for (const pref of ['følg opp: ', 'fiks: ', 'skaff ']) {
      if (s.startsWith(pref)) s = s.slice(pref.length);
    }
    return s
      .split(/\s+/)
      .map(stemWord)
      .filter(Boolean)
      .join(' ');
  };

  // Ordbasert sammenligning: to titler betraktes som like hvis den
  // korteres ord (>50%) også finnes i den lengre. Dette fanger opp
  // "Tette hull i veien på veien" vs "Fiks: Hull i veien inn til gården".
  // Stoppord som ikke skal telle i ordoverlapp (forhindrer falske fusjoneringer).
  const STOP_WORDS = new Set([
    'på', 'å', 'ta', 'med', 'en', 'et', 'jeg', 'det', 'er', 'litt', 'at',
    'som', 'fra', 'til', 'for', 'og', 'så', 'da', 'når', 'i', 'av', 'også',
    'neste', 'gang', 'ko', 'rundt',
  ]);
  const wordSet = (t: string) =>
    new Set(
      normalizeForCompare(t)
        .split(/\s+/)
        .filter((w) => w && !STOP_WORDS.has(w)),
    );
  const containment = (a: Set<string>, b: Set<string>) => {
    if (a.size === 0) return 0;
    let inter = 0;
    Array.from(a).forEach((w) => { if (b.has(w)) inter++; });
    return inter / a.size;
  };

  const deduped: AuroraTask[] = [];
  for (const s of suggestions) {
    const norm = normalizeForCompare(s.title);
    const sWords = wordSet(s.title);
    const absorbed = deduped.some((existing, idx) => {
      const eNorm = normalizeForCompare(existing.title);
      const eWords = wordSet(existing.title);
      // 1) Substring-sjekk (én er inneholdt i den andre)
      if (norm.length >= eNorm.length && norm.includes(eNorm)) {
        deduped[idx] = s;
        return true;
      }
      if (eNorm.includes(norm)) {
        return true;
      }
      // 2) Ordoverlapp: hvis den korteste settet har >50% av ordene
      //    i den lengre, slå sammen og behold den lengste tittelen.
      const smaller = sWords.size <= eWords.size ? sWords : eWords;
      const larger = sWords.size <= eWords.size ? eWords : sWords;
      if (containment(smaller, larger) > 0.5) {
        if (s.title.length >= existing.title.length) deduped[idx] = s;
        return true;
      }
      return false;
    });
    if (!absorbed) deduped.push(s);
  }
  return deduped;
}
