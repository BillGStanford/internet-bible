import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase-server";
import { ANON_COOKIE, participantHash, verifyAnonCookie } from "@/lib/anon";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What people think of one verse: vote counts, your own vote, and the visible GIF reactions. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const cookie = verifyAnonCookie(req.cookies.get(ANON_COOKIE)?.value, env.anonTokenSecret);
  const hash = cookie ? participantHash(cookie, env.anonTokenSecret) : "none".padEnd(32, "0");
  const { data, error } = await adminClient().rpc("verse_panel", { p_token_hash: hash, p_verse: id });
  if (error) { console.error("verse_panel", error.message); return NextResponse.json({ error: "server_error" }, { status: 500 }); }
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
