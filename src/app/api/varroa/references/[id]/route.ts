import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getUserRole } from "@/lib/access";
import { invalidateReferenceCache } from "@/lib/varroa/bbClassifier";

export const dynamic = "force-dynamic";

/**
 * DELETE /api/varroa/references/[id]
 *
 * Fjerner en bunnbrett-referanse (admin-only).
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;

  const { error } = await adminClient
    .from("bottom_board_references")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: "Kunne ikke slette referanse" }, { status: 500 });
  }

  invalidateReferenceCache();

  return NextResponse.json({ success: true }, { status: 200 });
}
