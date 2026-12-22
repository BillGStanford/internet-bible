"use client";
import { useEffect, useState } from "react";
import { loadBookmarks, storeBookmarks } from "@/lib/bookmarks";

type Props = { path: string; reference: string; body?: string; embedId?: string; own?: boolean; imageId?: string; shareText?: string };

export function VerseActions({ path, reference, body = "", embedId, own, imageId, shareText }: Props) {
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => { setSaved(loadBookmarks().some((b) => b.path === path)); setNote(""); }, [path]);

  const url = () => `${window.location.origin}${path}`;
  const text = shareText ? shareText : own ? `I just wrote ${reference} of The Internet Bible. It's in the book for good. What would you add?`
    : `${reference}, The Internet Bible`;

  async function copy(value: string, done: string) {
    try { await navigator.clipboard.writeText(value); setNote(done); } catch { setNote(value); }
  }
  function toggle() {
    const list = loadBookmarks();
    const next = saved ? list.filter((b) => b.path !== path) : [{ path, reference, body, savedAt: Date.now() }, ...list];
    if (storeBookmarks(next)) { setSaved(!saved); setNote(saved ? "Removed from Saved." : "Saved on this device only."); }
    else setNote("This browser won't let the site save bookmarks.");
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ text, url: url() }); } catch { /* cancelled */ } }
    else window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url())}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="verse-actions">
      <button type="button" className={own ? "btn primary" : "btn plain"} onClick={share}>Share{own ? " my verse" : ""}</button>
      <button type="button" className="btn plain" onClick={() => copy(url(), "Link copied.")}>Copy link</button>
      {imageId && <a className="btn plain" href={`/og/card?id=${imageId}&style=parchment&format=story&download=1`} rel="nofollow">Get image for Stories and TikTok</a>}
      {!own && <button type="button" className="btn plain" onClick={toggle} aria-pressed={saved}>{saved ? "Saved ✓" : "Bookmark"}</button>}
      {embedId && (
        <button type="button" className="btn plain" onClick={() => copy(`<iframe src="${window.location.origin}/embed/${embedId}" width="100%" height="260" style="border:0;max-width:560px" loading="lazy" title="${reference.replace(/"/g, "")}"></iframe>`, "Embed code copied.")}>Embed</button>
      )}
      <p className="meta" role="status">{note}</p>
    </div>
  );
}
