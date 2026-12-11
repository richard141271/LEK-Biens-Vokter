import { NextRequest, NextResponse } from "next/server";
import { getDetector, DetectorError } from "@/lib/vision";
import { createAdminClient } from "@/utils/supabase/admin";

/**
 * Vision analyze API — bruker den utbyttbare Detector-motoren.
 *
 * Flyt:
 *   1. Motta bildefil (multipart/form-data, felt "image").
 *   2. Last opp til offentlig storage-bøtte → få en offentlig https-URL.
 *   3. Gi URL-en til motoren (Roboflow Workflow henter bildet selv).
 *   4. Returner tellingen + boksene.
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
      return NextResponse.json({ error: "Mangler bilde" }, { status: 400 });
    }

    // 1) Last opp til offentlig bøtte og lag en https-URL Roboflow kan hente.
    const admin = createAdminClient();
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `vision/${crypto.randomUUID()}.${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await admin.storage
      .from("inspection-images")
      .upload(path, bytes, {
        contentType: file.type || "image/jpeg",
        upsert: false,
      });

    if (uploadError) {
      console.error("Opplasting til storage feilet:", uploadError);
      throw uploadError;
    }

    const { data: pub } = admin.storage
      .from("inspection-images")
      .getPublicUrl(path);
    const imageUrl = pub.publicUrl;

    // 2) Kjør motoren med den offentlige URL-en.
    const result = await getDetector().analyze(imageUrl);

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
      { error: "Analysen feilet, prøv igjen senere", reason: "internal" },
      { status: 500 },
    );
  }
}
