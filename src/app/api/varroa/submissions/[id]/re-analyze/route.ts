import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getUserRole } from "@/lib/access";
import { getDetector, DetectorError } from "@/lib/vision";

export const dynamic = "force-dynamic";

/**
 * POST /api/varroa/submissions/[id]/re-analyze
 *
 * Kjører AI-analysen på nytt på bildet for en eksisterende innsending.
 * Brukes for å verifisere om en nyere modell gir bedre resultat,
 * eller for digital kontroll av adminens merkinger.
 *
 * Response:
 *   { count, countLow, countHigh, boxes, modelVersion, qualityScore,
 *     manualCount, diff: { addedByAdmin, missedByAi, removedByAdmin } }
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Ikke logget inn" }, { status: 401 });
  }

  const adminClient = await createAdminClient();
  const role = await getUserRole(adminClient, user.id);
  if (role !== "admin") {
    return NextResponse.json({ error: "Krever admin" }, { status: 403 });
  }

  const { data: submission, error } = await adminClient
    .from("varroa_submissions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: "Kunne ikke hente" }, { status: 500 });
  if (!submission) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });

  // Kjør AI på nytt.
  let detection;
  try {
    detection = await getDetector().analyze(submission.image_url);
  } catch (err) {
    if (err instanceof DetectorError) {
      const status = err.reason === "not_configured" ? 500 : err.reason === "unavailable" ? 503 : 502;
      return NextResponse.json({ error: "Analysen feilet" }, { status });
    }
    throw err;
  }

  const newBoxes = detection.boxes || [];
  const qualityScore =
    newBoxes.length === 0
      ? 0.1
      : Math.round((newBoxes.reduce((a, b) => a + b.confidence, 0) / newBoxes.length) * 1000) / 1000;

  // Sammenlign med adminens merkinger (forskjellsmarkering).
  const manual = Array.isArray(submission.manual_annotations) ? submission.manual_annotations : [];
  const manualCount = manual.length;

  // Enkel forskjell-beregning: teller bokser utenfor en IoU-terskel.
  const iou = (a: any, b: any) => {
    const ax1 = a.x, ay1 = a.y, ax2 = a.x + a.width, ay2 = a.y + a.height;
    const bx1 = b.x, by1 = b.y, bx2 = b.x + b.width, by2 = b.y + b.height;
    const interX = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1));
    const interY = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
    const inter = interX * interY;
    const areaA = a.width * a.height;
    const areaB = b.width * b.height;
    return inter / (areaA + areaB - inter);
  };

  const IOU_THRESHOLD = 0.3;
  const matchedManual = new Set<number>();
  const matchedAi = new Set<number>();

  for (let i = 0; i < manual.length; i++) {
    for (let j = 0; j < newBoxes.length; j++) {
      if (matchedAi.has(j)) continue;
      if (iou(manual[i], newBoxes[j]) >= IOU_THRESHOLD) {
        matchedManual.add(i);
        matchedAi.add(j);
        break;
      }
    }
  }

  const diff = {
    addedByAdmin: manual.length - matchedManual.size, // admin merket, AI ikke
    missedByAi: newBoxes.length - matchedAi.size, // AI merket, admin ikke (falsk positiv eller admin glemte)
    removedByAdmin: newBoxes.length - matchedAi.size, // AI merket, admin fjernet
  };

  return NextResponse.json(
    {
      count: detection.count,
      countLow: detection.countLow,
      countHigh: detection.countHigh,
      boxes: newBoxes,
      modelVersion: detection.modelVersion,
      qualityScore,
      manualCount,
      diff,
    },
    { status: 200 },
  );
}
