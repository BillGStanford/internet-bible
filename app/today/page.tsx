import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { VerseActions } from "@/components/VerseActions";
import { getDaily } from "@/lib/daily";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [t] = await getDaily(1);
  const img = t ? `/og/verse/${t.id}` : "/og/site";
  const title = "Verse of the Day";
  return { title, description: t?.body, alternates: { canonical: "/today" }, openGraph: { title, description: t?.body, url: "/today", images: [img] }, twitter: { card: "summary_large_image", images: [img] } };
}

export default async function Today() {
  const [today, ...past] = await getDaily(30);
  const path = (v: typeof today) => `/${v.slug}/${v.chapter_no}/${v.verse_no}`;
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <h1>Verse of the Day</h1>
        {!today ? <p className="lede">No verses yet. <a href="/read?end">Write the first one.</a></p> : (
          <>
            <p className="lede">{today.day} (UTC)</p>
            <blockquote className="contested">{today.body}</blockquote>
            <p className="center"><a href={`/read?v=${today.slug}-${today.chapter_no}-${today.verse_no}`}>{today.title} {today.chapter_no}:{today.verse_no}, in the book</a> · <a href={`/og/card?id=${today.id}&format=story&download=1`} rel="nofollow">Download as a story image</a></p>
            <VerseActions path={path(today)} reference={`${today.title} ${today.chapter_no}:${today.verse_no}`} body={today.body} embedId={today.id} />
          </>
        )}
        {past.length > 0 && (
          <ul className="results">
            {past.map((v) => <li key={v.day}><div className="r">{v.day} · <a href={path(v)}>{v.title} {v.chapter_no}:{v.verse_no}</a></div>{v.body}</li>)}
          </ul>
        )}
      </main>
    </>
  );
}
