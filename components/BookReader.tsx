"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BookEntry, BookVerse, Progress, VerseStats } from "@/lib/book";
import { clampPage, navBounds, navTarget, spreadLeft } from "@/lib/nav";
import { EST, estimateHeight, lastContentPage, paginate } from "@/lib/paginate";
import { browserClient } from "@/lib/supabase-browser";
import { savePosition } from "@/lib/bookmarks";
import { AdSlot } from "./AdSlot";
import { BookPage } from "./BookPage";
import { ChallengeDialog } from "./ChallengeDialog";
import { Rail } from "./Rail";
import { SiteHeader } from "./SiteHeader";
import { VersePanel } from "./VersePanel";
import { WriteDialog, type Published } from "./WriteDialog";

type Props = {
  initialVerses: BookVerse[]; initialProgress: Progress; initialAnchor: number | "tail" | null;
  books: BookEntry[]; siteUrl: string; readError?: string;
  initialStats: VerseStats; gifsEnabled: boolean; gifProviderName: string;
};
type Anchor = number | "tail" | "landing";
type Metrics = { capL: number; capR: number; ctaH: number; tick: number };

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function fmt(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/* ---- measuring: these builders mirror the markup in BookPage.tsx exactly ---- */
const ORN = '<svg class="orn" viewBox="0 0 210 10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1"><path d="M0 5h88M122 5h88"/><path d="M105 1l4 4-4 4-4-4z"/><path d="M93 5h6M111 5h6"/></svg>';
const FLAG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>';
const GIFICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M9.5 10.2A2.3 2.3 0 1 0 9.5 13.8V12.2H8.4M12.5 9.3v5.4M15.3 14.7V9.3h3M15.3 12h2.3"/></svg>';
const PEN = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M20 4c-6 0-11 4-13 10l-2 6 6-2c6-2 10-7 9-14z"/><path d="M9 15l5-5"/></svg>';

function buildWrap(v: BookVerse): HTMLElement {
  const w = document.createElement("div");
  w.className = "vwrap";
  if (v.verse_no === 1) {
    if (v.chapter_no === 1) {
      const h = document.createElement("h2"); h.className = "book-title"; h.textContent = v.book.title; w.append(h);
      if (v.book.subtitle) { const s = document.createElement("p"); s.className = "book-sub"; s.textContent = v.book.subtitle; w.append(s); }
    } else {
      const h = document.createElement("h3"); h.className = "chapter-title"; h.textContent = `Chapter ${v.chapter_no}`; w.append(h);
    }
    w.insertAdjacentHTML("beforeend", ORN);
  }
  const p = document.createElement("p"); p.className = "verse";
  const col = document.createElement("span"); col.className = "vcol";
  const a = document.createElement("a"); a.className = "vn vn-link"; a.textContent = String(v.verse_no);
  const tools = document.createElement("span"); tools.className = "vtools";
  const b = document.createElement("button"); b.className = "flag"; b.insertAdjacentHTML("beforeend", FLAG);
  const g = document.createElement("button"); g.className = "gifbtn"; g.insertAdjacentHTML("beforeend", GIFICON);
  tools.append(b, g);
  col.append(a, tools);
  const t = document.createElement("span"); t.className = "vt"; t.textContent = v.body;
  p.append(col, t); w.append(p);
  return w;
}

function buildCta(minutes: number): HTMLElement {
  const w = document.createElement("div");
  w.className = "vwrap cta";
  w.innerHTML = `<p class="next-up">What happens next is up to you.</p><button type="button" class="write-btn"><span class="t">${PEN}Write the next verse</span><span class="s">(One verse every ${minutes} minutes)</span></button>`;
  return w;
}

function contentBox(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return {
    h: el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
    w: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
    outerW: el.getBoundingClientRect().width,
  };
}

export function BookReader({ initialVerses, initialProgress, initialAnchor, books, siteUrl, readError, initialStats, gifsEnabled, gifProviderName }: Props) {
  const [verses, setVerses] = useState<BookVerse[]>(initialVerses);
  const [progress, setProgress] = useState<Progress>(initialProgress);
  const [error, setError] = useState<string | null>(readError ?? null);
  const [anchor, setAnchor] = useState<Anchor>(initialAnchor ?? "landing");
  const [isMobile, setIsMobile] = useState(false);
  const [live, setLive] = useState<boolean | null>(null);
  const [turn, setTurn] = useState<"fwd" | "back" | null>(null);
  const [writeOpen, setWriteOpen] = useState(false);
  // "/read?end&write=1" goes straight to the writing desk.
  useEffect(() => {
    const open = initialProgress.edition_status !== "frozen" && initialProgress.published < initialProgress.target_verses;
    if (open && new URLSearchParams(window.location.search).has("write")) setWriteOpen(true);
  }, [initialProgress]);
  const [challenge, setChallenge] = useState<{ id: string; reference: string } | null>(null);
  const [stats, setStats] = useState<VerseStats>(initialStats);
  const [panel, setPanel] = useState<{ verse: BookVerse; view: "main" | "gif" } | null>(null);
  const [clock, setClock] = useState<{ nextEligibleMs: number | null; offsetMs: number }>({ nextEligibleMs: null, offsetMs: 0 });
  const [, tick] = useState(0);
  const [m, setM] = useState<Metrics>({ capL: EST.capL, capR: EST.capR, ctaH: EST.cta, tick: 0 });

  const blockRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const versesRef = useRef(verses); versesRef.current = verses;
  const minutes = Math.round(progress.cooldown_seconds / 60);
  const minutesRef = useRef(minutes); minutesRef.current = minutes;
  const cache = useRef<{ key: string; map: Map<string, { hL: number; hR: number }> }>({ key: "", map: new Map() });

  /* ---------------- measured pagination ---------------- */
  const measure = useCallback(() => {
    const block = blockRef.current;
    if (!block) return;
    const lb = block.querySelector<HTMLElement>(".leaf.left .page-body");
    const rb = block.querySelector<HTMLElement>(".leaf.right .page-body");
    if (!lb || !rb) return;
    const L = contentBox(lb), R = contentBox(rb);
    if (L.h < 120 || L.w < 120 || R.h < 120 || R.w < 120) return;   // not laid out yet

    const key = `${Math.round(L.w)}x${Math.round(R.w)}`;
    const c = cache.current;
    if (c.key !== key) { c.key = key; c.map.clear(); }
    const missing = versesRef.current.filter((v) => !c.map.has(v.id));

    const mk = (outerW: number) => {
      const host = document.createElement("div");
      host.className = "page-body measure";
      host.style.width = `${outerW}px`;
      block.appendChild(host);
      return host;
    };
    const hl = mk(L.outerW), hr = mk(R.outerW);
    const left = missing.map(buildWrap), right = missing.map(buildWrap);
    left.forEach((n) => hl.appendChild(n)); right.forEach((n) => hr.appendChild(n));
    const ctaL = buildCta(minutesRef.current), ctaR = buildCta(minutesRef.current);
    hl.appendChild(ctaL); hr.appendChild(ctaR);
    missing.forEach((v, i) => c.map.set(v.id, { hL: Math.ceil(left[i].getBoundingClientRect().height), hR: Math.ceil(right[i].getBoundingClientRect().height) }));
    const ctaH = Math.ceil(Math.max(ctaL.getBoundingClientRect().height, ctaR.getBoundingClientRect().height));
    hl.remove(); hr.remove();

    setM((prev) => ({ capL: Math.floor(L.h) - 3, capR: Math.floor(R.h) - 3, ctaH, tick: prev.tick + 1 }));
  }, []);

  useIsoLayoutEffect(() => { measure(); }, [measure, verses]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const later = () => { if (timer) clearTimeout(timer); timer = setTimeout(measure, 120); };
    const ro = typeof ResizeObserver !== "undefined" && blockRef.current ? new ResizeObserver(later) : null;
    if (ro && blockRef.current) ro.observe(blockRef.current);
    window.addEventListener("resize", later);
    void document.fonts?.ready.then(measure);                       // web font changes line breaks: measure again
    return () => { if (timer) clearTimeout(timer); ro?.disconnect(); window.removeEventListener("resize", later); };
  }, [measure]);

  const pagesV: BookVerse[][] = useMemo(() => {
    const items = verses.map((v) => {
      const h = cache.current.map.get(v.id);
      const e = { body: v.body, verseNo: v.verse_no, chapterNo: v.chapter_no, hasSubtitle: Boolean(v.book.subtitle) };
      return { id: v.id, hL: h?.hL ?? estimateHeight(e, "L"), hR: h?.hR ?? estimateHeight(e, "R") };
    });
    const ids = paginate(items, { capL: m.capL, capR: m.capR, ctaH: m.ctaH });
    const byId = new Map(verses.map((v) => [v.id, v]));
    return ids.map((p) => p.map((id) => byId.get(id)!));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, m]);

  const total = pagesV.length;
  const page = useMemo(() => {
    if (anchor === "tail") return total;
    if (anchor === "landing") return lastContentPage(pagesV);   // open on the last page that has verses, never an empty one
    const i = pagesV.findIndex((p) => p.some((v) => v.seq >= anchor));
    return i === -1 ? total : i + 1;
  }, [anchor, pagesV, total]);
  const left = spreadLeft(page);
  const leftVerses = pagesV[left - 1] ?? [];
  const rightVerses = pagesV[left] ?? [];

  /* ---------------- data: the database is the source of truth ---------------- */
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/book", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      if (d.readError) { setError(d.readError); return; }      // keep what is on screen
      setError(null); setVerses(d.verses); setProgress(d.progress);
    } catch { /* offline: keep what is on screen, retry on reconnect */ }
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      if (res.ok) setStats(await res.json());
    } catch { /* keep what is shown */ }
  }, []);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void refreshStats(); }, 60_000);
    return () => clearInterval(id);
  }, [refreshStats]);

  const loadCooldown = useCallback(async () => {
    try {
      const res = await fetch("/api/cooldown", { cache: "no-store" });
      if (!res.ok) return;
      const c = await res.json();
      setClock({ nextEligibleMs: c.next_eligible_at ? new Date(c.next_eligible_at).getTime() : null, offsetMs: new Date(c.server_now).getTime() - Date.now() });
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const on = () => setIsMobile(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useEffect(() => { void loadCooldown(); }, [loadCooldown]);

  useEffect(() => {
    const sb = browserClient();
    if (!sb) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const debounced = () => { if (timer) clearTimeout(timer); timer = setTimeout(refresh, 250); };
    const channel = sb.channel("verses-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "verses" }, debounced)
      .subscribe((status) => { setLive(status === "SUBSCRIBED"); if (status === "SUBSCRIBED") refresh(); });
    return () => { if (timer) clearTimeout(timer); void sb.removeChannel(channel); };
  }, [refresh]);

  const anchorFromUrl = useCallback((): Anchor => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("end")) return "tail";
    const v = sp.get("v");
    const mm = v ? /^([a-z0-9-]{1,80})-(\d{1,4})-(\d{1,4})$/.exec(v) : null;
    if (!mm) return "landing";
    const hit = versesRef.current.find((x) => x.book.slug === mm[1] && x.chapter_no === Number(mm[2]) && x.verse_no === Number(mm[3]));
    return hit ? hit.seq : "landing";
  }, []);

  useEffect(() => {
    const wake = () => { if (document.visibilityState === "visible") { refresh(); void refreshStats(); void loadCooldown(); } };
    const pop = () => setAnchor(anchorFromUrl());
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("popstate", pop);
    return () => { document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake); window.removeEventListener("popstate", pop); };
  }, [refresh, refreshStats, loadCooldown, anchorFromUrl]);

  /* ---------------- cooldown countdown (display only; the server decides) ---------------- */
  useEffect(() => {
    if (clock.nextEligibleMs === null) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [clock.nextEligibleMs]);
  const remainingMs = clock.nextEligibleMs === null ? 0 : clock.nextEligibleMs - (Date.now() + clock.offsetMs);
  const remainingLabel = remainingMs > 0 ? fmt(remainingMs) : null;

  /* ---------------- navigation ---------------- */
  const { atStart, atEnd } = navBounds(page, total, isMobile);

  const goTo = useCallback((target: number, dir: "fwd" | "back") => {
    const t = clampPage(target, total);
    const lp = isMobile ? t : spreadLeft(t);
    const followsEnd = t >= total || (!isMobile && spreadLeft(t) === spreadLeft(total));
    const first = pagesV[lp - 1]?.[0];
    const next: Anchor = followsEnd || !first ? "tail" : first.seq;
    setAnchor(next);
    setTurn(dir); setTimeout(() => setTurn(null), 450);
    const url = next === "tail" || !first ? "/read?end" : `/read?v=${first.book.slug}-${first.chapter_no}-${first.verse_no}`;
    window.history.pushState({}, "", url);
    savePosition(url);
  }, [isMobile, pagesV, total]);

  const goNext = useCallback(() => goTo(navTarget(page, "next", isMobile), "fwd"), [goTo, page, isMobile]);
  const goPrev = useCallback(() => { const t = navTarget(page, "prev", isMobile); if (t >= 1) goTo(t, "back"); }, [goTo, page, isMobile]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (writeOpen || challenge || panel) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight" && !atEnd) goNext();
      if (e.key === "ArrowLeft" && !atStart) goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [atEnd, atStart, goNext, goPrev, writeOpen, challenge, panel]);

  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0]?.clientX ?? null; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 55) return;
    if (dx < 0 && !atEnd) goNext();
    if (dx > 0 && !atStart) goPrev();
  };

  const goToTail = useCallback(() => {
    setAnchor("tail");
    setTurn("fwd"); setTimeout(() => setTurn(null), 450);
    window.history.pushState({}, "", "/read?end");
  }, []);

  function onPublished(_v: Published | null) {
    setAnchor("landing");
    window.history.replaceState({}, "", "/read");
    void refresh();
  }

  const shown = isMobile ? (pagesV[page - 1] ?? []) : [...leftVerses, ...rightVerses];
  const currentBook = shown[0]?.book.slug ?? null;
  const lastSeqShown = [...rightVerses, ...leftVerses].at(-1)?.seq ?? 0;
  const editionState = progress.edition_status === "frozen" ? "frozen" : progress.published >= progress.target_verses ? "full" : "open";
  const firstOfLeft = pagesV[left - 1]?.[0];
  const shareUrl = typeof anchor !== "number" || !firstOfLeft ? siteUrl : `${siteUrl}/read?v=${firstOfLeft.book.slug}-${firstOfLeft.chapter_no}-${firstOfLeft.verse_no}`;

  const visibleTail = isMobile ? page === total : left === total || left + 1 === total;
  const showJump = !visibleTail;
  const pager = (cls: string) => (
    <nav className={`pager ${cls}`} aria-label="Page navigation">
      <button type="button" onClick={goPrev} disabled={atStart} aria-label={isMobile ? "Previous page" : "Previous spread"}>← Previous</button>
      <span className="mid">
        {showJump ? (
          <button type="button" className="jump" onClick={goToTail}>
            <span className="jump-long">Go to the page that needs a verse →</span><span className="jump-short">Page that needs you →</span>
          </button>
        ) : (lastSeqShown ? `Verse ${lastSeqShown} of an Unfinished World` : "An Unfinished World")}
      </span>
      <button type="button" onClick={goNext} disabled={atEnd} aria-label={isMobile ? "Next page" : "Next spread"}>Next →</button>
    </nav>
  );

  return (
    <>
      <SiteHeader live={live} />
      <main className="book-wrap">
        {error && <p role="alert" className="flash" style={{ maxWidth: 900, margin: "0 auto 10px", color: "#2a1c12" }}>The verses could not be loaded from the database ({error}). Apply migrations 0008 to 0011, then 0010_final_grants.sql, and reload.</p>}
        <div className="book">
          <div className="block" ref={blockRef} data-turn={turn ?? undefined} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <BookPage pageNo={left} side="left" verses={leftVerses} isTail={total === left}
              isActive={page === left} cooldownLabel={remainingLabel} cooldownMinutes={minutes} editionState={editionState}
              onWrite={() => setWriteOpen(true)} onChallenge={setChallenge}
              onOpen={(v, view) => setPanel({ verse: v, view })} stats={stats} gifsEnabled={gifsEnabled} />
            <BookPage pageNo={left + 1} side="right" verses={rightVerses} isTail={total === left + 1}
              isActive={page === left + 1} cooldownLabel={remainingLabel} cooldownMinutes={minutes} editionState={editionState}
              onWrite={() => setWriteOpen(true)} onChallenge={setChallenge}
              onOpen={(v, view) => setPanel({ verse: v, view })} stats={stats} gifsEnabled={gifsEnabled} pager={pager("pager-in")} />
          </div>
          {pager("pager-out")}
          <Rail books={books} currentBookSlug={currentBook} progress={progress} shareUrl={shareUrl} />
        </div>
        <AdSlot />
      </main>
      <ChallengeDialog verse={challenge} onClose={() => setChallenge(null)} />
      <VersePanel verse={panel ? { id: panel.verse.id, reference: `${panel.verse.book.title} ${panel.verse.chapter_no}:${panel.verse.verse_no}`, body: panel.verse.body } : null}
        startView={panel?.view ?? "main"} gifsEnabled={gifsEnabled} providerName={gifProviderName} onClose={() => setPanel(null)} onChanged={() => void refreshStats()} onChallenge={setChallenge} />
      <WriteDialog target={progress.target_verses} open={writeOpen} onClose={() => setWriteOpen(false)} maxLength={progress.max_length}
        nextReference="" onPublished={onPublished} serverClock={clock} setServerClock={setClock} remainingLabel={remainingLabel} />
    </>
  );
}
