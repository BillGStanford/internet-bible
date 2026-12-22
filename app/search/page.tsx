import { SiteHeader } from "@/components/SiteHeader";
import { publicClient } from "@/lib/supabase-server";
import { parseReference } from "@/lib/refs";
import { getBook, getChapterVerses } from "@/lib/content";

export const dynamic = "force-dynamic";
export const metadata = { title: "Search", robots: { index: false, follow: true } };

type Row = { id: string; reference: string; page_no: number; body: string };

async function run(q: string): Promise<Row[]> {
  const sb = publicClient();
  const ref = parseReference(q);
  if (ref) {
    const book = await getBook(ref.bookSlug);
    if (book) {
      const verses = (await getChapterVerses(book.id, ref.chapter)).filter((v) => !ref.verse || v.verse_no === ref.verse);
      if (verses.length) {
        return verses.map((v) => ({ id: v.id, reference: `${book.title} ${v.chapter_no}:${v.verse_no}`, page_no: v.page_no, body: v.body }));
      }
    }
  }
  const { data } = await sb.rpc("search_verses", { q, lim: 30, off: 0 });
  return ((data ?? []) as Row[]);
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 120);
  const rows = q ? await run(q) : [];
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <h1>Search</h1>
        <p className="lede">Find a verse by words or by reference, like “Genesis 1:3”.</p>
        <form action="/search" role="search">
          <input type="search" name="q" defaultValue={q} placeholder="Search verses, chapters..." maxLength={120} aria-label="Search" autoFocus />
        </form>
        {q && rows.length === 0 && <p style={{ marginTop: 22 }}>Nothing found for “{q}”. Try fewer words, or write the verse yourself.</p>}
        <ul className="results">
          {rows.map((r) => (
            <li key={r.id}>
              <div className="r"><a href={`/read?v=${r.reference.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")}`}>{r.reference}</a></div>
              <div>{r.body}</div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
