import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeVerseText, foldVerseText, validateVerse, isValidIdempotencyKey } from "../lib/validate.ts";

test("normalizes whitespace, zero-width and control characters", () => {
  assert.equal(normalizeVerseText("  And   God\n\tsaid\u200b hi \u0007 "), "And God said hi");
});
test("rejects empty and whitespace-only verses", () => {
  assert.deepEqual(validateVerse("   \n "), { ok: false, error: "empty" });
  assert.deepEqual(validateVerse(undefined), { ok: false, error: "empty" });
  assert.deepEqual(validateVerse(42), { ok: false, error: "empty" });
});
test("enforces the configurable maximum length", () => {
  assert.equal(validateVerse("a".repeat(500)).ok, true);
  assert.deepEqual(validateVerse("a".repeat(501)), { ok: false, error: "too_long", max: 500 });
  assert.equal(validateVerse("a".repeat(11), 10).ok, false);
});
test("counts characters, not UTF-16 units, for emoji", () => {
  assert.equal(validateVerse("😀".repeat(500)).ok, true);
});
test("fold ignores case, punctuation and spacing (duplicate detection)", () => {
  assert.equal(foldVerseText("And it was GOOD!"), foldVerseText("and it   was good"));
  assert.notEqual(foldVerseText("And it was good."), foldVerseText("And it was bad."));
});
test("idempotency keys are validated", () => {
  assert.equal(isValidIdempotencyKey("3f2c1a9e-aaaa-bbbb-cccc-123456789012"), true);
  assert.equal(isValidIdempotencyKey("short"), false);
  assert.equal(isValidIdempotencyKey("has spaces in it!!"), false);
  assert.equal(isValidIdempotencyKey(null), false);
});
