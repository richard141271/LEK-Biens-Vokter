/**
 * Pilot-tilgangssystem
 *
 * Gjenbruker prof.feltene `is_pilot_user` og `feature_overrides`
 * (definert i migrasjon 20260627_subscription_architecture.sql).
 *
 * - `is_pilot_user`: master-flagg for om brukeren er med i pilotprogrammet
 * - `feature_overrides`: JSONB mapping { funksjonsnøkkel: true/false }
 *
 * Eksempel på feature_overrides for en pilot som tester Honningbørsen:
 * { "honey_exchange": true }
 */

export type PilotFeatureKey = 'honey_exchange' | 'war_room';

export type PilotFeature = {
  key: PilotFeatureKey;
  label: string;
  description: string;
  /** Om funksjonen er klar for pilot-testing */
  ready: boolean;
};

/**
 * Canonical liste over pilot-funksjoner.
 * Legg til nye funksjoner her for å gi dem pilot-tilgang.
 */
export const PILOT_FEATURES: PilotFeature[] = [
  {
    key: 'honey_exchange',
    label: 'Honningbørsen',
    description: 'Kjøp og salg av honning mellom birøkter og kunder.',
    ready: true,
  },
  {
    key: 'war_room',
    label: 'War Room',
    description: 'Kursvennenes operative samlingspunkt for samarbeid.',
    ready: true,
  },
];

type ProfileLike = {
  is_pilot_user?: unknown;
  feature_overrides?: unknown;
} | null | undefined;

/**
 * Sjekker om en bruker har tilgang til en gitt pilot-funksjon.
 * Krever både at brukeren er pilot (`is_pilot_user === true`)
 * OG at funksjonen er aktivert i `feature_overrides`.
 */
export function isPilotFeatureEnabled(
  profile: ProfileLike,
  featureKey: PilotFeatureKey | string
): boolean {
  const isPilot = typeof profile?.is_pilot_user === 'boolean'
    ? profile.is_pilot_user
    : false;

  if (!isPilot) return false;

  const overrides = profile?.feature_overrides;
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    return false;
  }

  const value = (overrides as Record<string, unknown>)[featureKey];
  return value === true;
}

/**
 * Returnerer en brukers pilot-tilgangsoversikt.
 */
export function getPilotAccess(profile: ProfileLike) {
  const isPilot = typeof profile?.is_pilot_user === 'boolean'
    ? profile.is_pilot_user
    : false;

  const enabledFeatures: PilotFeatureKey[] = [];
  if (isPilot) {
    for (const feature of PILOT_FEATURES) {
      if (isPilotFeatureEnabled(profile, feature.key)) {
        enabledFeatures.push(feature.key);
      }
    }
  }

  return {
    isPilot,
    features: enabledFeatures,
  };
}

/**
 * Returnerer alle tilgjengelige pilot-funksjoner.
 */
export function listPilotFeatures(): PilotFeature[] {
  return PILOT_FEATURES.filter((f) => f.ready);
}
