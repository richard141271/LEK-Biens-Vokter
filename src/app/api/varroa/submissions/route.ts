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

const VALID_STATUSES = new Set([
  "new",
  "in_progress",
  "draft",
  "review",
  "approved",
  "ready_for_training",
  "sent_to_roboflow",
  "archived",
  "ignored",
]);

/**
 * GET /api/varroa/submissions?status=new&assigned=mine
 *
 * Lister varroa-innsendinger (admin-only).
 * Query:
 *   status    - filtrer på status (flere kommaseparert)
 *   assigned  - 'mine' = egne tildelte, 'unassigned' = ledige
 *   limit     - antall (default 100)
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { user, adminClient } = auth;
  const url = new URL(req.url);
  const statusParam = url.searchParams.get("status");
  const assigned = url.searchParams.get("assigned");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10), 500);

  let q = adminClient.from("varroa_submissions").select("*").order("created_at", { ascending: false }).limit(limit);

  if (statusParam) {
    const statuses = statusParam.split(",").map((s) => s.trim()).filter((s) => VALID_STATUSES.has(s));
    if (statuses.length > 0) q = q.in("status", statuses);
  }

  if (assigned === "mine") {
    q = q.eq("assigned_to", user!.id);
  } else if (assigned === "unassigned") {
    q = q.is("assigned_to", null);
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ error: "Kunne ikke hente innsendinger" }, { status: 500 });
  }

  // Counts for dashboard
  const counts = await adminClient.from("varroa_submissions").select("status", { count: "exact" });
  const countMap: Record<string, number> = {};
  for (const s of VALID_STATUSES) countMap[s] = 0;
  for (const row of counts.data || []) {
    countMap[row.status] = (countMap[row.status] || 0) + 1;
  }

  return NextResponse.json({ submissions: data || [], counts: countMap }, { status: 200 });
}
