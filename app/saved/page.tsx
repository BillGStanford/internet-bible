"use client";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { loadBookmarks, loadPosition, storeBookmarks, type Bookmark } from "@/lib/bookmarks";

export default function Saved() {
  const [list, setList] = useState<Bookmark[] | null>(null);
  const [pos, setPos] = useState<string | null>(null);
  useEffect(() => { setList(loadBookmarks()); setPos(loadPosition()); }, []);
  function remove(path: string) {
    const next = (list ?? []).filter((b) => b.path !== path);
    storeBookmarks(next); setList(next);
  }
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <h1>Saved</h1>
        <p className="lede">Kept in this browser only. They don&apos;t follow you to other devices, and clearing site data removes them.</p>
        {pos && <p className="center"><a className="btn primary" href={pos}>Continue reading</a></p>}
        {list === null ? <p className="lede">Loading…</p> : list.length === 0 ? <p className="lede">Nothing saved yet. Tap Bookmark on any verse.</p> : (
          <ul className="results">
            {list.map((b) => (
              <li key={b.path}>
                <div className="r"><a href={b.path}>{b.reference}</a></div>{b.body}{" "}
                <button type="button" className="linkbtn" onClick={() => remove(b.path)} aria-label={`Remove ${b.reference}`}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
