// The card as a plain tree of styled boxes. The server turns it into an image (satori via next/og);
// tests/browser/card_test.py turns the SAME tree into DOM in Chromium and checks it. Keep to satori's rules:
// every element with more than one child is display:flex, no pseudo-elements, no floats.
import { cardGeometry, fitFont, LINE_HEIGHT, quoteBlockH, type CardFormat, type CardStyle } from "./card.ts";

export type Style = Record<string, string | number>;
export type Node = { style: Style; children: (Node | string)[]; role?: string };
const box = (style: Style, children: (Node | string)[] = [], role?: string): Node => ({ style: { display: "flex", ...style }, children, role });

const THEMES = {
  parchment: {
    bg: "radial-gradient(circle at 50% 42%, #f1e7cc 0%, #e4d6b5 58%, #c6b387 100%)", frame: "#8c7a5b", inner: "#a8956f",
    text: "#1b1611", accent: "#7a2a14", muted: "#52463a", brand: "#52463a", ref: "#1b1611", upper: false,
  },
  dark: {
    bg: "linear-gradient(155deg, #1b1612 0%, #0c0a08 100%)", frame: "rgba(201, 169, 106, 0.55)", inner: "rgba(201, 169, 106, 0.22)",
    text: "#f1e8d4", accent: "#c9a96a", muted: "#9c8f78", brand: "#c9a96a", ref: "#c9a96a", upper: true,
  },
} as const;

export function cardTree(o: { text: string; reference: string; style: CardStyle; format: CardFormat; domain: string }): { root: Node; fontSize: number } {
  const g = cardGeometry(o.format), t = THEMES[o.style];
  const fs = fitFont(o.text, g.textW, g.textH);
  const ornament = box({ alignItems: "center", justifyContent: "center", width: Math.round(g.w * 0.34), height: g.orn }, [
    box({ flex: 1, height: 1, background: t.frame }),
    box({ width: 10, height: 10, margin: "0 14px", border: `1.5px solid ${t.accent}`, transform: "rotate(45deg)" }),
    box({ flex: 1, height: 1, background: t.frame }),
  ]);

  const top = box({ flexDirection: "column", alignItems: "center", height: g.topH, gap: 18 }, [
    box({ fontSize: g.brandFs, lineHeight: 1.3, letterSpacing: g.brandFs * 0.3, textTransform: "uppercase", color: t.brand }, ["The Internet Bible"]),
    ornament,
  ], "top");

  const textBlock = box({ flexDirection: "column", alignItems: "center", justifyContent: "center", width: g.textW }, [
    box({ height: quoteBlockH(fs), fontSize: Math.round(fs * 1.5), lineHeight: 0.6, color: t.accent, justifyContent: "center" }, ["\u201C"]),
    box({ width: g.textW, justifyContent: "center", textAlign: "center", fontSize: fs, lineHeight: LINE_HEIGHT, color: t.text }, [o.text], "text"),
  ], "textblock");

  const middle = box({ flex: 1, alignItems: "center", justifyContent: "center", margin: "24px 0" }, [textBlock], "middle");

  const bottom = box({ flexDirection: "column", alignItems: "center", height: g.bottomH }, [
    ornament,
    box({ marginTop: 18, fontSize: g.refFs, lineHeight: 1.25, fontWeight: 700, letterSpacing: t.upper ? g.refFs * 0.12 : 1, textTransform: t.upper ? "uppercase" : "none", color: t.ref }, [o.reference]),
    box({ marginTop: 6, fontSize: g.subFs, lineHeight: 1.3, color: t.muted }, [`A community-created parody \u00B7 ${o.domain}`]),
  ], "bottom");

  const innerChildren: (Node | string)[] = [];
  if (g.topSpacer) innerChildren.push(box({ height: g.topSpacer, flex: "none" }));
  innerChildren.push(top, middle, bottom);
  if (g.bottomSpacer) innerChildren.push(box({ height: g.bottomSpacer, flex: "none" }));

  const frame = box({ flex: 1, flexDirection: "column", alignItems: "center", border: `${g.border}px solid ${t.frame}`, padding: g.inner }, [
    // second, hairline rule inside the main one: the double-ruled frame of a manuscript page
    box({ flex: 1, flexDirection: "column", alignItems: "center", width: "100%", border: `1px solid ${t.inner}`, padding: `${g.vpad}px ${g.side}px` }, innerChildren, "hair"),
  ], "frame");

  const root = box({ width: g.w, height: g.h, padding: g.outer, background: t.bg, fontFamily: "Liberation Serif" }, [frame], "root");
  return { root, fontSize: fs };
}
