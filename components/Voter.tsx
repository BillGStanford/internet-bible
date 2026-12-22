"use client";
import { useState } from "react";
import { REASON_LABELS } from "@/lib/permissions";

export type Contended = {
  id: string; reference: string; body: string; reason: string;
  keep_votes: number | null; remove_votes: number | null;
};
export type Next = { challenge: Contended | null; remaining: number };

export function Voter({ initial }: { initial: Next }) {
  const [next, setNext] = useState<Next>(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const c = next.challenge;

  async function vote(choice: "keep" | "remove") {
    if (!c || busy) return;
    setBusy(true); setNotice(null);
    try {
      const res = await fetch("/api/contended/vote", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: c.id, choice }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.next) setNext(data.next);
      setNotice(data.ok ? "Vote recorded." : data.notice ?? data.message ?? "Something went wrong.");
    } catch { setNotice("You appear to be offline. Try again when you're back."); }
    finally { setBusy(false); }
  }

  return (
    <div>
      {notice && <p role="status" style={{ textAlign: "center", fontStyle: "italic" }}>{notice}</p>}
      {!c ? (
        <p className="lede" style={{ marginTop: 18 }}>Nothing is contended right now, or you have voted on everything. <a href="/">Back to the book</a>.</p>
      ) : (
        <article aria-live="polite">
          <p className="r" style={{ textAlign: "center" }}>{c.reference} · challenged as “{REASON_LABELS[c.reason] ?? c.reason}”</p>
          <blockquote className="contested">{c.body}</blockquote>
          {c.keep_votes !== null && <p className="lede">Keep {c.keep_votes} · Remove {c.remove_votes}</p>}
          <div className="vote-row">
            <button type="button" className="btn vote keep" onClick={() => vote("keep")} disabled={busy}>Keep this verse</button>
            <button type="button" className="btn vote remove" onClick={() => vote("remove")} disabled={busy}>Remove this verse</button>
          </div>
          <p className="lede" style={{ marginTop: 14 }}>{next.remaining > 1 ? `${next.remaining - 1} more waiting after this one.` : "This is the last one waiting."}</p>
        </article>
      )}
    </div>
  );
}
