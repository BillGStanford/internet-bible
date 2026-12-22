import type { ReactNode } from "react";
import type { BookVerse } from "@/lib/book";
import { compactCount } from "@/lib/gifs";
import { Ornament } from "./Ornament";

type Props = {
  pageNo: number;
  side: "left" | "right";
  verses: BookVerse[];
  isTail: boolean;
  isActive: boolean;
  cooldownLabel: string | null;
  cooldownMinutes: number;
  editionState: "open" | "full" | "frozen";
  onWrite: () => void;
  onChallenge: (v: { id: string; reference: string }) => void;
  onOpen: (v: BookVerse, view: "main" | "gif") => void;
  stats: Record<string, { u: number; d: number; g: number }>;
  gifsEnabled: boolean;
  pager?: ReactNode;
};

// NOTE: components/BookReader.tsx measures this exact markup (see buildWrap / buildCta there).
// If you change the structure or classes below, change those builders to match.
export function BookPage({ pageNo, side, verses, isTail, isActive, cooldownLabel, cooldownMinutes, editionState, onWrite, onChallenge, onOpen, stats, gifsEnabled, pager }: Props) {
  const first = verses[0];
  const runningHead = first ? `${first.book.title} ${first.chapter_no}` : "";
  const brand = <span className="run-brand">The Internet Bible</span>;
  const chap = <span className="run-chap">{runningHead}</span>;

  return (
    <section className={`leaf ${side}${isActive ? " is-active" : ""}`} aria-label={`Page ${pageNo}`}>
      <article className="page">
        <header className="run">{side === "left" ? <>{brand}{chap}</> : <>{chap}{brand}</>}</header>
        <div className="page-body">
          {verses.map((v) => (
            <div key={v.id} className="vwrap">
              {v.verse_no === 1 && v.chapter_no === 1 && (
                <>
                  <h2 className="book-title">{v.book.title}</h2>
                  {v.book.subtitle && <p className="book-sub">{v.book.subtitle}</p>}
                  <Ornament />
                </>
              )}
              {v.verse_no === 1 && v.chapter_no > 1 && (
                <>
                  <h3 className="chapter-title">Chapter {v.chapter_no}</h3>
                  <Ornament />
                </>
              )}
              <p className="verse" id={`v-${v.book.slug}-${v.chapter_no}-${v.verse_no}`}>
                <span className="vcol">
                  {(stats[v.id]?.u ?? 0) > 0 && (
                    <span className="cite" title={`${stats[v.id].u} upvote${stats[v.id].u === 1 ? "" : "s"}`}>▲{compactCount(stats[v.id].u)}</span>
                  )}
                  <a className="vn vn-link" href={`/${v.book.slug}/${v.chapter_no}/${v.verse_no}`} aria-label={`${v.book.title} ${v.chapter_no}:${v.verse_no}, permanent link`}>{v.verse_no}</a>
                  <span className="vtools">
                    <button type="button" className="flag" title="Challenge this verse" onClick={() => onChallenge({ id: v.id, reference: `${v.book.title} ${v.chapter_no}:${v.verse_no}` })}
                      aria-label={`Challenge ${v.book.title} ${v.chapter_no}:${v.verse_no}`}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
                    </button>
                    {gifsEnabled && (
                      <button type="button" className="gifbtn" title="Send a GIF to this verse" onClick={() => onOpen(v, "gif")}
                        aria-label={`Send a GIF to ${v.book.title} ${v.chapter_no}:${v.verse_no}`}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5" /><path d="M9.5 10.2A2.3 2.3 0 1 0 9.5 13.8V12.2H8.4M12.5 9.3v5.4M15.3 14.7V9.3h3M15.3 12h2.3" /></svg>
                      </button>
                    )}
                  </span>
                </span>
                <span className="vt" role="button" tabIndex={0} title="See what people think"
                  aria-label={`${v.book.title} ${v.chapter_no}:${v.verse_no}: open votes and reactions`}
                  onClick={() => { if (!window.getSelection()?.toString()) onOpen(v, "main"); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(v, "main"); } }}>{v.body}</span>
              </p>
            </div>
          ))}
          {isTail && (
            <div className="vwrap cta">
              <p className="next-up">{editionState === "open" ? "What happens next is up to you." : editionState === "full" ? "This edition has reached its goal." : "This edition is complete and frozen."}</p>
              {editionState !== "open" ? (
                <p className="empty-leaf" style={{ marginTop: 8 }}>{editionState === "full" ? "Moderators are settling the last challenges before the book goes to print." : "The next edition will open soon."} <a href="/progress">See the progress</a>.</p>
              ) : (
                <button type="button" className="write-btn" onClick={onWrite} data-cooling={cooldownLabel ? "true" : "false"}>
                  <span className="t">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                      <path d="M20 4c-6 0-11 4-13 10l-2 6 6-2c6-2 10-7 9-14z" /><path d="M9 15l5-5" />
                    </svg>
                    Write the next verse
                  </span>
                  <span className="s">{cooldownLabel ? `Next verse in ${cooldownLabel}` : `(One verse every ${cooldownMinutes} minutes)`}</span>
                </button>
              )}
            </div>
          )}
        </div>
        {pager}
        <footer className="folio">{pageNo}</footer>
      </article>
    </section>
  );
}
