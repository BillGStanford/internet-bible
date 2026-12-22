import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { VerseActions } from "@/components/VerseActions";
import { Crumbs } from "@/components/Crumbs";
import { JsonLd } from "@/components/JsonLd";
import { getBook, getVerseWithNeighbors } from "@/lib/content";
import { FORMATS, STYLES, type CardFormat } from "@/lib/card";
import { breadcrumbJsonLd, isVerseIndexable, pageJsonLd, robotsFor, siteBase, truncate, verseDescription, verseTitle } from "@/lib/seo";

type P = { params: Promise<{ book: string; chapter: string; verse: string }> };
const num = (s: string) => (/^\d{1,4}$/.test(s) ? Number(s) : null);

async function load(p: Awaited<P["params"]>) {
  const ch = num(p.chapter); const v = num(p.verse); const book = await getBook(p.book);
  if (!book || !ch || !v) return null;
  const found = await getVerseWithNeighbors(book.id, ch, v);
  return found ? { book, ch, v, ...found } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = await load(await params);
  if (!d) return { title: "Not found", robots: { index: false } };
  const ref = `${d.book.title} ${d.ch}:${d.v}`;
  const title = verseTitle(ref); const description = verseDescription(d.verse.body);
  const path = `/${d.book.slug}/${d.ch}/${d.v}`; const img = `/og/verse/${d.verse.id}`;
  return {
    title: { absolute: title }, description, alternates: { canonical: path }, robots: robotsFor(isVerseIndexable(d.verse.body)),
    openGraph: { title, description, url: path, type: "article", siteName: "The Internet Bible", images: [{ url: img, width: 1200, height: 630, alt: `${ref}: ${truncate(d.verse.body, 100)}` }] },
    twitter: { card: "summary_large_image", title, description, images: [img] },
  };
}

export default async function VersePage({ params }: P) {
  const d = await load(await params);
  if (!d) return notFound();
  const { book, ch, v, verse, prev, next } = d;
  const ref = `${book.title} ${ch}:${v}`; const path = `/${book.slug}/${ch}/${v}`;
  const base = siteBase(process.env.NEXT_PUBLIC_SITE_URL);
  const link = (n: { chapter_no: number; verse_no: number }) => `/${book.slug}/${n.chapter_no}/${n.verse_no}`;
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: book.title, href: `/${book.slug}` }, { name: `Chapter ${ch}`, href: `/${book.slug}/${ch}` }, { name: `Verse ${v}` }]} />
        <h1>{ref}</h1>
        {verse.seq <= 100 && <p className="center"><span className="seal">Founding Verse</span></p>}
        <blockquote className="contested">{verse.body}</blockquote>
        <p className="lede">A verse written by the internet. A community-created parody, not an authentic religious text.</p>
        <p style={{ textAlign: "center" }}>
          <a href={`/read?v=${book.slug}-${ch}-${v}`}>Read it in the book</a> · <a href={`/${book.slug}/${ch}`}>Whole chapter</a>
        </p>
        <VerseActions path={path} reference={ref} body={verse.body} embedId={verse.id} />
        <p className="center"><a className="btn primary" href="/read?end&write=1">Answer this with your own verse</a></p>
        <section aria-label="Save as an image" style={{ margin: "22px 0 4px" }}>
          <p className="lede" style={{ margin: "0 0 8px" }}>Save this verse as an image</p>
          {STYLES.map((st) => (
            <p key={st.id} style={{ textAlign: "center", margin: "4px 0" }}>
              <strong>{st.label}:</strong>{" "}
              {(Object.keys(FORMATS) as CardFormat[]).map((f, i) => (
                <span key={f}>{i > 0 && " · "}<a href={`/og/card?id=${verse.id}&style=${st.id}&format=${f}&download=1`} rel="nofollow">{FORMATS[f].label}</a></span>
              ))}
            </p>
          ))}
        </section>
        <nav className="nav-row" aria-label="Neighbouring verses">
          {prev ? <a href={link(prev)} rel="prev">← {book.title} {prev.chapter_no}:{prev.verse_no}</a> : <span />}
          {next ? <a href={link(next)} rel="next">{book.title} {next.chapter_no}:{next.verse_no} →</a> : <span />}
        </nav>
      </main>
      <JsonLd data={[
        breadcrumbJsonLd([{ name: "The Internet Bible", path: "/" }, { name: book.title, path: `/${book.slug}` }, { name: `${book.title} ${ch}`, path: `/${book.slug}/${ch}` }, { name: ref, path }], base),
        pageJsonLd({ name: verseTitle(ref), description: verseDescription(verse.body), path, base, datePublished: verse.published_at ?? undefined }),
      ]} />
    </>
  );
}
