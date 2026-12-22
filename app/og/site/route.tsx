import { type NextRequest } from "next/server";
import { renderCard, siteDomain } from "@/lib/og";

export const runtime = "nodejs";
const clean = (s: string | null, max: number) => (s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

/** Generic share image for the home page, books and chapters. Text is length-limited and rendered as plain text. */
export async function GET(req: NextRequest) {
  const title = clean(req.nextUrl.searchParams.get("title"), 60) || "The Internet Bible";
  const sub = clean(req.nextUrl.searchParams.get("sub"), 100) || "One book, written by the internet. Add your verse.";
  return renderCard({ eyebrow: "Parody", text: sub, footer: title, italic: true, domain: siteDomain() });
}
