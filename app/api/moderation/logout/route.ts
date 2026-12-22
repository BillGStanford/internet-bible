import { NextResponse, type NextRequest } from "next/server";
import { MOD_COOKIE } from "@/lib/mod-auth";
import { sameOrigin } from "@/lib/anon-server";

export async function POST(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/moderation/login", req.url), 303);
  if (sameOrigin(req)) res.cookies.set(MOD_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
