/**
 * LEK-VarroaScan™ — skrive observasjon til hoveddatabasen.
 *
 * Ren TypeScript, ingen React-avhengighet. Tar en Supabase-klient
 * som parameter (dependency injection), slik at den kan testes
 * og brukes både på klient og server.
 *
 * Bruker RPC-en `record_varroa_observation` fra migrasjon 94, som
 * skriver både `domain_events`-hendelse og `varroa_observations`-rad
 * med full kube-kontekst (bigård, geo, uke, kube-tilstand, behandling).
 *
 * Viktig: denne funksjonen kaster typede feil i stedet for å returnere
 * null stille. Kalderen må håndtere feilene (f.eks. legge i kø og
 * varsle bruker). Se `observationQueue.ts`.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { VarroaObservationInput } from "./types";

/**
 * Resultat fra en vellykket observasjonsskriving.
 * RPC-en returnerer kun observasjonens UUID.
 */
export type ObservationRecordResult = {
  observationId: string;
};

/**
 * Kastes når RPC-en `record_varroa_observation` ikke finnes i databasen.
 * Dette betyr vanligvis at migrasjon 94 ikke er kjørt.
 */
export class VarroaRpcNotFoundError extends Error {
  constructor(message?: string) {
    super(
      message ??
        "Varroa observation RPC not found — migration 94 may not be applied.",
    );
    this.name = "VarroaRpcNotFoundError";
  }
}

/**
 * Kastes ved nettverksfeil (ingen forbindelse, timeout etc.).
 * Observasjonen kan prøves igjen senere.
 */
export class VarroaNetworkError extends Error {
  constructor(message?: string) {
    super(message ?? "Network error while recording varroa observation.");
    this.name = "VarroaNetworkError";
  }
}

/**
 * Kastes ved andre feil som ikke kan prøves på nytt uten endring.
 */
export class VarroaObservationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VarroaObservationError";
  }
}

function isRpcNotFound(error: any): boolean {
  const code = String(error?.code ?? "");
  const msg = String(error?.message ?? "").toLowerCase();
  // PGRST202 = function not found (PostgREST); 42883 = undefined_function
  if (code === "PGRST202" || code === "42883") return true;
  return (
    msg.includes("function") &&
    (msg.includes("does not exist") || msg.includes("not exist"))
  );
}

function isNetworkError(error: any): boolean {
  const code = String(error?.code ?? "");
  const msg = String(error?.message ?? "").toLowerCase();
  if (code === "FETCH_ERROR" || code === "NETWORK_ERROR") return true;
  return (
    msg.includes("network") ||
    msg.includes("fetch") ||
    msg.includes("timeout") ||
    msg.includes("connection") ||
    msg.includes("failed to fetch")
  );
}

/**
 * Registrerer en varroa-observasjon i hoveddatabasen.
 *
 * Mapper `VarroaObservationInput` til parameterne til RPC-en
 * `record_varroa_observation` (snake_case som i SQL).
 *
 * @param supabase - en Supabase-klient (klient- eller server-side)
 * @param input - observasjonsdata med full kube-kontekst
 * @returns id på opprettet observasjonsrad
 * @throws {VarroaRpcNotFoundError} hvis RPC ikke finnes (migrasjon 94 mangler)
 * @throws {VarroaNetworkError} ved nettverksfeil (kan prøves igjen)
 * @throws {VarroaObservationError} ved andre feil
 */
export async function recordVarroaObservation(
  supabase: SupabaseClient,
  input: VarroaObservationInput,
): Promise<ObservationRecordResult> {
  const params = {
    p_hive_id: input.hiveId,
    p_apiary_id: input.apiaryId,
    p_owner_id: input.ownerId,
    p_observed_by: input.observedBy,
    p_method: input.method,
    p_mite_count: input.miteCount,
    p_mite_count_manual: input.miteCountManual ?? null,
    p_confidence: input.confidence ?? null,
    p_bees_estimate: input.beesEstimate ?? null,
    p_brood_frames: input.broodFrames ?? null,
    p_hive_state_snapshot: input.hiveStateSnapshot ?? null,
    p_treatment_context: input.treatmentContext ?? null,
    p_observed_at: input.observedAt ?? new Date().toISOString(),
    p_images: input.images ?? null,
    p_board_inserted_at: input.boardInsertedAt ?? null,
    p_exposure_duration_h: input.exposureDurationHours ?? null,
    p_case_id: input.caseId ?? null,
  };

  const { data, error } = await supabase.rpc(
    "record_varroa_observation",
    params,
  );

  if (error) {
    if (isRpcNotFound(error)) {
      throw new VarroaRpcNotFoundError();
    }
    if (isNetworkError(error)) {
      throw new VarroaNetworkError();
    }
    throw new VarroaObservationError(
      `Failed to record varroa observation: ${error.message}`,
    );
  }

  // RPC-en returnerer observasjonens UUID (ikke et objekt).
  const observationId = String(data ?? "").trim();
  if (!observationId) {
    throw new VarroaObservationError(
      "record_varroa_observation returned an empty observation id.",
    );
  }

  return { observationId };
}
