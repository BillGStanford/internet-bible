import { NextResponse, type NextRequest } from "next/server";
import { getVerseById } from "@/lib/content";
import { clientIp } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";
import { parseCardParams } from "@/lib/card";
import { renderVerseCard } from "@/lib/card-render";
import { siteDomain } from "@/lib/og";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /og/card?id=<verse id>&style=parchment|dark&format=x|square|portrait|story[&download=1]. Published verses only. */
export async function GET(req: NextRequest) {
  if (!rateLimit(`card:${clientIp(req)}`, 30, 60_000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sp = req.nextUrl.searchParams;
  const id = sp.get("id") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const v = await getVerseById(id);
  if (!v) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { style, format, download } = parseCardParams((k) => sp.get(k));
  return renderVerseCard({ text: v.body, reference: `${v.book_title} ${v.chapter_no}:${v.verse_no}`, style, format, domain: siteDomain(), download });
}
