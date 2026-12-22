"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { compactCount } from "@/lib/gifs";
import { DEFAULT_FORMAT, DEFAULT_STYLE, FORMATS, STYLES, isFormat, isStyle, type CardFormat, type CardStyle } from "@/lib/card";

import { VerseActions } from "./VerseActions";
import { refToSlugPath } from "@/lib/bookmarks";

const PREFS_KEY = "ib_card_prefs";

type Reaction = { id: string; gif_url: string; preview_url: string; width: number | null; height: number | null; title: string | null; mine: boolean };
type PanelData = { up: number; down: number; my_vote: number; reactions: Reaction[] };
type GifResult = { id: string; title: string; preview: string; width: number; height: number };

type Props = {
  verse: { id: string; reference: string; body: string } | null;
  startView: "main" | "gif";
  gifsEnabled: boolean;
  providerName: string;
  onClose: () => void;
  onChanged: () => void;
  onChallenge: (v: { id: string; reference: string }) => void;
};

const ratio = (w: number | null, h: number | null) => (w && h ? `${w} / ${h}` : "4 / 3");

export function VersePanel({ verse, startView, gifsEnabled, providerName, onClose, onChanged, onChallenge }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<"main" | "gif" | "card">("main");
  const [cardStyle, setCardStyle] = useState<CardStyle>(DEFAULT_STYLE);
  const [cardFormat, setCardFormat] = useState<CardFormat>(DEFAULT_FORMAT);
  const [imgBusy, setImgBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [data, setData] = useState<PanelData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GifResult[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [gifErr, setGifErr] = useState<string | null>(null);

  useEffect(() => {
    try { const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}"); if (isStyle(p.style)) setCardStyle(p.style); if (isFormat(p.format)) setCardFormat(p.format); } catch { /* defaults */ }
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function");
  }, []);
  const savePrefs = (style: CardStyle, format: CardFormat) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ style, format })); } catch { /* private mode */ } };

  const fm = FORMATS[cardFormat as CardFormat];
  const cardUrl = (download: boolean) =>
    `/og/card?id=${encodeURIComponent(verse?.id ?? "")}&style=${cardStyle}&format=${cardFormat}${download ? "&download=1" : ""}`;

  async function fetchCard(): Promise<{ blob: Blob; name: string } | null> {
    const res = await fetch(cardUrl(true), { cache: "force-cache" });
    if (!res.ok) { setMsg("The image couldn't be made right now. Try again in a moment."); return null; }
    const cd = res.headers.get("content-disposition") ?? "";
    return { blob: await res.blob(), name: /filename="([^"]+)"/.exec(cd)?.[1] ?? "internet-bible-verse.png" };
  }
  async function saveImage() {
    if (!verse || imgBusy) return;
    setImgBusy(true); setMsg("Preparing your image…");
    try {
      const r = await fetchCard(); if (!r) return;
      const a = document.createElement("a"); const url = URL.createObjectURL(r.blob);
      a.href = url; a.download = r.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      setMsg(`Saved ${r.name}`);
    } catch { setMsg("You appear to be offline."); } finally { setImgBusy(false); }
  }
  async function shareImage() {
    if (!verse || imgBusy) return;
    setImgBusy(true); setMsg("Preparing your image…");
    try {
      const r = await fetchCard(); if (!r) return;
      const file = new File([r.blob], r.name, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: verse.reference, text: `${verse.reference}: The Internet Bible` }); setMsg(null); }
      else { setMsg("Sharing images isn't supported here, so use Download."); }
    } catch (e) { if ((e as Error)?.name !== "AbortError") setMsg("Couldn't share the image."); else setMsg(null); } finally { setImgBusy(false); }
  }

  const load = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/verse-panel?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) { setMsg("This verse is no longer available."); return; }
      setData(await res.json());
    } catch { setMsg("You appear to be offline."); }
  }, []);

  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (verse && !d.open) { d.showModal(); setData(null); setMsg(null); setView(startView); setQ(""); setResults([]); setNext(null); setGifErr(null); void load(verse.id); }
    if (!verse && d.open) d.close();
  }, [verse, startView, load]);

  const search = useCallback(async (query: string, pos: string, append: boolean) => {
    setSearching(true); setGifErr(null);
    try {
      const res = await fetch(`/api/gifs/search?q=${encodeURIComponent(query)}${pos ? `&pos=${encodeURIComponent(pos)}` : ""}`, { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setGifErr(j.message ?? "GIF search isn't available right now."); if (!append) setResults([]); return; }
      setResults((prev) => (append ? [...prev, ...j.gifs] : j.gifs)); setNext(j.next ?? null);
      if (!append && j.gifs.length === 0) setGifErr("No GIFs found. Try other words.");
    } catch { setGifErr("You appear to be offline."); }
    finally { setSearching(false); }
  }, []);

  // trending on entering the picker, then debounced search as you type
  useEffect(() => {
    if (view !== "gif" || !verse) return;
    const t = setTimeout(() => void search(q.trim(), "", false), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [view, q, verse, search]);

  async function vote(value: 1 | -1) {
    if (!verse || !data || busy) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/verse-vote", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verseId: verse.id, value: data.my_vote === value ? 0 : value }) });
      const j = await res.json().catch(() => ({}));
      if (j.ok) { setData({ ...data, up: j.up, down: j.down, my_vote: j.my_vote }); onChanged(); }
      else setMsg(j.message ?? "Something went wrong.");
    } catch { setMsg("You appear to be offline."); }
    finally { setBusy(false); }
  }

  async function sendGif(g: GifResult) {
    if (!verse || busy) return;
    setBusy(true); setGifErr(null);
    try {
      const res = await fetch("/api/reactions", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "add", verseId: verse.id, gifId: g.id }) });
      const j = await res.json().catch(() => ({}));
      if (j.ok) { setView("main"); setMsg("GIF sent."); await load(verse.id); onChanged(); }
      else setGifErr(j.message ?? "That GIF couldn't be sent.");
    } catch { setGifErr("You appear to be offline."); }
    finally { setBusy(false); }
  }

  async function removeGif(id: string) {
    if (!verse || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/reactions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "remove", id }) });
      if (res.ok) { await load(verse.id); onChanged(); }
    } finally { setBusy(false); }
  }

  return (
    <dialog ref={ref} className="write panel-dialog" onClose={onClose} aria-labelledby="panel-h">
      <div className="panel">
        <h2 id="panel-h">{verse?.reference}</h2>
        <blockquote className="panel-verse">{verse?.body}</blockquote>

        {view === "main" && (
          <>
            <div className="vote-pair" role="group" aria-label="Rate this verse">
              <button type="button" className="vbtn" aria-pressed={data?.my_vote === 1} disabled={!data || busy} onClick={() => vote(1)}>
                <span aria-hidden="true">▲</span> Upvote <b>{data ? compactCount(data.up) : "–"}</b>
              </button>
              <button type="button" className="vbtn" aria-pressed={data?.my_vote === -1} disabled={!data || busy} onClick={() => vote(-1)}>
                <span aria-hidden="true">▼</span> Downvote <b>{data ? compactCount(data.down) : "–"}</b>
              </button>
            </div>
            <h3 className="panel-h3">What people are thinking</h3>
            <div className="panel-scroll">
              {!data && !msg && <p className="meta">Loading…</p>}
              {data && data.reactions.length === 0 && <p className="meta">No reactions yet.{gifsEnabled ? " Be the first to send a GIF." : ""}</p>}
              <div className="gifgrid">
                {data?.reactions.map((r) => (
                  <figure key={r.id} className="gifcell">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.gif_url} alt={r.title ?? "GIF reaction"} loading="lazy" referrerPolicy="no-referrer" style={{ aspectRatio: ratio(r.width, r.height) }} />
                    {r.mine && <button type="button" className="gifx" onClick={() => removeGif(r.id)} aria-label="Remove your GIF" title="Remove your GIF">×</button>}
                  </figure>
                ))}
              </div>
            </div>
            {verse && <VerseActions path={refToSlugPath(verse.reference)} reference={verse.reference} body={verse.body} />}
            <p className="msg" role="status">{msg ?? ""}</p>
            <div className="actions">
              <button type="button" className="btn primary" onClick={saveImage} disabled={imgBusy || !verse}>{imgBusy ? "Preparing…" : "Save as image"}</button>
              <button type="button" className="btn plain" onClick={() => { setMsg(null); setView("card"); }}>Style &amp; size</button>
              {gifsEnabled && <button type="button" className="btn plain" onClick={() => setView("gif")}>Send a GIF</button>}
              <button type="button" className="btn plain" onClick={() => { if (verse) { onClose(); onChallenge({ id: verse.id, reference: verse.reference }); } }}>Challenge this verse</button>
              <button type="button" className="btn plain" onClick={onClose}>Close</button>
            </div>
          </>
        )}

        {view === "gif" && (
          <>
            <label htmlFor="gif-q" style={{ position: "absolute", left: -9999 }}>Search GIFs</label>
            <input id="gif-q" type="search" className="gif-q" placeholder="Search GIFs…" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} autoFocus />
            <div className="panel-scroll">
              <div className="gifgrid picker">
                {results.map((g) => (
                  <button type="button" key={g.id} className="gifcell pick" onClick={() => sendGif(g)} disabled={busy} aria-label={`Send GIF: ${g.title}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.preview} alt="" loading="lazy" referrerPolicy="no-referrer" style={{ aspectRatio: ratio(g.width, g.height) }} />
                  </button>
                ))}
              </div>
              {searching && <p className="meta">Searching…</p>}
              {gifErr && <p className="msg" data-kind="error" role="alert">{gifErr}</p>}
              {next && !searching && <p style={{ textAlign: "center" }}><button type="button" className="btn small" onClick={() => void search(q.trim(), next, true)}>More</button></p>}
            </div>
            <p className="meta" style={{ textAlign: "center" }}>Powered by {providerName}. Choosing a GIF sends it to this verse for everyone to see.</p>
            <div className="actions"><button type="button" className="btn plain" onClick={() => setView("main")}>Back</button></div>
          </>
        )}
        {view === "card" && (
          <>
            <fieldset className="chips" aria-label="Card style">
              {STYLES.map((st) => (
                <label key={st.id} className="chip" data-on={cardStyle === st.id}>
                  <input type="radio" name="card-style" checked={cardStyle === st.id} onChange={() => { setCardStyle(st.id); savePrefs(st.id, cardFormat); }} /> {st.label}
                </label>
              ))}
            </fieldset>
            <fieldset className="chips" aria-label="Card size">
              {(Object.keys(FORMATS) as CardFormat[]).map((f) => (
                <label key={f} className="chip" data-on={cardFormat === f} title={FORMATS[f].hint}>
                  <input type="radio" name="card-format" checked={cardFormat === f} onChange={() => { setCardFormat(f); savePrefs(cardStyle, f); }} /> {FORMATS[f].label}
                </label>
              ))}
            </fieldset>
            <p className="meta" style={{ margin: 0 }}>{fm.hint}{cardFormat === "story" ? " · text kept clear of the app buttons" : ""}</p>
            <div className="card-preview" style={{ aspectRatio: `${fm.w} / ${fm.h}` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={cardUrl(false)} src={cardUrl(false)} alt={`${verse?.reference} as a ${cardStyle} card`} />
            </div>
            <p className="msg" role="status">{msg ?? ""}</p>
            <div className="actions">
              <button type="button" className="btn primary" onClick={saveImage} disabled={imgBusy}>{imgBusy ? "Preparing…" : "Download image"}</button>
              {canShare && <button type="button" className="btn plain" onClick={shareImage} disabled={imgBusy}>Share…</button>}
              <button type="button" className="btn plain" onClick={() => { setMsg(null); setView("main"); }}>Back</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
