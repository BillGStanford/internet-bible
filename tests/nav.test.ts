import { test } from "node:test";
import assert from "node:assert/strict";
import { navTarget, navBounds, clampPage, spreadLeft } from "../lib/nav.ts";

test("desktop moves by spread: 1-2 -> 3-4 -> 5-6", () => {
  assert.equal(navTarget(1, "next", false), 3);
  assert.equal(navTarget(2, "next", false), 3);
  assert.equal(navTarget(4, "next", false), 5);
  assert.equal(navTarget(5, "prev", false), 3);
});
test("mobile moves one page at a time", () => {
  assert.equal(navTarget(1, "next", true), 2);
  assert.equal(navTarget(2, "prev", true), 1);
  assert.equal(navTarget(7, "next", true), 8);
});
test("bounds: cannot go before page 1 or past the tail page", () => {
  assert.deepEqual(navBounds(1, 3, false), { atStart: true, atEnd: false });
  assert.deepEqual(navBounds(3, 3, false), { atStart: false, atEnd: true });
  assert.deepEqual(navBounds(4, 3, false), { atStart: false, atEnd: true }); // tail 3 is on spread 3-4
  assert.deepEqual(navBounds(3, 3, true), { atStart: false, atEnd: true });
  assert.deepEqual(navBounds(1, 1, true), { atStart: true, atEnd: true });
});
test("reconciliation never leaves the reader past the last page", () => {
  assert.equal(clampPage(9, 4), 4);
  assert.equal(clampPage(0, 4), 1);
  assert.equal(clampPage(2.7, 4), 2);
  assert.equal(spreadLeft(6), 5);
});
