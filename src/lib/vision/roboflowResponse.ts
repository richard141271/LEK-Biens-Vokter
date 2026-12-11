import type { BoundingBox } from "./types";

// ────────────────────────────────────────────────────────────────────────────
// Roboflow Workflow API (Torgeirs tilnærming — nyere, mer fleksibel)
// ────────────────────────────────────────────────────────────────────────────

// Ett funn slik Workflowen sender det. x og y er MIDTEN av boksen, i piksler.
export type WorkflowPrediction = {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  class?: string;
};

export type WorkflowResponse = {
  outputs?: { predictions?: { predictions?: WorkflowPrediction[] } }[];
};

export function getWorkflowPredictions(
  data: WorkflowResponse,
): WorkflowPrediction[] | null {
  const funn = data.outputs?.[0]?.predictions?.predictions;
  if (!Array.isArray(funn)) return null;
  // Workflowen kan returnere flere klasser — vi vil kun "varroa".
  return funn.filter((p) => !p.class || p.class === "varroa");
}

// Roboflow oppgir midten av boksen. Vi bruker øvre venstre hjørne.
export function workflowToBox(p: WorkflowPrediction): BoundingBox {
  return {
    x: p.x - p.width / 2,
    y: p.y - p.height / 2,
    width: p.width,
    height: p.height,
    confidence: p.confidence,
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Roboflow Direct Inference API (vår eksisterende tilnærming)
// https://detect.roboflow.com/{model}/{version}
// ────────────────────────────────────────────────────────────────────────────

export type DirectPrediction = {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  class?: string;
};

export type DirectResponse = {
  predictions?: DirectPrediction[];
};

export function getDirectPredictions(
  data: DirectResponse,
): DirectPrediction[] | null {
  return Array.isArray(data?.predictions) ? data.predictions : null;
}

export function directToBox(p: DirectPrediction): BoundingBox {
  return {
    x: p.x - p.width / 2,
    y: p.y - p.height / 2,
    width: p.width,
    height: p.height,
    confidence: p.confidence,
  };
}
