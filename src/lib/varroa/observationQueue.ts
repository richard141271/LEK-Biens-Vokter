/**
 * LEK-VarroaScan™ — kø for ventende varroa-observasjoner.
 *
 * Når en observasjon ikke kan skrives til databasen (nettverksfeil,
 * manglende RPC, etc.), lagres den her i localStorage slik at den
 * kan prøves igjen senere. Ingen observasjon forsvinner stille.
 *
 * Ren TypeScript, ingen React-avhengighet.
 */

import type { VarroaObservationInput } from "./types";

const QUEUE_KEY = "lek_varroa_pending_observations";

export type PendingObservationErrorType =
  | "rpc_not_found"
  | "network"
  | "error";

export type PendingObservation = {
  id: string;
  input: VarroaObservationInput;
  queuedAt: string;
  errorType: PendingObservationErrorType;
};

function isBrowser(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

/**
 * Legg en observasjon i køen for senere forsøk.
 */
export function queuePendingObservation(
  input: VarroaObservationInput,
  errorType: PendingObservationErrorType,
): string {
  if (!isBrowser()) return "";
  try {
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `obs_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const existing = getPendingObservations();
    existing.push({
      id,
      input,
      queuedAt: new Date().toISOString(),
      errorType,
    });
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(existing));
    return id;
  } catch (e) {
    console.error("[varroa] failed to queue observation:", e);
    return "";
  }
}

/**
 * Hent alle ventende observasjoner.
 */
export function getPendingObservations(): PendingObservation[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Fjern én observasjon fra køen (etter vellykket replay).
 */
export function removePendingObservation(id: string): void {
  if (!isBrowser()) return;
  try {
    const existing = getPendingObservations().filter((p) => p.id !== id);
    if (existing.length === 0) {
      window.localStorage.removeItem(QUEUE_KEY);
    } else {
      window.localStorage.setItem(QUEUE_KEY, JSON.stringify(existing));
    }
  } catch (e) {
    console.error("[varroa] failed to remove pending observation:", e);
  }
}

/**
 * Tøm hele køen (bruk med omhu).
 */
export function clearPendingObservations(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(QUEUE_KEY);
}

/**
 * Prøv å skrive alle ventende observasjoner til databasen.
 * Vellykste fjernes fra køen; feilende gjenstår.
 *
 * @param supabase - en Supabase-klient
 * @returns antall vellykkede og feilende observasjoner
 */
export async function replayPendingObservations(
  supabase: any,
): Promise<{ replayed: number; failed: number }> {
  const pending = getPendingObservations();
  if (pending.length === 0) return { replayed: 0, failed: 0 };

  // Dynamisk import for å unngå sirkulær avhengighet.
  const { recordVarroaObservation } = await import("./observationRecorder");

  let replayed = 0;
  let failed = 0;

  for (const item of pending) {
    try {
      await recordVarroaObservation(supabase, item.input);
      removePendingObservation(item.id);
      replayed++;
    } catch (e) {
      console.error("[varroa] replay failed for", item.id, e);
      failed++;
    }
  }

  return { replayed, failed };
}
