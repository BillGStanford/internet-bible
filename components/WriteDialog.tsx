"use client";
import { useCallback, useEffect, useRef, useState } from "react";

import { PencilTextarea } from "./PencilTextarea";
import { VerseActions } from "./VerseActions";

export type Published = { reference: string; page_no: number };

type Props = {
  open: boolean;
  onClose: () => void;
  maxLength: number;
  nextReference: string;
  onPublished: (v: Published | null) => void;
  serverClock: { nextEligibleMs: number | null; offsetMs: number };
  setServerClock: (c: { nextEligibleMs: number | null; offsetMs: number }) => void;
  remainingLabel: string | null;
};

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`;
}

export function WriteDialog({ open, onClose, maxLength, nextReference, onPublished, setServerClock, remainingLabel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const keyRef = useRef(newKey());
  const [mine, setMine] = useState<{ path: string; reference: string } | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); setMsg(null); setMine(null); keyRef.current = newKey(); }
    if (!open && d.open) d.close();
  }, [open]);

  const applyClock = useCallback((nextIso: string | null | undefined, serverNowIso: string | undefined) => {
    const offset = serverNowIso ? new Date(serverNowIso).getTime() - Date.now() : 0;
    setServerClock({ nextEligibleMs: nextIso ? new Date(nextIso).getTime() : null, offsetMs: offset });
  }, [setServerClock]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/verses", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, idempotencyKey: keyRef.current }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok) {
        applyClock(data.next_eligible_at, data.server_now);
        setText("");
        if (data.verse) {
          setMsg({ kind: "ok", text: `Published as ${data.verse.reference}.` });
          setMine({ path: `/${data.verse.book_slug}/${data.verse.chapter}/${data.verse.verse}`, reference: data.verse.reference });
          onPublished({ reference: data.verse.reference, page_no: data.verse.page_no });
        } else {
          setMsg({ kind: "ok", text: "Thank you. Your verse is waiting for a moderator and will receive its reference once published." });
          onPublished(null);
        }
        keyRef.current = newKey();
      } else {
        if (data.error === "cooldown") applyClock(data.next_eligible_at, data.server_now);
        setMsg({ kind: "error", text: data.message ?? "Something went wrong. Try again." });
      }
    } catch {
      setMsg({ kind: "error", text: "You appear to be offline. Your text is still here. Try again when you're back." });
    } finally { setBusy(false); }
  }

  const left = maxLength - [...text].length;
  const cooling = remainingLabel !== null;

  return (
    <dialog ref={ref} className="write" onClose={onClose} aria-labelledby="write-h">
      <form onSubmit={submit}>
        <h2 id="write-h">Write the next verse</h2>
        <p className="ref">It will become {nextReference || "the next verse"}, and keep that reference permanently.</p>
        <label htmlFor="verse-text" style={{ position: "absolute", left: -9999 }}>Your verse</label>
        <PencilTextarea id="verse-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={maxLength + 50}
          placeholder="And it came to pass that..." autoFocus />
        <div className="row">
          <span aria-live="polite">{cooling ? `You can write your next verse in ${remainingLabel}.` : "One verse every 10 minutes."}</span>
          <span style={{ color: left < 0 ? "#7a2a14" : undefined }}>{left}</span>
        </div>
        <p className="msg" data-kind={msg?.kind} role="status">{msg?.text ?? ""}</p>
        {mine && (
          <div>
            <p style={{ textAlign: "center" }}>You are now part of the book. <a href={mine.path}>See your verse</a></p>
            <VerseActions path={mine.path} reference={mine.reference} own />
          </div>
        )}
        <div className="actions">
          <button type="button" className="btn plain" onClick={onClose}>Close</button>
          <button type="submit" className="btn primary" disabled={busy || text.trim().length === 0 || left < 0 || cooling}>
            {busy ? "Publishing..." : "Publish verse"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
