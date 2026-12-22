import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { getBookList } from "@/lib/content";
import { getBookText, getProgress } from "@/lib/book";
import { getDaily } from "@/lib/daily";
import { promptFor } from "@/lib/prompts";
import { LiveRefresh } from "@/components/LiveRefresh";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [progress, { verses }, books, [today]] = await Promise.all([getProgress(), getBookText(), getBookList(), getDaily(1)]);
  const latest = verses.slice(-5).reverse();
  const written = books.filter((b) => b.verses > 0);
  const pct = Math.min(100, (progress.published / Math.max(1, progress.target_verses)) * 100);
  const left = Math.max(0, progress.target_verses - progress.published);
  const newest = latest[0];
  const open = progress.edition_status !== "frozen" && left > 0;
  const n = (x: number) => x.toLocaleString("en-US");

  return (
    <>
      <SiteHeader />
      <main className="home">
        <section className="hero">
          <LiveRefresh />
          {open ? (
            <>
              <h1>{n(progress.target_verses)} verses.<br />Then the book closes.</h1>
              <p>The internet is writing one book. Add your verse, with no account, and it gets a permanent number.</p>
              <p className="remaining"><strong>{n(left)}</strong> {left === 1 ? "verse" : "verses"} left in the first edition</p>
              <p className="prompt"><small>Today&apos;s prompt</small>{promptFor()}</p>
              <p className="cta">
                <a className="btn primary" href="/read?end&write=1">Claim verse #{n(progress.last_seq + 1)}</a>
                <a className="btn ghost" href="/read">Read it first</a>
              </p>
              {progress.published < 100 && <p className="founders">The first 100 verses are marked as Founding Verses.</p>}
            </>
          ) : (
            <>
              <h1>The first book is full.</h1>
              <p>{n(progress.published)} verses, written by the internet.</p>
              <p className="cta"><a className="btn primary" href="/read">Read the book</a></p>
            </>
          )}
          {newest && (
            <a className="openbook" href="/read?end" aria-label="Open the book at the latest verse" key={newest.id}>
              <span className="leafpage"><small>{newest.book.title} {newest.chapter_no}:{newest.verse_no}</small>{newest.body}</span>
              <span className="leafpage blank"><small>The next verse</small>is yours.</span>
            </a>
          )}
          <div className="meter" role="progressbar" aria-label="First edition progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ width: `${pct}%` }} /></div>
        </section>

        <div className="sheet">
          {today && (
            <section>
              <h2>Verse of the Day</h2>
              <blockquote className="contested">{today.body}</blockquote>
              <p className="center"><a href={`/${today.slug}/${today.chapter_no}/${today.verse_no}`}>{today.title} {today.chapter_no}:{today.verse_no}</a> · <a href="/today">Past days</a> · <a href="/random" rel="nofollow">Surprise me</a></p>
            </section>
          )}
          {latest.length > 0 && (
            <section>
              <h2>Just written</h2>
              <ul className="results">
                {latest.map((v) => (
                  <li key={v.id}><div className="r"><a href={`/${v.book.slug}/${v.chapter_no}/${v.verse_no}`}>{v.book.title} {v.chapter_no}:{v.verse_no}</a></div>{v.body}</li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h2>How it works</h2>
            <p><strong>Write.</strong> One verse every ten minutes, anonymously.</p>
            <p><strong>Keep.</strong> Published verses keep their reference. Disputed ones go to a community vote.</p>
            <p><strong>Print.</strong> At {progress.target_verses.toLocaleString("en-US")} verses the edition is frozen and typeset as a book.</p>
          </section>
          {written.length > 0 && (
            <section>
              <h2>Chapters</h2>
              <p className="center">{written.map((b, i) => <span key={b.slug}>{i > 0 && " · "}<a href={`/${b.slug}`}>{b.title}</a></span>)}</p>
              <p className="center"><a href="/collections">Collections</a> · <a href="/editions">Editions</a> · <a href="/scroll">Read as one scroll</a></p>
            </section>
          )}
          <p className="center"><a href="/donate">Support the book</a></p>
          <p className="lede">A community-created parody, not an authentic religious text.</p>
        </div>
      </main>
    </>
  );
}
