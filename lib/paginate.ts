// Fits verses into pages by their MEASURED heights. Pure, so the rules are unit tested.
// A page never holds more than its capacity (except one single verse taller than a whole page),
// the "write the next verse" block is guaranteed room, and extra pages are created whenever needed.
export type Item = { id: string; hL: number; hR: number };   // height on a left page / on a right page (widths differ)
export type Caps = { capL: number; capR: number; ctaH: number };

const isLeft = (pageIndex: number) => pageIndex % 2 === 0;   // page 1 (index 0) is the left page of the first spread

export function paginate(items: Item[], caps: Caps): string[][] {
  const pages: string[][] = [[]];
  let used = 0;
  const cap = (i: number) => (isLeft(i) ? caps.capL : caps.capR);
  const h = (it: Item, i: number) => (isLeft(i) ? it.hL : it.hR);

  for (const it of items) {
    let i = pages.length - 1;
    if (pages[i].length > 0 && used + h(it, i) > cap(i)) {
      pages.push([]);
      used = 0;
      i = pages.length - 1;
    }
    pages[i].push(it.id);
    used += h(it, i);
  }
  const last = pages.length - 1;
  if (used + caps.ctaH > cap(last)) pages.push([]);          // the invitation to write always has room
  return pages;
}

// ---- estimates: used for the server render and the first client render, before real measurements exist ----
export type EstimateInput = { body: string; verseNo: number; chapterNo: number; hasSubtitle: boolean };
export const EST = { lineH: 30, margin: 16, charsLeft: 56, charsRight: 40, bookHead: 150, chapterHead: 95, cta: 235, capL: 560, capR: 480 };

export function estimateHeight(v: EstimateInput, side: "L" | "R"): number {
  const chars = side === "L" ? EST.charsLeft : EST.charsRight;
  const lines = Math.max(1, Math.ceil([...v.body].length / chars));
  const head = v.verseNo === 1 ? (v.chapterNo === 1 ? EST.bookHead + (v.hasSubtitle ? 30 : 0) : EST.chapterHead) : 0;
  return lines * EST.lineH + EST.margin + head;
}

/** 1-based number of the last page that holds at least one verse (1 if the book is empty). */
export function lastContentPage(pages: unknown[][]): number {
  for (let i = pages.length - 1; i >= 0; i--) if (pages[i].length > 0) return i + 1;
  return 1;
}
