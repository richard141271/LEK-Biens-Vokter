import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getUserRole } from "@/lib/access";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { user: null, error: NextResponse.json({ error: "Ikke logget inn" }, { status: 401 }) };
  }
  const adminClient = await createAdminClient();
  const role = await getUserRole(adminClient, user.id);
  if (role !== "admin") {
    return { user, error: NextResponse.json({ error: "Krever admin" }, { status: 403 }) };
  }
  return { user, error: null, adminClient };
}

const ALLOWED_FIELDS = new Set([
  "status",
  "manual_mite_count",
  "manual_annotations",
  "quality_note",
  "comment",
  "flagged_for_training",
  "assigned_to",
]);

/**
 * GET /api/varroa/submissions/[id]
 * Hent én innsending.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { adminClient } = auth;
  const { data, error } = await adminClient
    .from("varroa_submissions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: "Kunne ikke hente" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });

  return NextResponse.json({ submission: data }, { status: 200 });
}

/**
 * PATCH /api/varroa/submissions/[id]
 * Oppdater innsending (status, annotasjoner, kvalitet, etc.)
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { user, adminClient } = auth;
  const body = await req.json().catch(() => ({}));

  const update: Record<string, unknown> = {};
  for (const key of Object.keys(body)) {
    if (ALLOWED_FIELDS.has(key)) {
      update[key] = body[key];
    }
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  // Hvis status endres til approved, sett reviewed_by.
  if (update.status === "approved" && !update.reviewed_by) {
    update.reviewed_by = user!.id;
  }

  const { data, error } = await adminClient
    .from("varroa_submissions")
    .update(update)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Kunne ikke oppdatere" }, { status: 500 });

  return NextResponse.json({ submission: data }, { status: 200 });
}

/**
 * DELETE /api/varroa/submissions/[id]
 * Slett en innsending (og bildet i Storage).
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { adminClient } = auth;

  // Hent først for å få image_path.
  const { data: existing } = await adminClient
    .from("varroa_submissions")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();

  // Slett raden.
  const { error } = await adminClient.from("varroa_submissions").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Kunne ikke slette" }, { status: 500 });

  // Prøv å slette bildet fra Storage (best effort).
  if (existing?.image_path) {
    await adminClient.storage.from("varroa-training-images").remove([existing.image_path]).catch(() => {});
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
