"use client";
import { useEffect, useRef, useState } from "react";

// Ads are OFF unless NEXT_PUBLIC_ADSENSE_CLIENT is set, and even then nothing from Google loads
// until the visitor clicks "Allow ads". Placed OUTSIDE the reading text only.
const CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT;
const KEY = "ib_ads";

declare global { interface Window { adsbygoogle?: unknown[] } }

export function AdSlot() {
  const [choice, setChoice] = useState<"yes" | "no" | null | undefined>(undefined);
  const pushed = useRef(false);

  useEffect(() => {
    try { const v = localStorage.getItem(KEY); setChoice(v === "yes" || v === "no" ? v : null); } catch { setChoice(null); }
  }, []);

  useEffect(() => {
    if (!CLIENT || choice !== "yes" || pushed.current) return;
    pushed.current = true;
    if (!document.querySelector("script[data-ib-ads]")) {
      const s = document.createElement("script");
      s.async = true; s.crossOrigin = "anonymous"; s.dataset.ibAds = "1";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
      document.head.appendChild(s);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked by an ad blocker: fine */ }
  }, [choice]);

  if (!CLIENT || !SLOT || choice === undefined || choice === "no") return null;

  const set = (v: "yes" | "no") => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } setChoice(v); };
  if (choice === null) {
    return (
      <aside className="ad-note" aria-label="Advertising choice">
        <p>This site is funded by donations and discreet ads outside the book. Allowing ads loads Google AdSense, which may set cookies. Nothing loads unless you agree.</p>
        <button type="button" className="btn small" onClick={() => set("yes")}>Allow ads</button>{" "}
        <button type="button" className="btn small" onClick={() => set("no")}>No thanks</button>
      </aside>
    );
  }
  return (
    <aside className="ad-box" aria-label="Advertisement">
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={CLIENT} data-ad-slot={SLOT} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
