import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase-server";
import { clientIp, resolveParticipant, sameOrigin, withCookie } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ["spam", "offensive", "off_topic", "other"];
const MSG: Record<string, string> = {
  not_found: "That verse can't be challenged (it may already be removed).",
  rate_limited: "You've sent several challenges recently. Please wait before sending more.",
  invalid_token: "We couldn't recognise your browser session. Refresh and try again.",
  bad_request: "That challenge wasn't understood. Pick a reason and try again.",
};

export async function POST(req: NextRequest) {
  if (!sameOrigin(req) || !req.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ ok: false, message: MSG.bad_request }, { status: 403 });
  }
  if (!rateLimit(`challenge:${clientIp(req)}`, 20, 60_000).ok) {
    return NextResponse.json({ ok: false, message: MSG.rate_limited }, { status: 429 });
  }
  let b: { verseId?: unknown; reason?: unknown; explanation?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, message: MSG.bad_request }, { status: 400 }); }
  if (typeof b.verseId !== "string" || !UUID.test(b.verseId) || typeof b.reason !== "string" || !REASONS.includes(b.reason)) {
    return NextResponse.json({ ok: false, message: MSG.bad_request }, { status: 400 });
  }
  const explanation = typeof b.explanation === "string" ? b.explanation.slice(0, 300) : "";
  const { hash, newCookie } = resolveParticipant(req);
  const { data, error } = await adminClient().rpc("report_verse", {
    p_token_hash: hash, p_verse: b.verseId, p_reason: b.reason, p_explanation: explanation,
  });
  if (error) { console.error("report_verse", error.message); return withCookie(NextResponse.json({ ok: false, message: "Something went wrong. Try again." }, { status: 500 }), newCookie); }
  if (!data?.ok) {
    const status = data?.error === "rate_limited" ? 429 : 422;
    return withCookie(NextResponse.json({ ok: false, message: MSG[data?.error] ?? MSG.bad_request }, { status }), newCookie);
  }
  return withCookie(NextResponse.json({ ok: true, already: Boolean(data.already_reported) }), newCookie);
}
