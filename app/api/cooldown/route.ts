import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { adminClient } from "@/lib/supabase-server";
import { ANON_COOKIE, participantHash, verifyAnonCookie } from "@/lib/anon";

export const dynamic = "force-dynamic";

/** Authoritative cooldown state for this browser, in server time. */
export async function GET(req: NextRequest) {
  const secret = env.anonTokenSecret;
  const id = verifyAnonCookie(req.cookies.get(ANON_COOKIE)?.value, secret);
  const { data, error } = await adminClient().rpc("get_cooldown", {
    p_token_hash: id ? participantHash(id, secret) : "none".padEnd(32, "0"),
  });
  if (error || !data) return NextResponse.json({ error: "server_error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
