"use client";
import { useRef, useState } from "react";

type Row = { i: number; status: string; reason: string | null; preview: string; reference: string | null };
type Result = {
  ok: boolean; message?: string; commit?: boolean; batch?: string; total?: number; published?: number; held?: number; skipped?: number;
  skipped_by_reason?: Record<string, number>; edition_room_after?: number; shown?: number; results?: Row[];
  parsed?: number; problems?: { index: number; reason: string }[]; problemCount?: number;
};

const SAMPLE = `[
  "And on the first day the people refreshed the page.",
  { "text": "And someone said, \\"Just one more tab.\\"", "author": "ada", "created_at": "2025-11-02T18:30:00Z" }
]`;
const REASONS: Record<string, string> = {
  duplicate: "already in the book", duplicate_in_file: "repeated in this file", previously_rejected: "previously voted out", filtered: "blocked by a filter",
  too_long: "over the length limit", empty: "empty", edition_full: "edition is full",
};
const LABEL: Record<string, string> = { would_publish: "will publish", published: "published", would_hold: "will be held for review", held: "held for review", skipped: "skipped" };

export function ImportPanel() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [applyFilters, setApplyFilters] = useState(true);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [previewedFor, setPreviewedFor] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    if (f.size > 3_000_000) { setRes({ ok: false, message: "That file is over 3 MB. Split it." }); return; }
    setFileName(f.name); setText(await f.text()); setRes(null); setPreviewedFor(null);
  }

  async function run(commit: boolean) {
    setBusy(true); setRes(null);
    try {
      const r = await fetch("/api/moderation/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ json: text, commit, applyFilters }) });
      const j: Result = await r.json().catch(() => ({ ok: false, message: "Unexpected response from the server." }));
      setRes(j); setPreviewedFor(j.ok && !commit ? `${text.length}:${applyFilters}` : null);
    } catch { setRes({ ok: false, message: "Network error. Nothing was imported." }); }
    finally { setBusy(false); }
  }

  const canCommit = Boolean(res?.ok && !res.commit && previewedFor === `${text.length}:${applyFilters}` && ((res.published ?? 0) + (res.held ?? 0)) > 0);

  return (
    <>
      <h1>Import verses</h1>
      <p className="meta">Add verses people wrote before launch, or any time. They go through the same checks as live writing and are published in file order, so the book assigns their permanent references. Nothing is saved until you press Import.</p>
      <div className="item">
        <label htmlFor="imp-file"><strong>JSON file</strong> (up to 2,000 verses, 3 MB)</label><br />
        <input id="imp-file" ref={fileRef} type="file" accept=".json,application/json" onChange={onFile} />
        {fileName && <span className="meta"> {fileName}</span>}
        <p className="meta" style={{ marginTop: 10 }}>Or paste it here:</p>
        <textarea value={text} onChange={(e) => { setText(e.target.value); setRes(null); setPreviewedFor(null); }} rows={9} spellCheck={false}
          placeholder={SAMPLE} aria-label="Verses as JSON"
          style={{ width: "100%", font: "0.85rem ui-monospace, Menlo, Consolas, monospace", padding: 8, border: "1px solid #a8956f", background: "rgba(244,235,212,0.8)", borderRadius: 3 }} />
        <p className="meta">Accepted: a list of strings, a list of objects with <code>text</code> (or body, verse, content, message), optional <code>author</code> and <code>created_at</code>, or <code>{"{ \"verses\": [ … ] }"}</code>.</p>
        <label style={{ display: "block", margin: "8px 0" }}>
          <input type="checkbox" checked={applyFilters} onChange={(e) => { setApplyFilters(e.target.checked); setPreviewedFor(null); }} /> Apply the word filters and near-duplicate review (recommended)
        </label>
        <div className="acts">
          <button type="button" className="btn small" disabled={busy || !text.trim()} onClick={() => run(false)}>{busy ? "Working…" : "Preview (saves nothing)"}</button>
          <button type="button" className="btn small danger" disabled={busy || !canCommit} onClick={() => { if (confirm(`Import now? ${(res?.published ?? 0)} verses will be published and ${(res?.held ?? 0)} held for review.`)) void run(true); }}>
            Import{canCommit ? ` ${(res?.published ?? 0) + (res?.held ?? 0)} verses` : ""}
          </button>
        </div>
      </div>

      {res && !res.ok && <p role="alert" className="flash" style={{ color: "#7a2a14" }}>{res.message}</p>}
      {res?.ok && (
        <div className="item" role="status">
          <h2>{res.commit ? "Imported" : "Preview"}: {res.total} verses read</h2>
          <p>{res.commit ? "Published" : "Will publish"}: <strong>{res.published}</strong> · {res.commit ? "Held for review" : "Will be held for review"}: <strong>{res.held}</strong> · Skipped: <strong>{res.skipped}</strong></p>
          {res.skipped_by_reason && Object.keys(res.skipped_by_reason).length > 0 && (
            <p className="meta">Skipped because: {Object.entries(res.skipped_by_reason).map(([k, n]) => `${n} ${REASONS[k] ?? k}`).join(", ")}</p>
          )}
          {(res.problemCount ?? 0) > 0 && <p className="meta">{res.problemCount} entr{res.problemCount === 1 ? "y was" : "ies were"} not text and ignored (e.g. #{res.problems?.slice(0, 5).map((p) => p.index).join(", #")}).</p>}
          {res.commit && <p className="meta">Held verses are in the Queue tab for review. Batch {res.batch}. Recorded in the audit log.</p>}
          {!res.commit && (res.published ?? 0) > 0 && <p className="meta">Room left in this edition after import: {res.edition_room_after}.</p>}
          <table><thead><tr><th>#</th><th>Result</th><th>Verse</th></tr></thead><tbody>
            {res.results?.map((r) => (
              <tr key={r.i}><td>{r.i}</td>
                <td>{LABEL[r.status] ?? r.status}{r.reason ? `: ${REASONS[r.reason.split(":")[0]] ?? r.reason}${r.reason.includes(":") ? ":" + r.reason.split(":").slice(1).join(":") : ""}` : ""}{r.reference ? ` (${r.reference})` : ""}</td>
                <td>{r.preview}{r.preview.length >= 90 ? "…" : ""}</td></tr>
            ))}
          </tbody></table>
          {(res.total ?? 0) > (res.shown ?? 0) && <p className="meta">Showing the first {res.shown}. Totals above cover all {res.total}.</p>}
        </div>
      )}
    </>
  );
}
