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
 *
 * Sannhetskilde for hvilke pilot-funksjoner som finnes:
 * `TOOLBOX_TOOLS` i `src/lib/toolbox.ts` (status 'pilot' eller 'planned').
 * Her genereres `PILOT_FEATURES` automatisk fra toolbox, så nye
 * pilot-funksjoner dukker opp overalt (innstillinger, admin, låsskjerm)
 * uten å måtte oppdateres manuelt.
 */

import { TOOLBOX_TOOLS } from './toolbox';

export type PilotFeatureKey = string;

export type PilotFeature = {
  key: PilotFeatureKey;
  label: string;
  description: string;
  /** Om funksjonen er klar for pilot-testing (pilot) eller ikke (planned) */
  ready: boolean;
};

/**
 * Canonical liste over pilot-funksjoner — genereres automatisk fra
 * toolbox. Inkluderer både 'pilot' (klare) og 'planned' (ikke ferdige)
 * slik at admin kan gi tilgang til alt.
 *
 * Feature-nøkkel = `pilotFeatureKey` hvis satt, ellers verktøyets `id`.
 */
export const PILOT_FEATURES: PilotFeature[] = TOOLBOX_TOOLS
  .filter((t) => t.status === 'pilot' || t.status === 'planned')
  .map((t) => ({
    key: t.pilotFeatureKey || t.id,
    label: t.name,
    description: t.description,
    ready: t.status === 'pilot',
  }));

type ProfileLike = {
  is_pilot_user?: unknown;
  feature_overrides?: unknown;
  role?: unknown;
} | null | undefined;

/**
 * Sjekker om en bruker har tilgang til en gitt pilot-funksjon.
 *
 * Regler:
 * - Admin har alltid tilgang til alle pilot-funksjoner (for testing og tilrettelegging).
 * - Vanlige brukere må både være pilot (`is_pilot_user === true`)
 *   OG ha funksjonen aktivert i `feature_overrides`.
 */
export function isPilotFeatureEnabled(
  profile: ProfileLike,
  featureKey: PilotFeatureKey | string
): boolean {
  // Admin har alltid tilgang til alle pilot-funksjoner
  if (profile?.role === 'admin') return true;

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
 * Admin regnes som pilot med tilgang til alle funksjoner.
 */
export function getPilotAccess(profile: ProfileLike) {
  const isAdmin = profile?.role === 'admin';
  const isPilot = isAdmin || (
    typeof profile?.is_pilot_user === 'boolean'
      ? profile.is_pilot_user
      : false
  );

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
 * Returnerer alle pilot-funksjoner (både klare og under utvikling).
 * Bruk `ready`-feltet for å skille dem.
 */
export function listPilotFeatures(): PilotFeature[] {
  return PILOT_FEATURES;
}
