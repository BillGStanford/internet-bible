import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase-server";
import { clientIp, resolveParticipant, sameOrigin, withCookie } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG: Record<string, string> = {
  already_voted: "You've already voted on this verse. Votes can't be changed.",
  closed: "Voting on this verse has closed.",
  rate_limited: "You're voting very fast. Slow down a little.",
  invalid_token: "We couldn't recognise your browser session. Refresh and try again.",
  bad_request: "That vote wasn't understood.",
  too_new: "Thanks for caring. To stop vote flooding, a new browser can vote on removals after an hour.",
};

/** Records a vote, then returns the next contested verse this reader has not voted on. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req) || !req.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ ok: false, message: MSG.bad_request }, { status: 403 });
  }
  if (!rateLimit(`vote:${clientIp(req)}`, 60, 60_000).ok) {
    return NextResponse.json({ ok: false, message: MSG.rate_limited }, { status: 429 });
  }
  let b: { challengeId?: unknown; choice?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, message: MSG.bad_request }, { status: 400 }); }
  if (typeof b.challengeId !== "string" || !UUID.test(b.challengeId) || (b.choice !== "keep" && b.choice !== "remove")) {
    return NextResponse.json({ ok: false, message: MSG.bad_request }, { status: 400 });
  }
  const { hash, newCookie } = resolveParticipant(req);
  const sb = adminClient();
  const { data, error } = await sb.rpc("cast_vote", { p_token_hash: hash, p_challenge: b.challengeId, p_choice: b.choice });
  if (error) { console.error("cast_vote", error.message); return withCookie(NextResponse.json({ ok: false, message: "Something went wrong. Try again." }, { status: 500 }), newCookie); }

  const { data: next } = await sb.rpc("next_contended", { p_token_hash: hash });
  // already_voted / closed still move the reader on to the next verse.
  const soft = data?.error === "already_voted" || data?.error === "closed";
  if (!data?.ok && !soft) {
    return withCookie(NextResponse.json({ ok: false, message: MSG[data?.error] ?? MSG.bad_request, next }, { status: data?.error === "rate_limited" ? 429 : 422 }), newCookie);
  }
  return withCookie(NextResponse.json({ ok: Boolean(data?.ok), notice: data?.ok ? null : MSG[data.error], next }), newCookie);
}
