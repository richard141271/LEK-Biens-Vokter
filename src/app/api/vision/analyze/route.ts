import { NextRequest, NextResponse } from "next/server";
import { getDetector, DetectorError } from "@/lib/vision";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import sharp from "sharp";

/**
 * Vision analyze API — bruker den utbyttbare Detector-motoren.
 *
 * Flyt (rask):
 *   1. Motta en JSON-body med `imageUrl` (offentlig https-URL).
 *      Bildet er allerede lastet opp direkte til Supabase Storage av
 *      nettleseren — slik unngår vi å sende flere MB gjennom Vercel.
 *   2. Gi URL-en til motoren (Roboflow Workflow henter bildet selv).
 *   3. Returner tellingen + boksene.
 *
 * Hvis `imagePath` også sendes med (f.eks. fra kube-inspeksjon), lagres
 * resultatet i `varroa_submissions` slik at det blir synlig i admin.
 * (Frittstående varroa-skann bruker i stedet /api/varroa/submit.)
 *
 * Bakoverkompatibilitet: aksepterer også multipart/form-data med feltet
 * `image` (fil), laster den opp til storage og henter URL — i tilfelle
 * noen gamle klienter kaller på denne måten.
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
    const contentType = req.headers.get("content-type") || "";

    let imageUrl: string | null = null;
    let imagePath: string | null = null;

    if (contentType.includes("application/json")) {
      // Ny flyt: nettleseren har allerede lastet opp bildet til Storage
      // og sender kun den offentlige URL-en.
      const body = await req.json().catch(() => ({}));
      imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";
      imagePath = typeof body?.imagePath === "string" ? body.imagePath.trim() : "";
    } else if (contentType.includes("multipart/form-data")) {
      // Bakoverkompatibel: klienten sender filen, vi laster den opp.
      const form = await req.formData();
      const file = form.get("image");
      if (file instanceof File) {
        const { createAdminClient } = await import("@/utils/supabase/admin");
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
        if (uploadError) throw uploadError;
        const { data: pub } = admin.storage
          .from("inspection-images")
          .getPublicUrl(path);
        imageUrl = pub.publicUrl;
        imagePath = path;
      }
    }

    if (!imageUrl) {
      return NextResponse.json(
        { error: "Mangler bilde (imageUrl i JSON, eller image i form-data)", reason: "bad_request" },
        { status: 400 },
      );
    }

    // Roboflow krever en offentlig https-URL — ikke en intern/docker-URL.
    if (!/^https:\/\//i.test(imageUrl)) {
      return NextResponse.json(
        { error: "Bilde-URL må være en offentlig https-URL.", reason: "bad_request" },
        { status: 400 },
      );
    }

    // Kjør motoren med URL-en.
    const result = await getDetector().analyze(imageUrl);

    // Hvis imagePath er oppgitt, lagre innsendingen til varroa_submissions
    // slik at admin kan kvalitetsikre den. Dette er viktig: kube-inspeksjons-
    // flyten kaller /api/vision/analyze (ikke /api/varroa/submit), så uten
    // dette steget ville ikke disse skanningene noen gang dukket opp i admin.
    if (imagePath) {
      try {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        const boxes = result.boxes || [];
        const qualityScore =
          boxes.length === 0
            ? 0.1
            : Math.round(
                (boxes.reduce((acc, b) => acc + b.confidence, 0) / boxes.length) * 1000,
              ) / 1000;

        // Hent bildedimensjoner for korrekt VOC-XML ved eksport til Roboflow.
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
          // Fallback: dimensjoner fylles ut ved eksport.
        }

        const admin = await createAdminClient();
        await admin
          .from("varroa_submissions")
          .insert({
            owner_id: user?.id ?? null,
            image_url: imageUrl,
            image_path: imagePath,
            status: "new",
            ai_mite_count: result.count,
            ai_annotations: boxes.map((b) => ({
              x: b.x,
              y: b.y,
              width: b.width,
              height: b.height,
              confidence: b.confidence,
            })),
            manual_annotations: [],
            model_version: result.modelVersion,
            quality_score: qualityScore,
            image_width: imageWidth,
            image_height: imageHeight,
          })
          .select("id")
          .single();
      } catch (saveErr) {
        // Ikke krasj svar til klienten hvis lagringen feiler — resultatet
        // er fortsatt gyldig. Logg det slik at det kan etterfølges.
        console.error("vision/analyze: kunne ikke lagre varroa-innsending:", saveErr);
      }
    }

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
