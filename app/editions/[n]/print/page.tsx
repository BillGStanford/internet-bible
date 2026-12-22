import { notFound } from "next/navigation";
import { getManifest, groupManifest } from "@/lib/edition";

export const dynamic = "force-dynamic";
export const metadata = { title: "Print layout", robots: { index: false, follow: false } };

/** Browser print layout (6x9in). Use Print -> Save as PDF, or scripts/build-pdf.py for the full typeset PDF. */
export default async function PrintEdition({ params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  const m = Number.isInteger(n) && n > 0 ? await getManifest(n) : null;
  if (!m) return notFound();
  const books = groupManifest(m.verses);
  return (
    <div className="print-edition">
      <section className="p-title">
        <h1>The Internet Bible</h1>
        <p className="p-edition">{m.edition.name}</p>
        <p className="p-tag">Something we all build together.</p>
      </section>
      <section className="p-legal">
        <p>The Internet Bible is a community-created parody. It is not an authentic religious text and claims no religious authority.</p>
        <p>{m.edition.name}. Frozen {new Date(m.edition.frozen_at).toLocaleDateString("en-US", { timeZone: "UTC" })}. {m.edition.verse_count} verses in {m.edition.chapter_count} chapters, written by anonymous contributors and kept by community vote.</p>
        <p>Content fingerprint (SHA-256): {m.edition.content_hash}</p>
      </section>
      <section className="p-contents">
        <h2>Contents</h2>
        <ul>{books.map((b) => <li key={b.slug}>{b.title} <span>chapters {b.chapters[0].chapter}–{b.chapters.at(-1)?.chapter}</span></li>)}</ul>
      </section>
      {books.map((b) => (
        <section key={b.slug} className="p-book">
          <h2 className="p-book-title">{b.title}</h2>
          {b.subtitle && <p className="p-sub">{b.subtitle}</p>}
          {b.chapters.map((c) => (
            <div key={c.chapter} className="p-chapter">
              <h3>Chapter {c.chapter}</h3>
              {c.verses.map((v) => <p key={v.seq} className="p-verse"><b>{v.verse}</b> {v.body}</p>)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
