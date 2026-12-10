import { NextRequest, NextResponse } from "next/server";
import { getDetector, DetectorError } from "@/lib/vision";

/**
 * Vision analyze API — bruker den utbyttbare Detector-motoren.
 *
 * POST multipart/form-data med feltet "image" (File).
 *
 * Respons (200):
 *   { count, countLow, countHigh, boxes: [{x,y,width,height,confidence}], modelVersion }
 *
 * Feil:
 *   400 — mangler bilde
 *   500 — ikke konfigurert (mangler API-nøkkel)
 *   502 — Roboflow svarte med uventet format
 *   503 — Roboflow utilgjengelig / time-out / kvote tom
 */
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("image");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Mangler bilde" },
        { status: 400 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await getDetector().analyze(bytes);

    // Birøkteren får bare estimatet + boksene.
    return NextResponse.json(result);
  } catch (error) {
    console.error("Vision analyse feilet:", error);

    if (error instanceof DetectorError) {
      const status =
        error.reason === "not_configured"
          ? 500
          : error.reason === "unavailable"
            ? 503
            : 502;
      return NextResponse.json(
        { error: "Analysen feilet, prøv igjen senere", reason: error.reason },
        { status },
      );
    }

    return NextResponse.json(
      { error: "Analysen feilet, prøv igjen senere" },
      { status: 500 },
    );
  }
}
