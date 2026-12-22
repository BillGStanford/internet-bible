import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { getManifest, groupManifest } from "@/lib/edition";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ n: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const n = Number((await params).n);
  const m = Number.isInteger(n) ? await getManifest(n) : null;
  if (!m) return { title: "Not found", robots: { index: false } };
  return {
    title: m.edition.name,
    description: `The frozen ${m.edition.name} of The Internet Bible: ${m.edition.verse_count} verses in ${m.edition.chapter_count} chapters, preserved exactly as accepted. A community-created parody.`,
    alternates: { canonical: `/editions/${n}` },
  };
}

export default async function Edition({ params }: P) {
  const n = Number((await params).n);
  const m = Number.isInteger(n) && n > 0 ? await getManifest(n) : null;
  if (!m) return notFound();
  const books = groupManifest(m.verses);
  return (
    <>
      <SiteHeader />
      <main className="sheet prose">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Editions", href: "/editions" }, { name: m.edition.name }]} />
        <h1>{m.edition.name}</h1>
        <p className="lede">Frozen {new Date(m.edition.frozen_at).toLocaleDateString("en-US", { timeZone: "UTC" })} · {m.edition.verse_count} verses · SHA-256 <code>{m.edition.content_hash.slice(0, 16)}…</code></p>
        <p style={{ textAlign: "center" }}><a href={`/editions/${n}/print`}>Print layout</a> · <a href={`/editions/${n}/export.json`}>Manuscript data (JSON)</a></p>
        {books.map((b) => (
          <section key={b.slug}>
            <h2>{b.title}</h2>
            {b.chapters.map((c) => (
              <div key={c.chapter}>
                <h3>Chapter {c.chapter}</h3>
                <ol className="verselist">{c.verses.map((v) => <li key={v.seq} value={v.verse}><span className="vn">{v.verse}</span> <span>{v.body}</span></li>)}</ol>
              </div>
            ))}
          </section>
        ))}
      </main>
    </>
  );
}
