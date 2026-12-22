import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalUrl, verseTitle, verseDescription, truncate, isVerseIndexable, isChapterIndexable, robotsFor,
  breadcrumbJsonLd, pageJsonLd, buildSitemapEntries, versePath, chapterTitle, bookDescription,
} from "../lib/seo.ts";

const BASE = "https://example.test";

test("canonical URLs are absolute, lowercase paths, no trailing slash", () => {
  assert.equal(canonicalUrl("/genesis/1/3", BASE), "https://example.test/genesis/1/3");
  assert.equal(canonicalUrl("/genesis/", "https://example.test/"), "https://example.test/genesis");
  assert.equal(canonicalUrl("/", BASE), "https://example.test");
  assert.equal(versePath("the-book-of-memes", 2, 5), "/the-book-of-memes/2/5");
});
test("verse titles follow 'Genesis 1:3 — The Internet Bible'", () => {
  assert.equal(verseTitle("Genesis 1:3"), "Genesis 1:3 — The Internet Bible");
  assert.equal(chapterTitle("Genesis", 2), "Genesis 2 — The Internet Bible");
});
test("verse descriptions are short, honest and carry the brand line", () => {
  const d = verseDescription("And God said, “Let there be memes,” and there were memes. ".repeat(10));
  assert.ok(d.includes("a verse written by the internet"));
  assert.ok(d.includes("Something we all build together."));
  assert.ok(d.length < 220, String(d.length));
  assert.ok(!/authentic|holy|scripture of/i.test(d));
});
test("truncate never cuts mid-word and adds an ellipsis", () => {
  assert.equal(truncate("short", 20), "short");
  const t = truncate("one two three four five six", 14);
  assert.ok(t.endsWith("…") && !t.includes("thre…"), t);
});
test("thin verse and chapter pages are excluded from the index", () => {
  assert.equal(isVerseIndexable("And it was good."), false);
  assert.equal(isVerseIndexable("In the beginning there was nothing, and then Wi-Fi."), true);
  assert.equal(isChapterIndexable(2), false);
  assert.equal(isChapterIndexable(3), true);
  assert.deepEqual(robotsFor(false), { index: false, follow: true });
});
test("structured data is accurate: breadcrumbs and a parody WebPage, nothing claiming authenticity", () => {
  const bc = breadcrumbJsonLd([{ name: "Genesis", path: "/genesis" }, { name: "Genesis 1", path: "/genesis/1" }], BASE);
  assert.equal(bc["@type"], "BreadcrumbList");
  assert.equal(bc.itemListElement[1].item, "https://example.test/genesis/1");
  assert.equal(bc.itemListElement[1].position, 2);
  const pg = pageJsonLd({ name: "Genesis 1:1", description: "x", path: "/genesis/1/1", base: BASE });
  assert.equal(pg["@type"], "WebPage");
  assert.equal(pg.genre, "parody");
  assert.ok(!JSON.stringify(pg).includes("Religious"));
});
test("book descriptions state that it is a parody", () => {
  assert.ok(bookDescription("Genesis", 1, 15).includes("parody"));
});
test("sitemap lists only indexable published content", () => {
  const entries = buildSitemapEntries({
    books: [{ slug: "genesis" }],
    chapters: [{ slug: "genesis", chapter: 1, verses: 20 }, { slug: "genesis", chapter: 2, verses: 1 }],
    verses: [
      { slug: "genesis", chapter: 1, verse: 1, body: "In the beginning there was nothing, and then Wi-Fi." },
      { slug: "genesis", chapter: 1, verse: 2, body: "And it was good." },
    ],
  }, BASE);
  const urls = entries.map((e) => e.url);
  assert.ok(urls.includes("https://example.test/genesis"));
  assert.ok(urls.includes("https://example.test/genesis/1"));
  assert.ok(!urls.includes("https://example.test/genesis/2"), "thin chapter excluded");
  assert.ok(urls.includes("https://example.test/genesis/1/1"));
  assert.ok(!urls.includes("https://example.test/genesis/1/2"), "thin verse excluded");
  assert.ok(!urls.some((u) => u.includes("moderation") || u.includes("/api") || u.includes("search")));
  assert.equal(new Set(urls).size, urls.length, "no duplicates");
});
