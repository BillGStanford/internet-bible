import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit, _resetRateLimits } from "../lib/rate-limit.ts";

test("allows up to the limit then blocks, then recovers after the window", () => {
  _resetRateLimits();
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(rateLimit("k", 3, 60_000, t0 + i).ok, true);
  const blocked = rateLimit("k", 3, 60_000, t0 + 10);
  assert.equal(blocked.ok, false);
  assert.equal(rateLimit("other", 3, 60_000, t0).ok, true);
  assert.equal(rateLimit("k", 3, 60_000, t0 + 60_001).ok, true);
});
