import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, DEFAULT_RULES } from "../lib/decision.ts";

test("nothing is decided before 20 votes, however lopsided", () => {
  assert.equal(decide(0, 19, 100), null);
});
test("nothing is decided before 72 hours, however many votes", () => {
  assert.equal(decide(0, 500, 71.9), null);
});
test("more than 60% remove removes", () => {
  assert.equal(decide(7, 13, 72), "remove"); // 65%
  assert.equal(decide(0, 20, 80), "remove");
});
test("exactly 60% is not enough (must be MORE than 60%)", () => {
  assert.equal(decide(8, 12, 72), null);
  assert.equal(decide(12, 8, 72), null);
});
test("more than 60% keep retains", () => {
  assert.equal(decide(13, 7, 72), "keep");
});
test("a split stays pending until the maximum review period, then closes inconclusive", () => {
  assert.equal(decide(10, 10, 72), null);
  assert.equal(decide(10, 10, DEFAULT_RULES.maxDays * 24 - 1), null);
  assert.equal(decide(10, 10, DEFAULT_RULES.maxDays * 24), "inconclusive");
});
test("thresholds are configurable", () => {
  const strict = { ...DEFAULT_RULES, thresholdPct: 75 };
  assert.equal(decide(7, 13, 72, strict), null);
  assert.equal(decide(4, 16, 72, strict), "remove");
});
