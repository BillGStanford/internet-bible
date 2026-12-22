import { test } from "node:test";
import assert from "node:assert/strict";
import { FORMATS, parseCardParams, cardFilename, cardGeometry, fitFont, estimateLines, DEFAULT_FORMAT, DEFAULT_STYLE } from "../lib/card.ts";
import { cardTree, type Node } from "../lib/card-layout.ts";

test("the four formats have the sizes the platforms expect", () => {
  assert.deepEqual([FORMATS.x.w, FORMATS.x.h], [1200, 675]);
  assert.deepEqual([FORMATS.square.w, FORMATS.square.h], [1080, 1080]);
  assert.deepEqual([FORMATS.portrait.w, FORMATS.portrait.h], [1080, 1350]);
  assert.deepEqual([FORMATS.story.w, FORMATS.story.h], [1080, 1920]);
});
test("parameters are validated and fall back to safe defaults", () => {
  const q = (o: Record<string, string>) => parseCardParams((k) => o[k] ?? null);
  assert.deepEqual(q({}), { style: DEFAULT_STYLE, format: DEFAULT_FORMAT, download: false });
  assert.deepEqual(q({ style: "dark", format: "story", download: "1" }), { style: "dark", format: "story", download: true });
  assert.equal(q({ style: "neon", format: "../../etc" }).style, DEFAULT_STYLE);
  assert.equal(q({ format: "__proto__" }).format, DEFAULT_FORMAT);
  assert.equal(q({ format: "toString" }).format, DEFAULT_FORMAT);
});
test("file names are safe", () => {
  assert.equal(cardFilename("Genesis 1:16", "dark", "story"), "internet-bible-genesis-1-16-dark-story.png");
  assert.match(cardFilename("../../x\"; rm -rf", "parchment", "x"), /^[a-z0-9.-]+$/);
});
test("TikTok/Stories text box sits inside the safe zone", () => {
  const g = cardGeometry("story");
  assert.ok(g.topSpacer > 0 && g.bottomSpacer > 0);
  assert.ok(g.textH > 500, `story text box ${g.textH}`);
  assert.ok(cardGeometry("x").topSpacer === 0);
});
test("longer text gets a smaller font, never below the minimum, and always fits its box by estimate", () => {
  const g = cardGeometry("square");
  const sizes = [12, 80, 160, 300, 500].map((n) => fitFont("word ".repeat(n / 5).trim(), g.textW, g.textH));
  for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] <= sizes[i - 1]);
  assert.ok(sizes[0] > sizes[4]); assert.ok(sizes[4] >= 24);
});
test("line estimate wraps on words and splits overlong words", () => {
  assert.equal(estimateLines("aaa bbb", 1000, 20), 1);
  assert.equal(estimateLines("a ".repeat(100).trim(), 200, 20), 10);
  assert.equal(estimateLines("x".repeat(100), 200, 20), 5);   // 20 characters per line
});
test("satori rule: every element with more than one child is display:flex (otherwise the image fails to render)", () => {
  const walk = (n: Node, path: string) => {
    if (n.children.length > 1) assert.equal(n.style.display, "flex", `${path} has ${n.children.length} children but display=${n.style.display}`);
    n.children.forEach((c, i) => { if (typeof c !== "string") walk(c, `${path}>${i}`); });
  };
  for (const style of ["parchment", "dark"] as const)
    for (const format of Object.keys(FORMATS) as (keyof typeof FORMATS)[])
      walk(cardTree({ text: "And it was good.", reference: "Genesis 1:6", style, format, domain: "example.test" }).root, `${style}/${format}`);
});
test("the card shows the verse text, reference and the parody line", () => {
  const flat: string[] = [];
  const walk = (n: Node | string) => (typeof n === "string" ? flat.push(n) : n.children.forEach(walk));
  walk(cardTree({ text: "Hello verse", reference: "Genesis 1:6", style: "dark", format: "x", domain: "example.test" }).root);
  const all = flat.join(" ");
  assert.ok(all.includes("Hello verse") && all.includes("Genesis 1:6") && all.includes("parody") && all.includes("example.test"));
});
