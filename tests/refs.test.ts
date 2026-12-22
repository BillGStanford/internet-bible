import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify, formatReference, parseReference, spreadLeftPage, pageForSeq } from "../lib/refs.ts";

test("slugify", () => {
  assert.equal(slugify("The Book of Memes"), "the-book-of-memes");
  assert.equal(slugify("  Genesis! "), "genesis");
});
test("format and parse references", () => {
  assert.equal(formatReference("Genesis", 1, 3), "Genesis 1:3");
  assert.deepEqual(parseReference("Genesis 1:3"), { bookSlug: "genesis", chapter: 1, verse: 3 });
  assert.deepEqual(parseReference("genesis 12"), { bookSlug: "genesis", chapter: 12, verse: null });
  assert.deepEqual(parseReference("The Book of Memes 2:5"), { bookSlug: "the-book-of-memes", chapter: 2, verse: 5 });
  assert.equal(parseReference("wifi password"), null);
  assert.equal(parseReference("42"), null);
});
test("spreads pair pages 1-2, 3-4, 5-6", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(spreadLeftPage), [1, 1, 3, 3, 5, 5]);
});
test("pages hold verses_per_page verses in publication order", () => {
  assert.deepEqual([1, 10, 11, 20, 21].map((s) => pageForSeq(s, 10)), [1, 1, 2, 2, 3]);
});
