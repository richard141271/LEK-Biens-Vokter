/**
 * Verktøykassen — ett sannhetsregister for alle funksjoner i appen.
 *
 * Hvert verktøy har et `status` som styrer hvor det vises og om det er
 * tilgjengelig for vanlige brukere:
 *
 *   - 'live'    : Funksjonen fungerer. Vises i «Verktøy»-seksjonen, kan
 *                 pinnes til Min Side.
 *   - 'pilot'   : Funksjonen finnes men er under testing. Vises i
 *                 «Pilot & utvikling», låst bak PilotGate, kan IKKE pinnes
 *                 av vanlige brukere.
 *   - 'planned' : Funksjonen er ikke bygget ennå. Vises i «Pilot & utvikling»
 *                 som «Kommer», ikke tilgjengelig.
 *
 * Eksisterende `feature_overrides`/pilot-nøkler i databasen (f.eks.
 * 'honey_exchange') kobles til et verktøy via `pilotFeatureKey`.
 */

export type ToolboxStatus = 'live' | 'pilot' | 'planned';

export type ToolboxTool = {
  id: string;
  name: string;
  description: string;
  status: ToolboxStatus;
  showOnDashboard: boolean;
  defaultEnabled: boolean;
  directHref?: string;
  /** Kobling til pilot-systemet (PilotGate) for funksjoner med status 'pilot'. */
  pilotFeatureKey?: string;
  /** Låst for vanlige brukere (f.eks. premium som ikke finnes ennå). */
  locked?: boolean;
};

export const TOOLBOX_TOOLS: ToolboxTool[] = [
  // ── LIVE (fungerer, pinnbare) ────────────────────────────────────────────
  {
    id: 'varroascan',
    name: '📷 LEK-VarroaScan™',
    description: 'Analyserer innsendte bilder av varroamidd.',
    status: 'live',
    showOnDashboard: true,
    defaultEnabled: false,
    directHref: '/dashboard/smittevern/varroa',
  },
  {
    id: 'health_ai',
    name: '🩺 Helse & AI',
    description: 'Smittevern, rapportering og KI-støtte.',
    status: 'live',
    showOnDashboard: true,
    defaultEnabled: false,
    directHref: '/dashboard/smittevern',
  },
  {
    id: 'offline',
    name: '📶 Offline-modus',
    description: 'Last ned data lokalt og bruk appen uten nett.',
    status: 'live',
    showOnDashboard: true,
    defaultEnabled: false,
  },
  {
    id: 'useful_links',
    name: '🔗 Nyttige lenker',
    description: 'Eksterne lenker som LEKSYSTEM, Birøkterlaget, Mattilsynet osv.',
    status: 'live',
    showOnDashboard: true,
    defaultEnabled: false,
  },
  {
    id: 'weather',
    name: '🌤️ Vær',
    description: 'Vis værmeldingen på Min Side.',
    status: 'live',
    showOnDashboard: true,
    defaultEnabled: false,
  },
  {
    id: 'labels_print',
    name: '🏷️ Etiketter & Utskrift',
    description: 'Lag etiketter til honning og utskrifter.',
    status: 'live',
    showOnDashboard: false,
    defaultEnabled: false,
    directHref: '/tools/labels',
  },
  {
    id: 'operations_material',
    name: '📦 Driftsmateriell',
    description: 'Skilt, utskrifter og praktiske ressurser.',
    status: 'live',
    showOnDashboard: false,
    defaultEnabled: false,
    directHref: '/tools/driftsmateriell',
  },
  {
    id: 'hive_cards_qr',
    name: '🔲 Bikubekort & QR',
    description: 'Stamkort og merking (for alle kuber).',
    status: 'live',
    showOnDashboard: false,
    defaultEnabled: false,
    directHref: '/settings?print=bikube',
  },

  // ── PILOT (finnes, men under testing — ikke pinnbare) ───────────────────
  {
    id: 'aurora',
    name: '🐝 Aurora Birøkterassistent',
    description: 'Gir forslag og oppfølging basert på inspeksjoner.',
    status: 'pilot',
    showOnDashboard: true,
    defaultEnabled: false,
  },
  {
    id: 'apiary_tasks',
    name: '📝 Bigårdsoppgaver',
    description: 'Oversikt over åpne oppgaver per bigård.',
    status: 'pilot',
    showOnDashboard: true,
    defaultEnabled: false,
  },
  {
    id: 'honey_exchange',
    name: '🍯 Honningbørsen',
    description: 'Kjøp og salg av honning mellom birøkter og kunder.',
    status: 'pilot',
    showOnDashboard: true,
    defaultEnabled: false,
    directHref: '/honey-exchange',
    pilotFeatureKey: 'honey_exchange',
  },
  {
    id: 'qr_scan',
    name: '🔎 Skann bikube',
    description: 'Åpne kameraet for å skanne én bikube.',
    status: 'pilot',
    showOnDashboard: true,
    defaultEnabled: false,
    directHref: '/scan',
  },
  {
    id: 'mass_scan',
    name: '🔎 Masseskann',
    description: 'Skann flere bikuber og registrer dem samlet.',
    status: 'pilot',
    showOnDashboard: true,
    defaultEnabled: false,
    directHref: '/scan?mode=mass',
  },
  {
    id: 'voice_inspection_beta',
    name: '🎤 Stemmeinspeksjon (Beta)',
    description: 'Stemmefunksjoner og forbedringer av tale under inspeksjon.',
    status: 'pilot',
    showOnDashboard: false,
    defaultEnabled: false,
    directHref: '/tools/voice',
  },
  {
    id: 'word_training',
    name: '📚 Ordtrening',
    description: 'Tren stemmegjenkjenningen med ord og setninger fra inspeksjonen.',
    status: 'pilot',
    showOnDashboard: false,
    defaultEnabled: false,
    directHref: '/tools/word-training',
  },
  {
    id: 'war_room',
    name: '🗳️ War Room',
    description: 'Kursvennenes operative samlingspunkt for samarbeid.',
    status: 'pilot',
    showOnDashboard: false,
    defaultEnabled: false,
    pilotFeatureKey: 'war_room',
  },
  {
    id: 'varroa_inspection',
    name: '🔬 LEK-VarroaScan™ i inspeksjon',
    description: 'Tell midd på bunnbrett rett fra kube-inspeksjonen. Bruker Torgeirs AI-motor.',
    status: 'pilot',
    showOnDashboard: false,
    defaultEnabled: false,
    pilotFeatureKey: 'varroa_inspection',
  },

  {
    id: 'bieakademiet',
    name: '🎓 LEK-Bieakademiet™',
    description: 'Nettkurs i birøkt med moduler, leksjoner, quiz og diplom.',
    status: 'pilot',
    showOnDashboard: true,
    defaultEnabled: false,
    directHref: '/dashboard/academy',
    pilotFeatureKey: 'bieakademiet',
  },

  // ── PLANNED (ikke bygget ennå — «Kommer») ───────────────────────────────
  {
    id: 'aurora_pro',
    name: '🔒 Aurora Pro',
    description: 'Premiumfunksjoner for avansert oppfølging.',
    status: 'planned',
    showOnDashboard: false,
    defaultEnabled: false,
    locked: true,
  },
  {
    id: 'premium_auto_image',
    name: '🔒 Automatisk bildeanalyse',
    description: 'Automatisk tolkning av bilder og funn.',
    status: 'planned',
    showOnDashboard: false,
    defaultEnabled: false,
    locked: true,
  },
  {
    id: 'premium_queen_analysis',
    name: '🔒 Dronninganalyse',
    description: 'Støtte for merking og vurdering av dronning.',
    status: 'planned',
    showOnDashboard: false,
    defaultEnabled: false,
    locked: true,
  },
  {
    id: 'premium_breeding_assistant',
    name: '🔒 Avlsassistent',
    description: 'Planlegging og støtte for avl.',
    status: 'planned',
    showOnDashboard: false,
    defaultEnabled: false,
    locked: true,
  },
  {
    id: 'premium_predictive_risk',
    name: '🔒 Prediktiv kuberisiko',
    description: 'Varsler risiko før den oppstår (premium).',
    status: 'planned',
    showOnDashboard: false,
    defaultEnabled: false,
    locked: true,
  },
];

export function getToolById(toolId: string) {
  return TOOLBOX_TOOLS.find((t) => t.id === toolId);
}

export function getDefaultToolEnabled(toolId: string) {
  return getToolById(toolId)?.defaultEnabled ?? false;
}

/** Verktøy som faktisk fungerer og kan vises/pinnes. */
export function getLiveTools() {
  return TOOLBOX_TOOLS.filter((t) => t.status === 'live');
}

/** Verktøy under testing eller ikke bygget ennå. */
export function getPilotAndPlannedTools() {
  return TOOLBOX_TOOLS.filter((t) => t.status === 'pilot' || t.status === 'planned');
}

/**
 * Verktøy som kan vises/pinnes på Min Side.
 * - Alle live-verktøy (widgets eller egne sider)
 * - Pilot-verktøy med en ekte side (directHref) eller som er dashboard-widgets
 */
export function getPinnableTools() {
  return TOOLBOX_TOOLS.filter((t) => {
    if (t.status === 'live') return true;
    if (t.status === 'pilot') {
      return Boolean(t.directHref) || t.id === 'apiary_tasks';
    }
    return false;
  });
}
