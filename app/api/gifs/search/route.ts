import { NextResponse, type NextRequest } from "next/server";
import { clientIp } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";
import { cleanPos, cleanQuery } from "@/lib/gifs";
import { gifsEnabled, searchGifs } from "@/lib/gifs-server";

export const dynamic = "force-dynamic";

/** GIF search proxy. The browser sends only search words; our API key stays on the server. */
export async function GET(req: NextRequest) {
  if (!gifsEnabled()) return NextResponse.json({ error: "not_configured", message: "GIFs are not switched on for this site." }, { status: 501 });
  if (!rateLimit(`gifsearch:${clientIp(req)}`, 40, 60_000).ok) {
    return NextResponse.json({ error: "rate_limited", message: "Slow down a little." }, { status: 429 });
  }
  const q = cleanQuery(req.nextUrl.searchParams.get("q"));
  const pos = cleanPos(req.nextUrl.searchParams.get("pos"));
  try {
    const page = await searchGifs(q, pos);
    return NextResponse.json(page, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("gif search failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "provider_error", message: "The GIF service didn't answer. Try again in a moment." }, { status: 502 });
  }
}
