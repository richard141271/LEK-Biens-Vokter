import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getUserRole } from "@/lib/access";
import {
  extractEmbedding,
  getReferenceEmbeddings,
  invalidateReferenceCache,
} from "@/lib/varroa/bbClassifier";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Ikke logget inn" }, { status: 401 }) };
  }
  const adminClient = await createAdminClient();
  const role = await getUserRole(adminClient, user.id);
  if (role !== "admin") {
    return { error: NextResponse.json({ error: "Krever admin" }, { status: 403 }) };
  }
  return { user, adminClient };
}

/**
 * Bestemmer hvilken storage-bucket et bilde ligger i, basert på image_path.
 *
 * image_path-prefix → bucket:
 *   - public/...        → varroa-public-images  (offentlig skanning)
 *   - vision/...        → inspection-images      (kube-inspeksjon)
 *   - {uuid}/...        → varroa-training-images (frittstående skanning)
 *   - varroa-demo-*.jpg → (statisk fil, ingen bucket)
 */
function getBucketForImagePath(imagePath: string): string | null {
  if (/^varroa-demo-\d+\.jpg$/.test(imagePath)) return null;
  if (imagePath.startsWith("public/")) return "varroa-public-images";
  if (imagePath.startsWith("vision/")) return "inspection-images";
  return "varroa-training-images";
}

/**
 * Bygger en korrekt, miljø-spesifikk URL for en referanse.
 *
 * Vi bruker gjeldende miljøs SUPABASE_URL slik at URL-en alltid er korrekt,
 * selv om referansen ble opprettet i et annet miljø (f.eks. kopiert fra
 * staging til prod).
 */
function buildReferenceUrl(imagePath: string): string {
  // Demo-bilder er statiske filer som følger med appen.
  if (/^varroa-demo-\d+\.jpg$/.test(imagePath)) {
    return `/varroa-samples/${imagePath}`;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return imagePath;

  const bucket = getBucketForImagePath(imagePath);
  if (!bucket) return imagePath;
  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${imagePath}`;
}

/**
 * GET /api/varroa/references
 *
 * Lister alle bunnbrett-referanser (admin-only).
 */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { adminClient } = auth;
  const { data, error } = await adminClient
    .from("bottom_board_references")
    .select("id, image_path, image_url, source_submission_id, created_by, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Kunne ikke hente referanser" }, { status: 500 });
  }

  // Rekonstruer image_url for gjeldende miljø (unngår hardkodede staging-URL-er).
  const references = (data || []).map((r) => ({
    ...r,
    image_url: buildReferenceUrl(r.image_path),
  }));

  return NextResponse.json({ references }, { status: 200 });
}

/**
 * POST /api/varroa/references
 *
 * Legger til en ny bunnbrett-referanse.
 *
 * Body: { submissionId: string }
 *   - Henter bildet fra varroa_submissions, trekker ut embedding via CLIP,
 *     og lagrer den i bottom_board_references.
 *
 * Eller: { imagePath: string, imageUrl: string }
 *   - Legger til et bilde direkte fra storage (f.eks. en offentlig skanning).
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { user, adminClient } = auth;
  const body = await req.json();

  let imagePath: string;
  let imageUrl: string;
  let sourceSubmissionId: string | null = null;

  if (body.submissionId) {
    // Hent bilde-info fra varroa_submissions.
    const { data: sub, error: subErr } = await adminClient
      .from("varroa_submissions")
      .select("image_path, image_url")
      .eq("id", body.submissionId)
      .single();

    if (subErr || !sub) {
      return NextResponse.json({ error: "Innsending ikke funnet" }, { status: 404 });
    }
    imagePath = sub.image_path;
    imageUrl = sub.image_url;
    sourceSubmissionId = body.submissionId;
  } else if (body.imagePath && body.imageUrl) {
    imagePath = body.imagePath;
    imageUrl = body.imageUrl;
  } else {
    return NextResponse.json(
      { error: "Mangler submissionId eller imagePath/imageUrl" },
      { status: 400 },
    );
  }

  // Last ned bildet fra storage.
  // Bucket bestemmes av image_path-prefix (se getBucketForImagePath).
  const bucket = getBucketForImagePath(imagePath);
  if (!bucket) {
    return NextResponse.json({ error: "Kan ikke bruke dette bildet som referanse" }, { status: 400 });
  }

  const { data: fileData, error: dlErr } = await adminClient.storage
    .from(bucket)
    .download(imagePath);

  if (dlErr || !fileData) {
    console.error("[references] Download failed", { bucket, imagePath, dlErr });
    return NextResponse.json({ error: "Kunne ikke laste ned bildet" }, { status: 500 });
  }

  const buffer = Buffer.from(await fileData.arrayBuffer());

  // Trekk ut embedding via CLIP.
  const embedding = await extractEmbedding(buffer);
  const embeddingArr = Array.from(embedding);

  // Lagre referansen.
  const { data: newRef, error: insertErr } = await adminClient
    .from("bottom_board_references")
    .insert({
      image_path: imagePath,
      image_url: imageUrl,
      embedding: embeddingArr,
      source_submission_id: sourceSubmissionId,
      created_by: user!.id,
    })
    .select("id, image_path, image_url, created_at")
    .single();

  if (insertErr) {
    // Ignorer duplicate (samme image_path).
    if (insertErr.code === "23505") {
      return NextResponse.json({ error: "Dette bildet er allerede en referanse" }, { status: 409 });
    }
    return NextResponse.json({ error: "Kunne ikke lagre referanse" }, { status: 500 });
  }

  // Tøm cache slik at nye referanser brukes umiddelbart.
  invalidateReferenceCache();

  return NextResponse.json({ reference: newRef }, { status: 201 });
}
