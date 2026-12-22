"use client";
import { useState } from "react";

export function AppealForm({ verseId }: { verseId: string }) {
  const [text, setText] = useState(""); const [msg, setMsg] = useState<string | null>(null); const [done, setDone] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/appeal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ verseId, message: text }) });
    const d = await res.json().catch(() => ({}));
    if (d.ok) { setDone(true); setMsg("Appeal sent. A moderator will review it."); } else setMsg(d.message ?? "Something went wrong.");
  }
  if (done) return <p role="status">{msg}</p>;
  return (
    <form onSubmit={send}>
      <label htmlFor={`a-${verseId}`} style={{ position: "absolute", left: -9999 }}>Why should this verse return?</label>
      <textarea id={`a-${verseId}`} value={text} maxLength={600} onChange={(e) => setText(e.target.value)} placeholder="Why should this verse return?"
        style={{ width: "100%", boxSizing: "border-box", font: "inherit", minHeight: 70, padding: 8 }} />
      <button className="btn primary" type="submit" disabled={!text.trim()} style={{ marginTop: 6 }}>Send appeal</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}
