import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getDetector, DetectorError } from "@/lib/vision";
import sharp from "sharp";

export const dynamic = "force-dynamic";

/**
 * POST /api/varroa/submit
 *
 * Sender et bunnbrett-bilde til LEK-VarroaScan™ for analyse.
 * Bildet skal være lastet opp til Storage FØR dette kallet
 * (offentlig https-URL). Alle innsendinger lagres — også dårlige
 * bilder (som 'ignored') slik at vi har statistikk over bildekvalitet.
 *
 * Body (JSON):
 *   { imageUrl: string, imagePath: string }
 *
 * Response (201):
 *   {
 *     submissionId,
 *     count, countLow, countHigh,
 *     boxes: [{x,y,width,height,confidence}],
 *     modelVersion,
 *     qualityScore,
 *     status   ('new' | 'ignored')
 *   }
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Ikke logget inn" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";
    const imagePath = typeof body?.imagePath === "string" ? body.imagePath.trim() : "";

    if (!imageUrl || !imagePath) {
      return NextResponse.json(
        { error: "Mangler imageUrl eller imagePath" },
        { status: 400 },
      );
    }

    if (!/^https:\/\//i.test(imageUrl)) {
      return NextResponse.json(
        { error: "Bilde-URL må være en offentlig https-URL" },
        { status: 400 },
      );
    }

    // Kjør AI-analysen via Workflows-motoren (samme som per-kube).
    let detection;
    try {
      detection = await getDetector().analyze(imageUrl);
    } catch (err) {
      if (err instanceof DetectorError) {
        const status =
          err.reason === "not_configured" ? 500 : err.reason === "unavailable" ? 503 : 502;
        return NextResponse.json(
          { error: "Analysen feilet, prøv igjen senere", reason: err.reason },
          { status },
        );
      }
      throw err;
    }

    // Beregn kvalitets-score (0–1) fra gjennomsnittlig konfidens.
    // Dårlige bilder gir få eller ingen sikre deteksjoner.
    const boxes = detection.boxes || [];
    const qualityScore =
      boxes.length === 0
        ? 0.1
        : Math.round(
            (boxes.reduce((acc, b) => acc + b.confidence, 0) / boxes.length) * 1000,
          ) / 1000;

    // Hent bildedimensjoner (trengs for korrekt VOC-XML ved eksport til Roboflow).
    let imageWidth: number | null = null;
    let imageHeight: number | null = null;
    try {
      const imgRes = await fetch(imageUrl);
      if (imgRes.ok) {
        const imgBuf = Buffer.from(await imgRes.arrayBuffer());
        const meta = await sharp(imgBuf).metadata();
        imageWidth = meta.width ?? null;
        imageHeight = meta.height ?? null;
      }
    } catch {
      // Dimensjoner kan også fylles ut senere ved eksport (fallback).
    }

    // Hvis ingen deteksjoner i det hele tatt, kan det være et rent brett
    // ELLER et dårlig bilde. Vi lagrer det som 'new' og lar avgjørelsen
    // ligge til admin (som ser bildet). Kvalitets-scoren sier ifra.
    const status = "new";

    // Lagre innsendingen i DB.
    const admin = await createAdminClient();
    const { data: inserted, error: insertErr } = await admin
      .from("varroa_submissions")
      .insert({
        owner_id: user.id,
        image_url: imageUrl,
        image_path: imagePath,
        status,
        ai_mite_count: detection.count,
        ai_annotations: boxes.map((b) => ({
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          confidence: b.confidence,
        })),
        manual_annotations: [],
        model_version: detection.modelVersion,
        quality_score: qualityScore,
        image_width: imageWidth,
        image_height: imageHeight,
      })
      .select("id")
      .single();

    if (insertErr) {
      console.error("varroa submit insert feil:", insertErr);
      return NextResponse.json(
        { error: "Kunne ikke lagre innsendingen" },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        submissionId: inserted.id,
        count: detection.count,
        countLow: detection.countLow,
        countHigh: detection.countHigh,
        boxes,
        modelVersion: detection.modelVersion,
        qualityScore,
        status,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("varroa submit uventet feil:", err);
    return NextResponse.json(
      { error: "Uventet feil ved innsending" },
      { status: 500 },
    );
  }
}
