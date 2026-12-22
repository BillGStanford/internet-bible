import { getVerseById } from "@/lib/content";
import { env } from "@/lib/env";
import { siteBase, versePath } from "@/lib/seo";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A tiny script-free card other sites can put in an iframe. Published verses only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = UUID.test(id) ? await getVerseById(id) : null;
  if (!v) return new Response("Verse not available", { status: 404 });
  const href = esc(siteBase(env.siteUrl) + versePath(v.slug, v.chapter_no, v.verse_no));
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(v.book_title)} ${v.chapter_no}:${v.verse_no}</title>
<style>body{margin:0;font-family:Georgia,serif;color:#1b1611;background:#e4d6b5}a{display:block;color:inherit;text-decoration:none;padding:20px 24px;border:3px double #8c7a5b;min-height:calc(100vh - 46px)}p{font-size:19px;line-height:1.5;margin:0 0 14px;overflow-wrap:anywhere}small{letter-spacing:.08em;text-transform:uppercase}</style></head>
<body><a href="${href}" target="_blank" rel="noopener"><p>${esc(v.body)}</p><small>${esc(v.book_title)} ${v.chapter_no}:${v.verse_no} · The Internet Bible</small></a></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *" } });
}
