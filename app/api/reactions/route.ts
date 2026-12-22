import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase-server";
import { clientIp, resolveParticipant, sameOrigin, withCookie } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";
import { cleanGifId, isAllowedGifUrl } from "@/lib/gifs";
import { env } from "@/lib/env";
import { gifsEnabled, lookupGif } from "@/lib/gifs-server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG: Record<string, string> = {
  not_found: "That verse is no longer available.",
  rate_limited: "You've sent a lot of GIFs recently. Try again later.",
  too_many_on_verse: "You've already sent the most GIFs allowed on this verse.",
  already_sent: "You already sent that GIF to this verse.",
  bad_request: "That GIF couldn't be used.",
  invalid_token: "We couldn't recognise your browser session. Refresh and try again.",
};
const fail = (code: string, status: number) => NextResponse.json({ ok: false, error: code, message: MSG[code] ?? "Something went wrong." }, { status });

/** { op: "add", verseId, gifId } or { op: "remove", id }. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req) || !req.headers.get("content-type")?.includes("application/json")) return fail("bad_request", 403);
  if (!rateLimit(`react:${clientIp(req)}`, 20, 60_000).ok) return fail("rate_limited", 429);
  let b: { op?: unknown; verseId?: unknown; gifId?: unknown; id?: unknown };
  try { b = await req.json(); } catch { return fail("bad_request", 400); }
  const { hash, newCookie } = resolveParticipant(req);
  const sb = adminClient();

  if (b.op === "remove") {
    if (typeof b.id !== "string" || !UUID.test(b.id)) return fail("bad_request", 400);
    const { data, error } = await sb.rpc("remove_reaction", { p_token_hash: hash, p_id: b.id });
    if (error) { console.error("remove_reaction", error.message); return withCookie(fail("server_error", 500), newCookie); }
    return withCookie(data?.ok ? NextResponse.json({ ok: true }) : fail("not_found", 404), newCookie);
  }

  if (b.op !== "add" || typeof b.verseId !== "string" || !UUID.test(b.verseId)) return fail("bad_request", 400);
  if (!gifsEnabled()) return fail("bad_request", 501);
  const gifId = cleanGifId(b.gifId);
  if (!gifId) return fail("bad_request", 400);

  let gif;
  try { gif = await lookupGif(gifId); } catch (e) { console.error("gif lookup failed:", e instanceof Error ? e.message : e); return fail("bad_request", 502); }
  if (!gif || !isAllowedGifUrl(gif.url) || !isAllowedGifUrl(gif.preview)) return fail("bad_request", 422);

  const { data, error } = await sb.rpc("add_reaction", {
    p_token_hash: hash, p_verse: b.verseId, p_provider: env.gifProvider, p_gif_id: gif.id,
    p_gif_url: gif.url, p_preview_url: gif.preview, p_width: gif.width, p_height: gif.height, p_title: gif.title,
  });
  if (error) { console.error("add_reaction", error.message); return withCookie(fail("server_error", 500), newCookie); }
  if (!data?.ok) return withCookie(fail(data?.error ?? "bad_request", data?.error === "rate_limited" ? 429 : 422), newCookie);
  return withCookie(NextResponse.json({ ok: true }), newCookie);
}
