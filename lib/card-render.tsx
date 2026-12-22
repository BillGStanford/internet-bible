import "server-only";
import { createElement, type ReactElement } from "react";
import { ImageResponse } from "next/og";
import { FORMATS, cardFilename, type CardFormat, type CardStyle } from "./card";
import { cardTree, type Node } from "./card-layout";
import { ogFonts } from "./og";

function toReact(n: Node | string, key?: number): ReactElement | string {
  if (typeof n === "string") return n;
  return createElement("div", { style: n.style, key }, ...n.children.map((c, i) => toReact(c, i)));
}

/** One verse as a PNG sized for X, Instagram or TikTok/Reels/Stories. */
export async function renderVerseCard(o: { text: string; reference: string; style: CardStyle; format: CardFormat; domain: string; download: boolean }) {
  const { root } = cardTree(o);
  const f = FORMATS[o.format];
  const headers: Record<string, string> = { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" };
  if (o.download) headers["Content-Disposition"] = `attachment; filename="${cardFilename(o.reference, o.style, o.format)}"`;
  return new ImageResponse(toReact(root) as ReactElement, { width: f.w, height: f.h, fonts: await ogFonts(), headers });
}
