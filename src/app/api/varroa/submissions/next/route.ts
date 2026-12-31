import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getUserRole } from "@/lib/access";

export const dynamic = "force-dynamic";

/**
 * GET /api/varroa/submissions/next
 *
 * Henter neste ledige innsending (status 'new') og tildeler den
 * til den innloggede adminen. Returnerer innsendingen eller null
 * hvis det ikke finnes flere ledige.
 */
export async function GET(req: NextRequest) {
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

  // Ekskluder nåværende bilde (f.eks. etter "Lagre kladd → neste") slik at
  // vi ikke får tilbake det bildet vi nettopp jobbet på.
  const exclude = req.nextUrl.searchParams.get("exclude");

  // Valgfritt status-filter: hvis satt, hent neste innsending med denne
  // statusen (for å holde arbeidsflyten innenfor samme kategori).
  const statusFilter = req.nextUrl.searchParams.get("status");

  // Hvis et status-filter er gitt, hent neste innsending med den statusen
  // (eldst først, ekskluder nåværende). Dette holder brukeren i samme
  // arbeidskategori i stedet for å hoppe til "Ny".
  if (statusFilter) {
    let filteredQuery = adminClient
      .from("varroa_submissions")
      .select("*")
      .eq("status", statusFilter);
    if (exclude) filteredQuery = filteredQuery.neq("id", exclude);

    const { data: filtered, error: filteredErr } = await filteredQuery
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (filteredErr) {
      return NextResponse.json({ error: "Kunne ikke hente neste sak" }, { status: 500 });
    }

    if (filtered) {
      // Tildel til brukeren slik at den reserveres.
      const { data: updated, error: updateErr } = await adminClient
        .from("varroa_submissions")
        .update({ assigned_to: user.id })
        .eq("id", filtered.id)
        .select("*")
        .single();

      if (updateErr) {
        return NextResponse.json({ error: "Kunne ikke tildele saken" }, { status: 500 });
      }
      return NextResponse.json({ submission: updated }, { status: 200 });
    }

    // Ingen flere i denne kategorien — returner null så klienten kan si ifra.
    return NextResponse.json({ submission: null }, { status: 200 });
  }

  // Hent neste ledige innsending:
  //   - status 'new' og ikke tildelt noen (ny åpne), ELLER
  //   - status 'in_progress'/'draft' og tildelt denne brukeren (fortsett der du slapp)
  // Prioriter: in_progress/draft (egne) først, så nye.
  let ownQuery = adminClient
    .from("varroa_submissions")
    .select("*")
    .in("status", ["in_progress", "draft"])
    .eq("assigned_to", user.id);
  if (exclude) ownQuery = ownQuery.neq("id", exclude);

  const { data: own, error: ownErr } = await ownQuery
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (ownErr) {
    return NextResponse.json({ error: "Kunne ikke hente neste sak" }, { status: 500 });
  }

  if (own) {
    return NextResponse.json({ submission: own }, { status: 200 });
  }

  // Ingen egne påbegynte — hent eldste 'new' som ikke er tildelt noen.
  let newQuery = adminClient
    .from("varroa_submissions")
    .select("*")
    .eq("status", "new")
    .is("assigned_to", null);
  if (exclude) newQuery = newQuery.neq("id", exclude);

  const { data: next, error: fetchErr } = await newQuery
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: "Kunne ikke hente neste sak" }, { status: 500 });
  }

  if (!next) {
    return NextResponse.json({ submission: null }, { status: 200 });
  }

  // Tildel til brukeren og sett status til in_progress.
  const { data: updated, error: updateErr } = await adminClient
    .from("varroa_submissions")
    .update({ assigned_to: user.id, status: "in_progress" })
    .eq("id", next.id)
    .select("*")
    .single();

  if (updateErr) {
    return NextResponse.json({ error: "Kunne ikke tildele saken" }, { status: 500 });
  }

  return NextResponse.json({ submission: updated }, { status: 200 });
}
