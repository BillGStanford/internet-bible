import { type NextRequest } from "next/server";
import { getVerseById } from "@/lib/content";
import { renderCard, siteDomain } from "@/lib/og";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 1200x630 share image for one published verse. Public, no auth, no JavaScript needed by crawlers. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = UUID.test(id) ? await getVerseById(id) : null;
  if (!v) {
    return renderCard({ eyebrow: "Parody", text: "Something we all build together.", footer: "The Internet Bible", italic: true, domain: siteDomain() });
  }
  return renderCard({ eyebrow: `${v.book_title} ${v.chapter_no}`, text: v.body, footer: `${v.book_title} ${v.chapter_no}:${v.verse_no}`, domain: siteDomain() });
}
