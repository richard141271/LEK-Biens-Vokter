import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/varroa/image-proxy?url=...
 *
 * Proxier et bilde fra Supabase storage server-side slik at det blir
 * same-origin. Dette gjør at <canvas>.getImageData() kan brukes uten
 * CORS-forurensning (trengs for auto-fit av annotasjonsbokser).
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return NextResponse.json({ error: "url mangler" }, { status: 400 });

  // Sikkerhet: bare tillat Supabase public storage-URLer.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  if (!supabaseUrl || !url.startsWith(supabaseUrl)) {
    return NextResponse.json({ error: "ikke tillatt URL" }, { status: 403 });
  }

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return NextResponse.json({ error: `upstream ${res.status}` }, { status: 502 });

    const contentType = res.headers.get("content-type") || "image/jpeg";
    const buffer = await res.arrayBuffer();

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "nettverksfeil" }, { status: 502 });
  }
}
