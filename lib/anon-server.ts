import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { env } from "./env";
import { ANON_COOKIE, ANON_COOKIE_MAX_AGE, issueAnonCookie, participantHash, verifyAnonCookie } from "./anon";

export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origin).host === host; } catch { return false; }
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function resolveParticipant(req: NextRequest): { hash: string; newCookie: string | null } {
  const secret = env.anonTokenSecret;
  const id = verifyAnonCookie(req.cookies.get(ANON_COOKIE)?.value, secret);
  if (id) return { hash: participantHash(id, secret), newCookie: null };
  const issued = issueAnonCookie(secret);
  return { hash: participantHash(issued.id, secret), newCookie: issued.cookie };
}

export function withCookie<T extends NextResponse>(res: T, newCookie: string | null): T {
  if (newCookie) {
    res.cookies.set(ANON_COOKIE, newCookie, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: ANON_COOKIE_MAX_AGE,
    });
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}
