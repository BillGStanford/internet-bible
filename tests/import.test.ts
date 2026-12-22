import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImport, MAX_IMPORT_ITEMS } from "../lib/import.ts";

test("accepts a plain list of strings", () => {
  const r = parseImport('["And it was good.", "  Then came the memes. "]');
  assert.equal(r.error, undefined);
  assert.deepEqual(r.items.map((i) => i.body), ["And it was good.", "  Then came the memes. "]);
});
test("accepts objects with common field names, author and date", () => {
  const r = parseImport(JSON.stringify([
    { text: "From text", author: "ada" }, { body: "From body", name: "bob", date: "2025-03-01T10:00:00Z" },
    { verse: "From verse" }, { content: "From content", username: "cy" }, { message: "From message" }]));
  assert.deepEqual(r.items.map((i) => i.body), ["From text", "From body", "From verse", "From content", "From message"]);
  assert.equal(r.items[0].author, "ada"); assert.equal(r.items[1].created_at, "2025-03-01T10:00:00.000Z");
  assert.equal(r.items[3].author, "cy");
});
test("accepts { verses: [...] } and ignores a byte-order mark", () => {
  assert.equal(parseImport('\uFEFF{"verses":["a verse"]}').items.length, 1);
  assert.equal(parseImport('{"items":["x"]}').items.length, 1);
});
test("reports bad entries by position instead of failing the whole file", () => {
  const r = parseImport(JSON.stringify(["ok", "", 42, null, { nope: 1 }, ["nested"], { text: "fine" }]));
  assert.deepEqual(r.items.map((i) => i.body), ["ok", "fine"]);
  assert.deepEqual(r.problems.map((p) => p.index), [2, 3, 4, 5, 6]);
});
test("rejects invalid JSON, wrong shapes, empty and oversized files with a clear message", () => {
  assert.match(parseImport("{not json").error ?? "", /not valid JSON/);
  assert.match(parseImport('{"a":1}').error ?? "", /Expected a list/);
  assert.match(parseImport("[]").error ?? "", /empty/);
  assert.match(parseImport("  ").error ?? "", /empty/);
  assert.match(parseImport(JSON.stringify(Array(MAX_IMPORT_ITEMS + 1).fill("x"))).error ?? "", /Too many/);
});
test("unparseable dates are dropped, long author names are trimmed", () => {
  const r = parseImport(JSON.stringify([{ text: "t", date: "not a date", author: "x".repeat(100) }]));
  assert.equal(r.items[0].created_at, undefined); assert.equal(r.items[0].author?.length, 40);
});
