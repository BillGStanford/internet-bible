import { test } from "node:test";
import assert from "node:assert/strict";
import { paginate, estimateHeight, type Item } from "../lib/paginate.ts";

const items = (n: number, h: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `v${i}`, hL: h, hR: h }));
const caps = { capL: 100, capR: 100, ctaH: 40 };
const usedOf = (pages: string[][], list: Item[], p: number, side: "hL" | "hR") =>
  pages[p].reduce((s, id) => s + (list.find((x) => x.id === id)![side] ?? 0), 0);

test("verses fill a page up to its capacity, then continue on a new page", () => {
  const list = items(7, 30);                       // 3 fit per page (90 <= 100)
  const pages = paginate(list, caps);
  assert.deepEqual(pages.map((p) => p.length).slice(0, 2), [3, 3]);
  assert.equal(pages.flat().length, 7);
});
test("no page ever exceeds its capacity", () => {
  const list: Item[] = Array.from({ length: 60 }, (_, i) => ({ id: `v${i}`, hL: 20 + (i * 7) % 45, hR: 25 + (i * 11) % 50 }));
  const c = { capL: 220, capR: 170, ctaH: 90 };
  const pages = paginate(list, c);
  pages.forEach((p, i) => {
    const used = usedOf(pages, list, i, i % 2 === 0 ? "hL" : "hR");
    assert.ok(used <= (i % 2 === 0 ? c.capL : c.capR), `page ${i + 1} used ${used}`);
  });
});
test("order is preserved and every verse appears exactly once", () => {
  const list = items(25, 33);
  assert.deepEqual(paginate(list, caps).flat(), list.map((x) => x.id));
});
test("the write-the-next-verse block always has room on the last page", () => {
  const list = items(3, 30);                        // 90 used of 100; CTA (40) does not fit
  const pages = paginate(list, caps);
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[1], []);                   // a fresh page that holds only the invitation
  const roomy = paginate(items(2, 30), caps);       // 60 used, 40 fits exactly
  assert.equal(roomy.length, 1);
});
test("an empty book still has one page for the invitation", () => {
  assert.deepEqual(paginate([], caps), [[]]);
});
test("left and right pages use their own widths: the right page is narrower, so the same verse is taller there", () => {
  const list: Item[] = [{ id: "a", hL: 90, hR: 90 }, { id: "b", hL: 30, hR: 60 }, { id: "c", hL: 30, hR: 60 }];
  // page 1 (left): a = 90. b does not fit (120) -> page 2 (right) uses b's RIGHT height 60.
  // c on the right would be 60+60 = 120 > 100 -> page 3 (left) uses c's LEFT height 30.
  assert.deepEqual(paginate(list, { capL: 100, capR: 100, ctaH: 10 }).slice(0, 3), [["a"], ["b"], ["c"]]);
});
test("a single verse taller than a whole page still gets its own page, nothing is dropped", () => {
  const list: Item[] = [{ id: "big", hL: 500, hR: 500 }, { id: "s", hL: 20, hR: 20 }];
  const pages = paginate(list, caps);
  assert.deepEqual(pages[0], ["big"]);
  assert.deepEqual(pages.flat(), ["big", "s"]);
});
test("layout is deterministic", () => {
  const list = items(40, 27);
  assert.deepEqual(paginate(list, caps), paginate(list, caps));
});
test("estimates grow with length and add room for headings", () => {
  const base = { body: "x".repeat(50), verseNo: 5, chapterNo: 1, hasSubtitle: false };
  assert.ok(estimateHeight({ ...base, body: "x".repeat(300) }, "L") > estimateHeight(base, "L"));
  assert.ok(estimateHeight({ ...base, verseNo: 1 }, "L") > estimateHeight(base, "L"));
  assert.ok(estimateHeight(base, "R") >= estimateHeight(base, "L"));
});
