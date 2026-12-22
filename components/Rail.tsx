"use client";
import { useState } from "react";
import type { BookEntry, Progress } from "@/lib/book";

type Props = { books: BookEntry[]; currentBookSlug: string | null; progress: Progress; shareUrl: string };

export function Rail({ books, currentBookSlug, progress, shareUrl }: Props) {
  const [copied, setCopied] = useState(false);
  const pct = Math.min(100, Math.round((progress.published / Math.max(1, progress.target_verses)) * 1000) / 10);

  async function copy() {
    try { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  }
  async function nativeShare() {
    if (navigator.share) { try { await navigator.share({ title: "The Internet Bible", url: shareUrl }); } catch { /* cancelled */ } }
    else copy();
  }
  const tweet = `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent("The Internet Bible: a book the whole internet is writing together.")}`;

  return (
    <aside className="rail" aria-label="Book navigation">
      <form action="/search" role="search">
        <label className="sr-only" htmlFor="rail-q" style={{ position: "absolute", left: -9999 }}>Search verses and chapters</label>
        <input id="rail-q" name="q" type="search" placeholder="Search verses, chapters..." autoComplete="off" maxLength={120} />
      </form>
      <nav aria-label="Table of contents" id="contents">
        <h2>Table of contents</h2>
        <ul>
          {books.map((b) => (
            <li key={b.slug} aria-current={b.slug === currentBookSlug ? "true" : undefined}>
              {b.has_content ? <a href={`/read?book=${b.slug}`}>{b.title}</a> : <span title="No verses yet">{b.title}</span>}
            </li>
          ))}
        </ul>
      </nav>
      <div className="progress-line" aria-label="First edition progress">
        {progress.published.toLocaleString()} of {progress.target_verses.toLocaleString()} verses
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="share">
        <h2>Share this page</h2>
        <button type="button" onClick={copy}>{copied ? "Link copied" : "Copy link"}</button>
        <a href={tweet} target="_blank" rel="noopener noreferrer">Share on X</a>
        <button type="button" onClick={nativeShare}>Share</button>
      </div>
      <p className="promise">No account required.<br />No tracking.<br />Just write.</p>
    </aside>
  );
}
