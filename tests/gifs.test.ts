import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedGifUrl, parseGiphyList, parseGiphyOne, parseTenorList, parseTenorOne, cleanQuery, cleanPos, cleanGifId, compactCount } from "../lib/gifs.ts";
import { lastContentPage } from "../lib/paginate.ts";

test("only https URLs on the providers' own domains are allowed", () => {
  assert.equal(isAllowedGifUrl("https://media.giphy.com/media/abc/200.gif"), true);
  assert.equal(isAllowedGifUrl("https://media1.giphy.com/x.gif"), true);
  assert.equal(isAllowedGifUrl("https://media.tenor.com/abc/tinygif.gif"), true);
  assert.equal(isAllowedGifUrl("http://media.giphy.com/x.gif"), false);          // not https
  assert.equal(isAllowedGifUrl("https://evil.example/x.gif"), false);
  assert.equal(isAllowedGifUrl("https://giphy.com.evil.example/x.gif"), false);   // look-alike host
  assert.equal(isAllowedGifUrl("https://evilgiphy.com/x.gif"), false);
  assert.equal(isAllowedGifUrl("javascript:alert(1)"), false);
  assert.equal(isAllowedGifUrl("data:image/gif;base64,AAAA"), false);
  assert.equal(isAllowedGifUrl(42), false);
  assert.equal(isAllowedGifUrl("https://media.giphy.com/" + "a".repeat(600)), false);
});

const giphy = { data: [
  { id: "g1", title: "dancing cat", images: { fixed_height: { url: "https://media2.giphy.com/media/g1/200.gif", width: "356", height: "200" }, fixed_width_small: { url: "https://media2.giphy.com/media/g1/100w.gif" } } },
  { id: "bad", title: "evil", images: { fixed_height: { url: "https://evil.example/x.gif", width: "1", height: "1" } } },
  { id: "nopics", title: "none" },
], pagination: { total_count: 100, count: 3, offset: 0 } };

test("GIPHY list: keeps valid items, drops items with unsafe or missing URLs, computes next offset", () => {
  const r = parseGiphyList(giphy);
  assert.equal(r.gifs.length, 1);
  assert.deepEqual(r.gifs[0], { id: "g1", title: "dancing cat", url: "https://media2.giphy.com/media/g1/200.gif", preview: "https://media2.giphy.com/media/g1/100w.gif", width: 356, height: 200 });
  assert.equal(r.next, "3");
  assert.equal(parseGiphyList({ data: [], pagination: { total_count: 3, count: 3, offset: 0 } }).next, null);
  assert.deepEqual(parseGiphyList(null as never), { gifs: [], next: null });
});
test("GIPHY single", () => {
  assert.equal(parseGiphyOne({ data: giphy.data[0] })?.id, "g1");
  assert.equal(parseGiphyOne({ data: giphy.data[1] }), null);
  assert.equal(parseGiphyOne({}), null);
});

const tenor = { results: [
  { id: "t1", content_description: "thumbs up", media_formats: { gif: { url: "https://media.tenor.com/t1/gif.gif", dims: [320, 240] }, tinygif: { url: "https://media.tenor.com/t1/tiny.gif", dims: [220, 165] } } },
  { id: "t2", media_formats: { gif: { url: "https://evil.example/a.gif", dims: [1, 1] }, tinygif: { url: "https://media.tenor.com/ok.gif" } } },
], next: "CAgQAA" };
test("Tenor list and single", () => {
  const r = parseTenorList(tenor);
  assert.equal(r.gifs.length, 1);
  assert.equal(r.gifs[0].width, 320); assert.equal(r.gifs[0].height, 240); assert.equal(r.gifs[0].preview, "https://media.tenor.com/t1/tiny.gif");
  assert.equal(r.next, "CAgQAA");
  assert.equal(parseTenorOne({ results: [tenor.results[0]] })?.id, "t1");
  assert.equal(parseTenorOne({ results: [] }), null);
});
test("titles are sanitised and length limited", () => {
  const g = parseGiphyOne({ data: { ...giphy.data[0], title: "a\u0000b" + "x".repeat(300) } });
  assert.ok(g && g.title.length <= 120 && !g.title.includes("\u0000"));
});
test("search words, paging tokens and ids are validated", () => {
  assert.equal(cleanQuery("  hello   world \n"), "hello world");
  assert.equal(cleanQuery("x".repeat(200)).length, 60);
  assert.equal(cleanQuery(null), "");
  assert.equal(cleanPos("CAgQAA"), "CAgQAA"); assert.equal(cleanPos("../etc/passwd"), ""); assert.equal(cleanPos("a b"), "");
  assert.equal(cleanGifId("abc_DEF-123"), "abc_DEF-123"); assert.equal(cleanGifId("a/b"), null); assert.equal(cleanGifId(""), null);
});
test("citation counts stay tiny", () => {
  assert.deepEqual([0, 7, 999, 1000, 1234, 9999, 10000, 25400].map(compactCount), ["0", "7", "999", "1k", "1.2k", "10k", "10k", "25k"]);
});
test("landing page is the last page that has content", () => {
  assert.equal(lastContentPage([[1], [2], []]), 2);
  assert.equal(lastContentPage([[1], [2], [3]]), 3);
  assert.equal(lastContentPage([[]]), 1);
  assert.equal(lastContentPage([[1], [], []]), 1);
});
