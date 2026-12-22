import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { getBookText } from "@/lib/book";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Read as one scroll", alternates: { canonical: "/scroll" } };

/** Continuous reading. ?focus removes everything but the text. */
export default async function Scroll({ searchParams }: { searchParams: Promise<{ focus?: string }> }) {
  const focus = (await searchParams).focus !== undefined;
  const { verses } = await getBookText();
  let chapter = "";
  return (
    <>
      {!focus && <SiteHeader />}
      <main className="sheet scroll">
        <p className="center">{focus ? <a href="/scroll">Exit focus</a> : <><a href="/read">Physical book</a> · <a href="/scroll?focus">Distraction-free</a></>}</p>
        {verses.length === 0 && <p className="lede">No verses yet.</p>}
        {verses.map((v) => {
          const heading = `${v.book.title} ${v.chapter_no}`;
          const isNew = heading !== chapter; chapter = heading;
          return (
            <div key={v.id}>
              {isNew && <h2>{heading}</h2>}
              <p><a className="vno" href={`/${v.book.slug}/${v.chapter_no}/${v.verse_no}`}><sup>{v.verse_no}</sup></a> {v.body}</p>
            </div>
          );
        })}
      </main>
    </>
  );
}
