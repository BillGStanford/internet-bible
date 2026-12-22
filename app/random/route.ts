import { NextResponse, type NextRequest } from "next/server";
import { publicClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { data } = await publicClient().rpc("read_random");
  const v = data as { slug: string; chapter_no: number; verse_no: number } | null;
  const res = NextResponse.redirect(new URL(v ? `/read?v=${v.slug}-${v.chapter_no}-${v.verse_no}` : "/read", req.url), 307);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
