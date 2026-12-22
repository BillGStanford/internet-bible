import { test } from "node:test";
import assert from "node:assert/strict";
import { PROMPTS, promptFor } from "../lib/prompts.ts";

test("the daily prompt holds for a UTC day and changes the next", () => {
  const a = promptFor(new Date("2026-12-21T00:00:00Z"));
  assert.equal(promptFor(new Date("2026-12-21T23:59:59Z")), a);
  assert.notEqual(promptFor(new Date("2026-12-22T00:00:00Z")), a);
  assert.ok(PROMPTS.includes(a));
});
