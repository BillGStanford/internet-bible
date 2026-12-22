import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { AdSlot } from "@/components/AdSlot";
import { JsonLd } from "@/components/JsonLd";
import { getBook, getOutline } from "@/lib/content";
import { bookDescription, bookTitle, breadcrumbJsonLd, robotsFor, siteBase } from "@/lib/seo";

type P = { params: Promise<{ book: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const book = await getBook((await params).book);
  if (!book) return { title: "Not found", robots: { index: false } };
  const outline = await getOutline(book.id);
  const verses = outline.reduce((n, c) => n + c.verses, 0);
  const title = bookTitle(book.title);
  const description = bookDescription(book.title, outline.length, verses);
  const img = `/og/site?title=${encodeURIComponent(book.title)}&sub=${encodeURIComponent(book.subtitle ?? "A book written by the internet")}`;
  return {
    title: { absolute: title }, description, alternates: { canonical: `/${book.slug}` }, robots: robotsFor(verses > 0),
    openGraph: { title, description, url: `/${book.slug}`, type: "website", siteName: "The Internet Bible", images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [img] },
  };
}

export default async function BookPage({ params }: P) {
  const book = await getBook((await params).book);
  if (!book) return notFound();
  const outline = await getOutline(book.id);
  const base = siteBase(process.env.NEXT_PUBLIC_SITE_URL);
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Books", href: "/books" }, { name: book.title }]} />
        <h1>{book.title}</h1>
        {book.subtitle && <p className="lede">{book.subtitle}</p>}
        {outline.length === 0 ? <p className="lede">No verses yet. <a href="/read?end">Write the first one.</a></p> : (
          <ul className="results">
            {outline.map((c) => (
              <li key={c.chapter}><a href={`/${book.slug}/${c.chapter}`}>{book.title} {c.chapter}</a><div className="r">{c.verses} verse{c.verses === 1 ? "" : "s"}</div></li>
            ))}
          </ul>
        )}
        <AdSlot />
      </main>
      <JsonLd data={breadcrumbJsonLd([{ name: "The Internet Bible", path: "/" }, { name: "Books", path: "/books" }, { name: book.title, path: `/${book.slug}` }], base)} />
    </>
  );
}
