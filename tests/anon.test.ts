import { test } from "node:test";
import assert from "node:assert/strict";
import { issueAnonCookie, verifyAnonCookie, participantHash } from "../lib/anon.ts";

const SECRET = "x".repeat(48);

test("issued cookies verify and yield the same id", () => {
  const { id, cookie } = issueAnonCookie(SECRET);
  assert.equal(verifyAnonCookie(cookie, SECRET), id);
});
test("tampered or foreign cookies are rejected", () => {
  const { id, cookie } = issueAnonCookie(SECRET);
  assert.equal(verifyAnonCookie(cookie.slice(0, -2) + "zz", SECRET), null);
  assert.equal(verifyAnonCookie(`${id}.`, SECRET), null);
  assert.equal(verifyAnonCookie("garbage", SECRET), null);
  assert.equal(verifyAnonCookie(cookie, "y".repeat(48)), null);
  assert.equal(verifyAnonCookie(undefined, SECRET), null);
});
test("participant hash is stable, secret-dependent, and not the raw id", () => {
  const { id } = issueAnonCookie(SECRET);
  const h = participantHash(id, SECRET);
  assert.equal(h, participantHash(id, SECRET));
  assert.notEqual(h, participantHash(id, "y".repeat(48)));
  assert.ok(!h.includes(id));
  assert.equal(h.length, 64);
});
test("short secrets are refused", () => {
  assert.throws(() => issueAnonCookie("short"));
});
test("ids are unique across issues", () => {
  const ids = new Set(Array.from({ length: 200 }, () => issueAnonCookie(SECRET).id));
  assert.equal(ids.size, 200);
});
