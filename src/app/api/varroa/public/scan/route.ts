import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getDetector, DetectorError } from "@/lib/vision";
import { validateVarroaImageServer } from "@/lib/varroa/serverValidation";

export const dynamic = "force-dynamic";

// ── Rate limiting (1 skanning per minutt per IP) ──────────────────────────
//
// Self-hostet single-instance, så in-memory Map holder. IP hentes fra
// x-forwarded-for (vi står bak Nginx/Trafik).
const RATE_LIMIT_MS = 60 * 1000; // 1 minutt
const rateLimitMap = new Map<string, number>(); // ip -> timestamp

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    // Første IP er klientens (resten er proxyser).
    return forwarded.split(",")[0]!.trim();
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const last = rateLimitMap.get(ip);
  if (last && now - last < RATE_LIMIT_MS) {
    const retryAfter = Math.ceil((RATE_LIMIT_MS - (now - last)) / 1000);
    return { allowed: false, retryAfter };
  }
  rateLimitMap.set(ip, now);
  // Rydd opp i gamle entries for å unngå minnelek.
  for (const [k, v] of rateLimitMap) {
    if (now - v > RATE_LIMIT_MS) rateLimitMap.delete(k);
  }
  return { allowed: true, retryAfter: 0 };
}

// ── Hovedrute ─────────────────────────────────────────────────────────────

/**
 * POST /api/varroa/public/scan
 *
 * Offentlig (uten innlogging) skanning av bunnbrett-bilde.
 *
 * Flow:
 *   1. Rate-limit: 1 skanning per minutt per IP.
 *   2. Server-side bildevalidering (størrelse, skarphet, jevnhet).
 *   3. Last opp til varroa-public-images bucket (service-role).
 *   4. Kjør Roboflow-analyse.
 *   5. Lagre innsendingen i varroa_submissions (owner_id = NULL).
 *   6. Returner resultat.
 *
 * Body: multipart/form-data med feltet `file` (bilde).
 *
 * Response (200):
 *   { count, countLow, countHigh, boxes, modelVersion, qualityScore, imageUrl }
 *
 * Response (400): bildet avvist (validering).
 * Response (429): for mange forespørsler (rate-limit).
 * Response (5xx): Roboflow-feil.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Vennligst vent ${rl.retryAfter} sekund før neste skanning. Husk: nytt bunnbrett, nytt bilde.`,
        retryAfter: rl.retryAfter,
      },
      { status: 429 },
    );
  }

  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.startsWith("multipart/form-data")) {
      return NextResponse.json(
        { error: "Forventet multipart/form-data med et bilde." },
        { status: 400 },
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Mangler bilde. Last opp et bilde av et bunnbrett." },
        { status: 400 },
      );
    }

    // Sjekk filtype.
    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      return NextResponse.json(
        { error: "Kun JPG, PNG eller WEBP er tillatt." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // 2. Server-side validering (blur, størrelse, jevnhet).
    const validation = await validateVarroaImageServer(buffer);
    if (!validation.pass) {
      return NextResponse.json(
        { error: validation.message, code: "image_rejected" },
        { status: 400 },
      );
    }
    const { width: imageWidth, height: imageHeight } = validation;

    // 3. Last opp til varroa-public-images bucket (service-role).
    const admin = await createAdminClient();
    const ext = file.type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
    const filename = `public/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

    const { error: uploadErr } = await admin.storage
      .from("varroa-public-images")
      .upload(filename, buffer, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadErr) {
      console.error("varroa public upload feil:", uploadErr);
      return NextResponse.json(
        { error: "Kunne ikke laste opp bildet. Prøv igjen." },
        { status: 500 },
      );
    }

    const {
      data: { publicUrl },
    } = admin.storage.from("varroa-public-images").getPublicUrl(filename);

    // 4. Roboflow-analyse.
    let detection;
    try {
      detection = await getDetector().analyze(publicUrl);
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

    // 5. Lagre innsendingen (owner_id = NULL = offentlig).
    const boxes = detection.boxes || [];
    const qualityScore =
      boxes.length === 0
        ? 0.1
        : Math.round(
            (boxes.reduce((acc, b) => acc + b.confidence, 0) / boxes.length) * 1000,
          ) / 1000;

    const { error: insertErr } = await admin.from("varroa_submissions").insert({
      owner_id: null,
      image_url: publicUrl,
      image_path: filename,
      status: "new",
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
    });

    if (insertErr) {
      console.error("varroa public insert feil:", insertErr);
      // Ikke returner 500 — analysen var vellykket, bare lagringen feilet.
      // Brukeren får fortsatt resultatet.
    }

    return NextResponse.json(
      {
        count: detection.count,
        countLow: detection.countLow,
        countHigh: detection.countHigh,
        boxes,
        modelVersion: detection.modelVersion,
        qualityScore,
        imageUrl: publicUrl,
      },
      { status: 200 },
    );
  } catch (err) {
    console.error("varroa public scan uventet feil:", err);
    return NextResponse.json(
      { error: "Uventet feil ved skanning. Prøv igjen senere." },
      { status: 500 },
    );
  }
}
