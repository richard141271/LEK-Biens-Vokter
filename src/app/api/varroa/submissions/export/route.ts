import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getUserRole } from "@/lib/access";
import sharp from "sharp";

export const dynamic = "force-dynamic";

const ROBOFLOW_API_BASE = "https://api.roboflow.com";

/**
 * Henter bildets faktiske dimensjoner.
 * Prioriterer lagrede verdier i DB (image_width/image_height).
 * Fallback: last ned bildet og les dimensjoner med sharp.
 *
 * Dette er kritisk for at VOC-XML-en får riktige dimensjoner — hvis
 * <width>/<height> i XML-en ikke matcher det faktiske bildet, skalerer
 * Roboflow koordinatene feil og alle bokser forskjøves.
 */
async function getImageDimensions(
  imageUrl: string,
  storedWidth: number | null | undefined,
  storedHeight: number | null | undefined,
): Promise<{ width: number; height: number }> {
  if (storedWidth && storedHeight && storedWidth > 0 && storedHeight > 0) {
    return { width: storedWidth, height: storedHeight };
  }
  // Fallback: hent dimensjoner fra bildet selv.
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`kunne ikke hente bilde for dimensjoner: ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(buffer).metadata();
  if (!meta.width || !meta.height) throw new Error("kunne ikke lese bildedimensjoner");
  return { width: meta.width, height: meta.height };
}

/**
 * Bygger en Pascal VOC XML-annotering fra vår boks-liste.
 * Roboflow støtter VOC-formatet direkte.
 */
function buildVocXml(options: {
  imageName: string;
  width: number;
  height: number;
  boxes: Array<{ x: number; y: number; width: number; height: number }>;
  label: string;
}): string {
  const objects = options.boxes
    .map((b) => {
      const xmin = Math.max(0, Math.round(b.x));
      const ymin = Math.max(0, Math.round(b.y));
      const xmax = Math.min(options.width, Math.round(b.x + b.width));
      const ymax = Math.min(options.height, Math.round(b.y + b.height));
      if (xmax <= xmin || ymax <= ymin) return "";
      return `  <object>
    <name>${options.label}</name>
    <pose>Unspecified</pose>
    <truncated>0</truncated>
    <difficult>0</difficult>
    <bndbox>
      <xmin>${xmin}</xmin>
      <ymin>${ymin}</ymin>
      <xmax>${xmax}</xmax>
      <ymax>${ymax}</ymax>
    </bndbox>
  </object>`;
    })
    .filter(Boolean)
    .join("\n");

  return `<annotation>
  <folder>varroa</folder>
  <filename>${options.imageName}</filename>
  <size>
    <width>${options.width}</width>
    <height>${options.height}</height>
    <depth>3</depth>
  </size>
  <segmented>0</segmented>
${objects}
</annotation>`;
}

/**
 * POST /api/varroa/submissions/export
 *
 * Eksporterer alle innsendinger med status 'ready_for_training' til Roboflow.
 *
 * Body (valgfritt): { ids?: string[] } — hvis gitt, eksporter kun disse.
 *
 * For hver innsending:
 *   1. Last opp bildet til Roboflow (via image URL, siden bucket er public).
 *      Bildet havner i Annotate -> Unassigned (batch "lek-biens-vokter"), IKKE rett
 *      i treningsdatasettet. Dette gir mulighet til å kvalitetsikre annoteringene
 *      før de tas i bruk.
 *   2. Bygg VOC-annotering fra manual_annotations (fallback: ai_annotations).
 *   3. Last opp annoteringen som utgangspunkt for merking.
 *   4. Oppdater status til 'sent_to_roboflow'.
 *
 * Response: { exported: number, failed: [{id, error}] }
 */
export async function POST(req: NextRequest) {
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

  const apiKey = process.env.ROBOFLOW_API_KEY || process.env.ROBOFLOW_INFERENCE_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ROBOFLOW_API_KEY/ROBOFLOW_INFERENCE_KEY mangler på server" },
      { status: 500 },
    );
  }

  const project = process.env.ROBOFLOW_PROJECT || "varroa-detection-sqgvi";
  const workspace = process.env.ROBOFLOW_WORKSPACE || "lek-vision-lab";
  const label = process.env.ROBOFLOW_LABEL || "varroa";
  // Bilder havner i Annotate -> Unassigned (ikke rett i datasettet) med denne batchen.
  const batchName = "lek-biens-vokter";

  const body = await req.json().catch(() => ({}));
  const ids: string[] | undefined = Array.isArray(body?.ids)
    ? body.ids.map((x: unknown) => String(x).trim()).filter(Boolean)
    : undefined;

  // Hent innsendinger som skal eksporteres.
  let query = adminClient
    .from("varroa_submissions")
    .select("*")
    .eq("status", "ready_for_training");

  if (ids && ids.length > 0) {
    query = query.in("id", ids);
  }

  const { data: submissions, error: fetchErr } = await query.order("created_at", { ascending: true });
  if (fetchErr) {
    return NextResponse.json({ error: "Kunne ikke hente innsendinger" }, { status: 500 });
  }

  if (!submissions || submissions.length === 0) {
    return NextResponse.json({ exported: 0, failed: [] }, { status: 200 });
  }

  const exported: string[] = [];
  const failed: Array<{ id: string; error: string }> = [];

  for (const sub of submissions) {
    try {
      // 1. Last opp bildet til Roboflow (via URL).
      //    Uten split=train havner bildet i Annotate -> Unassigned (batch "lek-biens-vokter"),
      //    ikke rett inn i treningsdatasettet.
      const imageName = sub.image_path.split("/").pop() || `${sub.id}.jpg`;
      const uploadUrl = `${ROBOFLOW_API_BASE}/dataset/${encodeURIComponent(
        project,
      )}/upload?api_key=${encodeURIComponent(apiKey)}&name=${encodeURIComponent(
        imageName,
      )}&batch=${encodeURIComponent(batchName)}&image=${encodeURIComponent(sub.image_url)}`;

      const uploadRes = await fetch(uploadUrl, { method: "POST" });
      if (!uploadRes.ok) {
        const txt = await uploadRes.text().catch(() => "");
        throw new Error(`upload ${uploadRes.status}: ${txt.slice(0, 200)}`);
      }
      const uploadData = await uploadRes.json();
      const roboflowImageId = uploadData?.id;
      if (!roboflowImageId) {
        throw new Error("mangler image id i svar");
      }

      // 2. Bygg annotering. Bruk manual_annotations hvis tilgjengelig, ellers ai_annotations.
      const ann = Array.isArray(sub.manual_annotations) && sub.manual_annotations.length > 0
        ? sub.manual_annotations
        : Array.isArray(sub.ai_annotations)
          ? sub.ai_annotations
          : [];

      // Bildets dimensjoner MÅ være riktige i VOC-XML-en. Hvis <width>/<height>
      // ikke matcher det faktiske bildet, skalerer Roboflow koordinatene feil
      // og alle bokser forskjøves. Bruk lagrede dimensjoner, fallback til sharp.
      const { width, height } = await getImageDimensions(
        sub.image_url,
        sub.image_width,
        sub.image_height,
      );

      const xml = buildVocXml({
        imageName,
        width,
        height,
        boxes: ann,
        label,
      });

      // 3. Last opp annoteringen.
      //    addToDataset=false: bildet blir IKKE lagt til i treningsdatasettet
      //    automatisk. Det forblir i batchen "lek-biens-vokter" i Annotate,
      //    slik at annoteringene kan kvalitetsikres før de tas i bruk.
      const annotateUrl = `${ROBOFLOW_API_BASE}/dataset/${encodeURIComponent(
        project,
      )}/annotate/${encodeURIComponent(roboflowImageId)}?api_key=${encodeURIComponent(
        apiKey,
      )}&name=${encodeURIComponent(imageName.replace(/\.[^.]+$/, "") + ".xml")}&overwrite=true&addToDataset=false`;

      const annotateRes = await fetch(annotateUrl, {
        method: "POST",
        headers: { "Content-Type": "application/xml" },
        body: xml,
      });
      if (!annotateRes.ok) {
        const txt = await annotateRes.text().catch(() => "");
        throw new Error(`annotate ${annotateRes.status}: ${txt.slice(0, 200)}`);
      }

      // 4. Oppdater status + backfill bildedimensjoner hvis de manglet.
      const updateData: Record<string, unknown> = {
        status: "sent_to_roboflow",
        roboflow_image_id: roboflowImageId,
        sent_to_roboflow_at: new Date().toISOString(),
      };
      if (!sub.image_width || !sub.image_height) {
        updateData.image_width = width;
        updateData.image_height = height;
      }
      const { error: updateErr } = await adminClient
        .from("varroa_submissions")
        .update(updateData)
        .eq("id", sub.id);

      if (updateErr) throw new Error(`db update: ${updateErr.message}`);

      exported.push(sub.id);
    } catch (err) {
      failed.push({ id: sub.id, error: err instanceof Error ? err.message : "ukjent feil" });
    }
  }

  return NextResponse.json({ exported: exported.length, failed }, { status: 200 });
}
