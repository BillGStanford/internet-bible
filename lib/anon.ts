// Anonymous participation tokens.
//   cookie value  = <id>.<signature>      (id: 24 random bytes, signature: HMAC-SHA256)
//   stored hash   = HMAC-SHA256(secret, "participant:" + id)
// The raw id never reaches the database. No IP, user agent or fingerprint is involved.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const ANON_COOKIE = "ib_anon";
export const ANON_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year

function assertSecret(secret: string): void {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("ANON_TOKEN_SECRET must be at least 32 characters.");
  }
}

function sign(id: string, secret: string): string {
  return createHmac("sha256", secret).update("cookie:" + id).digest("base64url");
}

export function issueAnonCookie(secret: string): { id: string; cookie: string } {
  assertSecret(secret);
  const id = randomBytes(24).toString("base64url");
  return { id, cookie: `${id}.${sign(id, secret)}` };
}

/** Returns the participant id if the cookie is authentic, otherwise null. */
export function verifyAnonCookie(value: string | undefined | null, secret: string): string | null {
  assertSecret(secret);
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const id = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  if (!/^[A-Za-z0-9_-]{32}$/.test(id)) return null;
  const expected = Buffer.from(sign(id, secret));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length) return null;
  return timingSafeEqual(expected, actual) ? id : null;
}

export function participantHash(id: string, secret: string): string {
  assertSecret(secret);
  return createHmac("sha256", secret).update("participant:" + id).digest("hex");
}
