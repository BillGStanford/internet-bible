import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase-server";
import { clientIp, resolveParticipant, sameOrigin, withCookie } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG: Record<string, string> = {
  own_verse: "You can't vote on your own verse.",
  rate_limited: "You're voting very fast. Slow down a little.",
  not_found: "That verse is no longer available.",
  invalid_token: "We couldn't recognise your browser session. Refresh and try again.",
  bad_request: "That vote wasn't understood.",
};

/** { verseId, value: 1 | -1 | 0 }. 0 withdraws your vote. One vote per anonymous browser per verse. */
export async function POST(req: NextRequest) {
  const bad = (code: string, status: number) => NextResponse.json({ ok: false, error: code, message: MSG[code] ?? "Something went wrong." }, { status });
  if (!sameOrigin(req) || !req.headers.get("content-type")?.includes("application/json")) return bad("bad_request", 403);
  if (!rateLimit(`vv:${clientIp(req)}`, 60, 60_000).ok) return bad("rate_limited", 429);
  let b: { verseId?: unknown; value?: unknown };
  try { b = await req.json(); } catch { return bad("bad_request", 400); }
  if (typeof b.verseId !== "string" || !UUID.test(b.verseId) || (b.value !== 1 && b.value !== -1 && b.value !== 0)) return bad("bad_request", 400);
  const { hash, newCookie } = resolveParticipant(req);
  const { data, error } = await adminClient().rpc("vote_verse", { p_token_hash: hash, p_verse: b.verseId, p_value: b.value });
  if (error) { console.error("vote_verse", error.message); return withCookie(bad("server_error", 500), newCookie); }
  if (!data?.ok) return withCookie(bad(data?.error ?? "bad_request", data?.error === "rate_limited" ? 429 : 422), newCookie);
  return withCookie(NextResponse.json(data), newCookie);
}
