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
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { VarroaObservationInput } from "./types";

/**
 * Resultat fra en vellykket observasjonsskriving.
 */
export type ObservationRecordResult = {
  eventId: string;
  observationId: string;
  week: number;
  year: number;
};

/**
 * Registrerer en varroa-observasjon i hoveddatabasen.
 *
 * Mapper `VarroaObservationInput` til parameterne til RPC-en
 * `record_varroa_observation` (snake_case som i SQL).
 *
 * @param supabase - en Supabase-klient (klient-eller server-side)
 * @param input - observasjonsdata med full kube-kontekst
 * @returns id-er på opprettede rader, eller null hvis RPC ikke finnes
 */
export async function recordVarroaObservation(
  supabase: SupabaseClient,
  input: VarroaObservationInput,
): Promise<ObservationRecordResult | null> {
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
  };

  const { data, error } = await supabase.rpc(
    "record_varroa_observation",
    params,
  );

  if (error) {
    console.error("[varroa] record_varroa_observation failed:", error);
    // Hvis RPC-en ikke finnes (eks. migrasjon ikke kjørt), returner null
    // i stedet for å krasje hele inspeksjonslagringen.
    return null;
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    eventId: String(row?.event_id ?? ""),
    observationId: String(row?.observation_id ?? ""),
    week: Number(row?.iso_week ?? 0),
    year: Number(row?.iso_year ?? 0),
  };
}
