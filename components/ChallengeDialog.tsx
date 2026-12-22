"use client";
import { useEffect, useRef, useState } from "react";
import { REASON_LABELS } from "@/lib/permissions";

type Props = { verse: { id: string; reference: string } | null; onClose: () => void };

export function ChallengeDialog({ verse, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("off_topic");
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (verse && !d.open) { d.showModal(); setMsg(null); setExplanation(""); }
    if (!verse && d.open) d.close();
  }, [verse]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!verse || busy) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/challenge", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verseId: verse.id, reason, explanation }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok) { setMsg({ kind: "ok", text: data.already ? "You've already challenged this verse. Thank you." : "Challenge sent. If enough readers agree, it goes to a community vote." }); setTimeout(onClose, 2200); }
      else setMsg({ kind: "error", text: data.message ?? "Something went wrong." });
    } catch { setMsg({ kind: "error", text: "You appear to be offline. Try again when you're back." }); }
    finally { setBusy(false); }
  }

  return (
    <dialog ref={ref} className="write" onClose={onClose} aria-labelledby="chal-h">
      <form onSubmit={submit}>
        <h2 id="chal-h">Challenge this verse</h2>
        <p className="ref">{verse?.reference}</p>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ position: "absolute", left: -9999 }}>Reason</legend>
          {Object.entries(REASON_LABELS).map(([k, label]) => (
            <label key={k} style={{ display: "block", padding: "3px 0", fontSize: "1.1rem" }}>
              <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} /> {label}
            </label>
          ))}
        </fieldset>
        <label htmlFor="chal-x" style={{ position: "absolute", left: -9999 }}>Explanation (optional)</label>
        <textarea id="chal-x" value={explanation} maxLength={300} onChange={(e) => setExplanation(e.target.value)}
          placeholder="Optional: a short explanation" style={{ minHeight: 80 }} />
        <p className="msg" data-kind={msg?.kind} role="status">{msg?.text ?? ""}</p>
        <div className="actions">
          <button type="button" className="btn plain" onClick={onClose}>Close</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? "Sending..." : "Send challenge"}</button>
        </div>
      </form>
    </dialog>
  );
}
