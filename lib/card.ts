// Social card sizing: formats, validated parameters, safe zones and text fitting. Pure, so it is unit tested
// and also run in a real browser by tests/browser/card_test.py.
export type CardStyle = "parchment" | "dark";
export type CardFormat = "x" | "square" | "portrait" | "story";

export const STYLES: { id: CardStyle; label: string }[] = [
  { id: "parchment", label: "Parchment" },
  { id: "dark", label: "Dark" },
];

// safeTop / safeBottom: the part of the image that TikTok, Reels and Stories cover with their own buttons and captions.
export const FORMATS: Record<CardFormat, { w: number; h: number; label: string; hint: string; safeTop: number; safeBottom: number }> = {
  x:        { w: 1200, h: 675,  label: "X",                       hint: "1200×675 · 16:9",  safeTop: 0,   safeBottom: 0 },
  square:   { w: 1080, h: 1080, label: "Instagram square",        hint: "1080×1080 · 1:1",  safeTop: 0,   safeBottom: 0 },
  portrait: { w: 1080, h: 1350, label: "Instagram portrait",      hint: "1080×1350 · 4:5",  safeTop: 0,   safeBottom: 0 },
  story:    { w: 1080, h: 1920, label: "TikTok · Reels · Stories", hint: "1080×1920 · 9:16", safeTop: 250, safeBottom: 340 },
};

export const DEFAULT_STYLE: CardStyle = "parchment";
export const DEFAULT_FORMAT: CardFormat = "portrait";

export const isStyle = (v: unknown): v is CardStyle => v === "parchment" || v === "dark";
export const isFormat = (v: unknown): v is CardFormat => typeof v === "string" && Object.prototype.hasOwnProperty.call(FORMATS, v);

export function parseCardParams(get: (k: string) => string | null) {
  const s = get("style"), f = get("format");
  return {
    style: isStyle(s) ? s : DEFAULT_STYLE,
    format: isFormat(f) ? f : DEFAULT_FORMAT,
    download: get("download") === "1",
  };
}

export function cardFilename(reference: string, style: CardStyle, format: CardFormat): string {
  const slug = reference.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "verse";
  return `internet-bible-${slug}-${style}-${format}.png`;
}

export type Geometry = {
  w: number; h: number; outer: number; border: number; inner: number; side: number;
  vpad: number; topSpacer: number; bottomSpacer: number; brandFs: number; refFs: number; subFs: number; orn: number;
  topH: number; bottomH: number; textW: number; textH: number;
};

export function cardGeometry(format: CardFormat): Geometry {
  const f = FORMATS[format];
  const m = Math.min(f.w, f.h);
  const outer = Math.round(m * 0.04), border = 3, inner = Math.round(m * 0.045), side = Math.round(f.w * 0.035);
  const frame = outer + border + inner;
  const vpad = Math.round(m * 0.024);   // breathing room between the hairline rule and the header/footer
  const topSpacer = Math.max(0, f.safeTop - frame - vpad - 1), bottomSpacer = Math.max(0, f.safeBottom - frame - vpad - 1);
  const brandFs = Math.round(m * 0.024), refFs = Math.round(m * 0.036), subFs = Math.round(m * 0.02), orn = 16, gap = 18;
  const topH = Math.ceil(brandFs * 1.3) + gap + orn;
  const bottomH = orn + gap + Math.ceil(refFs * 1.25) + 6 + Math.ceil(subFs * 1.3);
  const textW = f.w - 2 * frame - 2 * side;
  const textH = f.h - 2 * frame - 2 * (vpad + 1) - topSpacer - bottomSpacer - topH - bottomH - 2 * 24;
  return { w: f.w, h: f.h, outer, border, inner, side, vpad, topSpacer, bottomSpacer, brandFs, refFs, subFs, orn, topH, bottomH, textW, textH };
}

export const LINE_HEIGHT = 1.3;
const CHAR_W = 0.5; // average glyph width in em for a serif at mixed case: deliberately a little wide, so text is never undersized in height

export function estimateLines(text: string, boxW: number, fs: number): number {
  const maxChars = Math.max(1, Math.floor(boxW / (fs * CHAR_W)));
  let lines = 1, cur = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const len = [...word].length;
    if (len > maxChars) { lines += Math.ceil(len / maxChars) - (cur === 0 ? 1 : 0); cur = len % maxChars; continue; }
    if (cur === 0) cur = len;
    else if (cur + 1 + len <= maxChars) cur += 1 + len;
    else { lines++; cur = len; }
  }
  return lines;
}

/** Opening-quote glyph block that sits above the verse; its height counts against the text box. */
export const quoteBlockH = (fs: number) => Math.round(fs * 0.9) + 6;

/** Largest font size (px) at which quote glyph + wrapped text fit the box, with a safety margin for renderer differences. */
export function fitFont(text: string, boxW: number, boxH: number, opts: { max?: number; min?: number } = {}): number {
  const max = opts.max ?? 92, min = opts.min ?? 24;
  for (let fs = max; fs >= min; fs -= 2) {
    const h = quoteBlockH(fs) + estimateLines(text, boxW, fs) * fs * LINE_HEIGHT;
    if (h <= boxH * 0.93) return fs;
  }
  return min;
}
