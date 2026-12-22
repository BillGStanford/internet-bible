import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { adminClient } from "@/lib/supabase-server";
import { ANON_COOKIE, ANON_COOKIE_MAX_AGE, issueAnonCookie, participantHash, verifyAnonCookie } from "@/lib/anon";
import { isValidIdempotencyKey, validateVerse } from "@/lib/validate";
import { rateLimit } from "@/lib/rate-limit";
import { submitErrorMessage, type SubmitErrorCode } from "@/lib/messages";

export const dynamic = "force-dynamic";

function fail(code: SubmitErrorCode, status: number, extra: Record<string, unknown> = {}, headers?: HeadersInit) {
  return NextResponse.json(
    { ok: false, error: code, message: submitErrorMessage(code, extra as { term?: string; max?: number }), ...extra },
    { status, headers },
  );
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false; // browsers always send Origin on cross-site POSTs; require it
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origin).host === host; } catch { return false; }
}

export async function POST(req: NextRequest) {
  // CSRF: same-origin only, JSON only.
  if (!sameOrigin(req) || !req.headers.get("content-type")?.includes("application/json")) {
    return fail("bad_request", 403);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = rateLimit(`submit:${ip}`, 12, 60_000);
  if (!rl.ok) return fail("rate_limited", 429, {}, { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) });

  let payload: { body?: unknown; idempotencyKey?: unknown };
  try { payload = await req.json(); } catch { return fail("bad_request", 400); }
  if (!isValidIdempotencyKey(payload.idempotencyKey)) return fail("bad_request", 400);

  // Cheap pre-flight. The database repeats every check and is the authority.
  const pre = validateVerse(payload.body);
  if (!pre.ok) return fail(pre.error, 422, pre.max ? { max: pre.max } : {});

  // Anonymous identity: verify the signed cookie or mint a new one.
  const secret = env.anonTokenSecret;
  let id = verifyAnonCookie(req.cookies.get(ANON_COOKIE)?.value, secret);
  let newCookie: string | null = null;
  if (!id) {
    const issued = issueAnonCookie(secret);
    id = issued.id;
    newCookie = issued.cookie;
  }

  const { data, error } = await adminClient().rpc("submit_verse", {
    p_token_hash: participantHash(id, secret),
    p_body: pre.text,
    p_idem: payload.idempotencyKey,
  });

  let res: NextResponse;
  if (error) {
    if (error.message?.includes("edition_full")) res = fail("edition_full", 409);
    else if (error.message?.includes("edition_closed")) res = fail("edition_closed", 409);
    else { console.error("submit_verse failed", error.message); res = fail("server_error", 500); }
  } else if (!data?.ok) {
    const code = (data?.error ?? "server_error") as SubmitErrorCode;
    const status = code === "cooldown" ? 429 : code === "invalid_token" ? 400 : 422;
    const extra: Record<string, unknown> = {};
    for (const k of ["next_eligible_at", "server_now", "term", "max"]) if (data?.[k] !== undefined) extra[k] = data[k];
    res = fail(code, status, extra);
  } else {
    res = NextResponse.json(data);
  }

  if (newCookie) {
    res.cookies.set(ANON_COOKIE, newCookie, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: ANON_COOKIE_MAX_AGE,
    });
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}
