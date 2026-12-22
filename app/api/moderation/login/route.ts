import { NextResponse, type NextRequest } from "next/server";
import { MOD_COOKIE, signIn } from "@/lib/mod-auth";
import { clientIp, sameOrigin } from "@/lib/anon-server";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, req.url), 303);
  if (!sameOrigin(req)) return to("/moderation/login?error=origin");
  if (!rateLimit(`modlogin:${clientIp(req)}`, 8, 10 * 60_000).ok) return to("/moderation/login?error=rate");
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  const session = email && password ? await signIn(email, password) : null;
  if (!session) return to("/moderation/login?error=credentials"); // same message whether the account exists or not
  const res = to("/moderation");
  res.cookies.set(MOD_COOKIE, session.token, {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: Math.min(session.expiresIn, 60 * 60 * 8),
  });
  return res;
}
