import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase-server";
import { clientIp, resolveParticipant, sameOrigin, withCookie } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  if (!sameOrigin(req) || !req.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ ok: false, message: "Request not allowed." }, { status: 403 });
  }
  if (!rateLimit(`appeal:${clientIp(req)}`, 6, 60_000).ok) {
    return NextResponse.json({ ok: false, message: "Too many requests. Wait a moment." }, { status: 429 });
  }
  let b: { verseId?: unknown; message?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, message: "Bad request." }, { status: 400 }); }
  if (typeof b.verseId !== "string" || !UUID.test(b.verseId) || typeof b.message !== "string") {
    return NextResponse.json({ ok: false, message: "Bad request." }, { status: 400 });
  }
  const { hash, newCookie } = resolveParticipant(req);
  const { data, error } = await adminClient().rpc("open_appeal", { p_token_hash: hash, p_verse: b.verseId, p_message: b.message.slice(0, 600) });
  if (error) { console.error("open_appeal", error.message); return withCookie(NextResponse.json({ ok: false, message: "Something went wrong." }, { status: 500 }), newCookie); }
  const msg = data?.error === "not_found" ? "Only the browser that wrote a removed verse can appeal it."
    : data?.error === "empty" ? "Tell the moderators why this verse should return." : "Request not allowed.";
  return withCookie(NextResponse.json(data?.ok ? { ok: true, already: Boolean(data.already_open) } : { ok: false, message: msg }, { status: data?.ok ? 200 : 422 }), newCookie);
}
