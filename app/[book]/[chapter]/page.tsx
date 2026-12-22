import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { AdSlot } from "@/components/AdSlot";
import { JsonLd } from "@/components/JsonLd";
import { getBook, getChapterVerses, getOutline } from "@/lib/content";
import { breadcrumbJsonLd, chapterDescription, chapterTitle, isChapterIndexable, pageJsonLd, robotsFor, siteBase } from "@/lib/seo";

type P = { params: Promise<{ book: string; chapter: string }> };
const num = (s: string) => (/^\d{1,4}$/.test(s) ? Number(s) : null);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { book: slug, chapter } = await params;
  const ch = num(chapter); const book = await getBook(slug);
  if (!book || !ch) return { title: "Not found", robots: { index: false } };
  const verses = await getChapterVerses(book.id, ch);
  if (verses.length === 0) return { title: "Not found", robots: { index: false } };
  const title = chapterTitle(book.title, ch);
  const description = chapterDescription(book.title, ch, verses.length, verses[0]?.body);
  const img = `/og/site?title=${encodeURIComponent(`${book.title} ${ch}`)}&sub=${encodeURIComponent(`${verses.length} verses written by the internet`)}`;
  return {
    title: { absolute: title }, description, alternates: { canonical: `/${slug}/${ch}` }, robots: robotsFor(isChapterIndexable(verses.length)),
    openGraph: { title, description, url: `/${slug}/${ch}`, type: "website", siteName: "The Internet Bible", images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [img] },
  };
}

export default async function ChapterPage({ params }: P) {
  const { book: slug, chapter } = await params;
  const ch = num(chapter); const book = await getBook(slug);
  if (!book || !ch) return notFound();
  const [verses, outline] = await Promise.all([getChapterVerses(book.id, ch), getOutline(book.id)]);
  if (verses.length === 0) return notFound();
  const chapters = outline.map((o) => o.chapter);
  const prev = chapters.filter((c) => c < ch).at(-1); const next = chapters.find((c) => c > ch);
  const base = siteBase(process.env.NEXT_PUBLIC_SITE_URL);
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: book.title, href: `/${slug}` }, { name: `Chapter ${ch}` }]} />
        <h1>{book.title} {ch}</h1>
        <p className="lede">{verses.length} verse{verses.length === 1 ? "" : "s"} · <a href={`/read?v=${slug}-${ch}-${verses[0].verse_no}`}>read it in the book</a></p>
        <ol className="verselist">
          {verses.map((v) => (
            <li key={v.id} value={v.verse_no}><a className="vn-link" href={`/${slug}/${ch}/${v.verse_no}`} aria-label={`${book.title} ${ch}:${v.verse_no}`}>{v.verse_no}</a> <span>{v.body}</span></li>
          ))}
        </ol>
        <nav className="nav-row" aria-label="Chapters">
          {prev ? <a href={`/${slug}/${prev}`} rel="prev">← Chapter {prev}</a> : <span />}
          {next ? <a href={`/${slug}/${next}`} rel="next">Chapter {next} →</a> : <span />}
        </nav>
        <AdSlot />
      </main>
      <JsonLd data={[
        breadcrumbJsonLd([{ name: "The Internet Bible", path: "/" }, { name: book.title, path: `/${slug}` }, { name: `${book.title} ${ch}`, path: `/${slug}/${ch}` }], base),
        pageJsonLd({ name: chapterTitle(book.title, ch), description: chapterDescription(book.title, ch, verses.length), path: `/${slug}/${ch}`, base }),
      ]} />
    </>
  );
}
