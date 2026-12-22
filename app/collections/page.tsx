import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { getFeatured } from "@/lib/content";
import { isVerseIndexable } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Collections: favourite verses",
  description: "Verses of The Internet Bible chosen by the moderators as the funniest or most memorable so far. A community-created parody.",
  alternates: { canonical: "/collections" },
};

export default async function Collections() {
  const rows = await getFeatured();
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Collections" }]} />
        <h1>Favourite verses</h1>
        <p className="lede">Hand-picked by the moderators. Newest picks first.</p>
        {rows.length === 0 && <p className="lede">Nothing has been picked yet. <a href="/read?end">Write something worth picking.</a></p>}
        <ul className="results">
          {rows.map((v) => (
            <li key={v.id}>
              <div className="r"><a href={`/${v.book.slug}/${v.chapter_no}/${v.verse_no}`}>{v.book.title} {v.chapter_no}:{v.verse_no}</a>{!isVerseIndexable(v.body) ? "" : ""}</div>
              <div>{v.body}</div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
