import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { currentModerator } from "@/lib/mod-auth";
import { adminClient } from "@/lib/supabase-server";
import { REASON_LABELS } from "@/lib/permissions";
import { ImportPanel } from "@/components/ImportPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moderation", robots: { index: false, follow: false } };

const TABS = ["queue", "verses", "gifs", "filters", "appeals", "abuse", "audit", "editions", "import", "settings"] as const;
type Tab = (typeof TABS)[number];
const FLASH: Record<string, string> = {
  done: "Done.", error: "Something went wrong.", forbidden: "Your role can't do that.", not_found: "That item no longer exists or changed state.",
  already_voting: "That verse is already in a vote.", duplicate_live: "A live verse with identical text exists.", invalid: "That value isn't valid.",
  nothing_to_reverse: "Nothing to reverse.", target_not_reached: "The edition has not reached its target. Tick \"force\" to freeze early.", outstanding: "Settle held verses, open votes, reports and appeals first (see Queue and Appeals).", no_open_edition: "There is no open edition.", edition_already_open: "An edition is already open.", unknown_setting: "Unknown setting.",
};
type VerseRow = { id: string; seq: number | null; status: string; body: string; flag_reason: string | null; created_at: string; chapter_no: number | null; verse_no: number | null; book: { title: string } | null };
const ref = (v: VerseRow) => (v.book && v.chapter_no ? `${v.book.title} ${v.chapter_no}:${v.verse_no}` : "(no reference yet)");
const VSEL = "id, seq, status, body, flag_reason, created_at, chapter_no, verse_no, book:books(title)";

export default async function Moderation({ searchParams }: { searchParams: Promise<{ tab?: string; flash?: string; q?: string }> }) {
  const mod = await currentModerator();
  if (!mod) redirect("/moderation/login");
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "queue";
  const back = `/moderation?tab=${tab}`;
  const sb = adminClient();
  await sb.rpc("evaluate_due_challenges");

  return (
    <>
      <header className="site-header">
        <a className="brand" href="/moderation"><strong>Moderation</strong><span>{mod.email} · {mod.role}</span></a>
        <nav aria-label="Moderation sections">
          {TABS.filter((t) => (t !== "settings" && t !== "import") || mod.role === "admin").map((t) => (
            <a key={t} href={`/moderation?tab=${t}`} aria-current={t === tab ? "page" : undefined} style={t === tab ? { textDecoration: "underline" } : undefined}>{t}</a>
          ))}
          <form method="post" action="/api/moderation/logout" style={{ display: "inline" }}><button className="linkbtn" type="submit">Sign out</button></form>
        </nav>
      </header>
      <main className="sheet mod">
        {sp.flash && <p role="status" className="flash">{FLASH[sp.flash] ?? sp.flash}</p>}
        {tab === "queue" && <Queue back={back} />}
        {tab === "verses" && <Verses back={back} />}
        {tab === "gifs" && <Gifs back={back} />}
        {tab === "filters" && <Filters back={back} />}
        {tab === "appeals" && <Appeals back={back} />}
        {tab === "abuse" && <Abuse />}
        {tab === "audit" && <Audit q={sp.q ?? ""} />}
        {tab === "editions" && <Editions back={back} isAdmin={mod.role === "admin"} />}
        {tab === "import" && mod.role === "admin" && <ImportPanel />}
        {tab === "settings" && mod.role === "admin" && <Settings back={back} />}
      </main>
    </>
  );
}

async function Queue({ back }: { back: string }) {
  const sb = adminClient();
  const [{ data: pending }, { data: reports }, { data: chs }, { data: decided }] = await Promise.all([
    sb.from("verses").select(VSEL).eq("status", "pending").order("created_at"),
    sb.from("reports").select("id, verse_id, reason, explanation, created_at, verse:verses(" + VSEL + ")").eq("status", "open").order("created_at"),
    sb.from("challenges").select("id, verse_id, reason, source, opened_at, verse:verses(" + VSEL + ")").eq("status", "voting").order("opened_at"),
    sb.from("challenges").select("id, decision, keep_votes, remove_votes, decided_at, verse:verses(" + VSEL + ")").eq("status", "decided").in("decision", ["keep", "remove"]).order("decided_at", { ascending: false }).limit(10),
  ]);
  const counts: Record<string, { keep: number; remove: number }> = {};
  if (chs?.length) {
    const { data: votes } = await sb.from("votes").select("challenge_id, choice").in("challenge_id", (chs as unknown as { id: string }[]).map((c) => c.id));
    for (const v of (votes ?? []) as { challenge_id: string; choice: "keep" | "remove" }[]) {
      (counts[v.challenge_id] ??= { keep: 0, remove: 0 })[v.choice]++;
    }
  }
  const byVerse = new Map<string, { verse: VerseRow; items: { reason: string; explanation: string | null }[] }>();
  for (const r of (reports ?? []) as unknown as { verse_id: string; reason: string; explanation: string | null; verse: VerseRow }[]) {
    const e = byVerse.get(r.verse_id) ?? { verse: r.verse, items: [] };
    e.items.push({ reason: r.reason, explanation: r.explanation });
    byVerse.set(r.verse_id, e);
  }
  return (
    <>
      <h1>Queue</h1>
      <h2>Held for review ({pending?.length ?? 0})</h2>
      {((pending ?? []) as unknown as VerseRow[]).map((v) => (
        <div className="item" key={v.id}>
          <p>{v.body}</p>
          <p className="meta">Flag: {v.flag_reason ?? "none"} · submitted {new Date(v.created_at).toLocaleString()}</p>
          <div className="acts"><ActionForm action="approve_pending" target={v.id} label="Approve and publish" back={back} /><ActionForm action="reject_pending" target={v.id} label="Reject" back={back} danger /></div>
        </div>
      ))}
      <h2>Open reports ({byVerse.size})</h2>
      {[...byVerse.entries()].map(([id, e]) => (
        <div className="item" key={id}>
          <p className="meta">{ref(e.verse)} · {e.items.length} report(s)</p><p>{e.verse.body}</p>
          <ul>{e.items.map((i, k) => <li key={k}>{REASON_LABELS[i.reason] ?? i.reason}{i.explanation ? `: ${i.explanation}` : ""}</li>)}</ul>
          <div className="acts">
            <ActionForm action="refer_to_vote" target={id} label="Send to community vote" back={back} note />
            <ActionForm action="hide" target={id} label="Hide now" back={back} />
            <ActionForm action="remove" target={id} label="Remove" back={back} danger />
            <ActionForm action="dismiss_reports" target={id} label="Dismiss reports" back={back} />
          </div>
        </div>
      ))}
      <h2>In community vote ({chs?.length ?? 0})</h2>
      {((chs ?? []) as unknown as { id: string; verse_id: string; reason: string; source: string; opened_at: string; verse: VerseRow }[]).map((c) => (
        <div className="item" key={c.id}>
          <p className="meta">{ref(c.verse)} · {REASON_LABELS[c.reason] ?? c.reason} · opened {new Date(c.opened_at).toLocaleString()} · Keep {counts[c.id]?.keep ?? 0} / Remove {counts[c.id]?.remove ?? 0}</p>
          <p>{c.verse.body}</p>
          <div className="acts"><ActionForm action="hide" target={c.verse_id} label="Hide now (safety)" back={back} /><ActionForm action="remove" target={c.verse_id} label="Remove" back={back} danger /></div>
        </div>
      ))}
      <h2>Recent decisions</h2>
      {((decided ?? []) as unknown as { id: string; decision: string; keep_votes: number; remove_votes: number; verse: VerseRow }[]).map((d) => (
        <div className="item" key={d.id}>
          <p className="meta">{ref(d.verse)} · {d.decision} · Keep {d.keep_votes} / Remove {d.remove_votes} · verse is {d.verse.status}</p>
          <ActionForm action="reverse_decision" target={d.id} label="Reverse decision (admin)" back={back} note danger />
        </div>
      ))}
    </>
  );
}

async function Verses({ back }: { back: string }) {
  const { data } = await adminClient().from("verses").select(VSEL).neq("status", "pending").order("created_at", { ascending: false }).limit(40);
  return (
    <>
      <h1>Recent verses</h1>
      {((data ?? []) as unknown as VerseRow[]).map((v) => (
        <div className="item" key={v.id}>
          <p className="meta">{ref(v)} · {v.status}</p><p>{v.body}</p>
          <div className="acts">
            {v.status === "published" && <><ActionForm action="hide" target={v.id} label="Hide" back={back} /><ActionForm action="refer_to_vote" target={v.id} label="Send to vote" back={back} note /><ActionForm action="remove" target={v.id} label="Remove" back={back} danger /><ActionForm action="feature" target={v.id} label="Feature" back={back} /><ActionForm action="unfeature" target={v.id} label="Unfeature" back={back} /></>}
            {(v.status === "hidden" || v.status === "removed") && <ActionForm action="restore" target={v.id} label="Restore" back={back} />}
            {v.status === "hidden" && <ActionForm action="remove" target={v.id} label="Remove permanently" back={back} danger />}
          </div>
        </div>
      ))}
    </>
  );
}

async function Filters({ back }: { back: string }) {
  const { data } = await adminClient().from("filtered_terms").select("*").order("term");
  type F = { id: string; term: string; match_type: string; case_sensitive: boolean; action: string; note: string | null };
  const form = (f?: F) => (
    <form method="post" action="/api/moderation/action" className="filterform">
      <input type="hidden" name="action" value="filter_save" /><input type="hidden" name="back" value={back} />
      {f && <input type="hidden" name="id" value={f.id} />}
      <input name="term" defaultValue={f?.term} placeholder="word or phrase" required maxLength={100} aria-label="Term" />
      <select name="match_type" defaultValue={f?.match_type ?? "word"} aria-label="Match type"><option value="word">whole word</option><option value="phrase">whole phrase</option><option value="substring">anywhere (substring)</option></select>
      <select name="filter_action" defaultValue={f?.action ?? "block"} aria-label="Action"><option value="block">block and explain</option><option value="review">hold for review</option></select>
      <label><input type="checkbox" name="case_sensitive" defaultChecked={f?.case_sensitive} /> case-sensitive</label>
      <input name="note" defaultValue={f?.note ?? ""} placeholder="note" maxLength={200} aria-label="Note" />
      <button className="btn small" type="submit">{f ? "Save" : "Add"}</button>
    </form>
  );
  return (
    <>
      <h1>Filtered terms</h1>
      <p className="meta">Matching is case-insensitive unless ticked. Changes apply immediately, without redeploying, and are audit-logged.</p>
      <div className="item"><h2>Add a term</h2>{form()}</div>
      {((data ?? []) as F[]).map((f) => (
        <div className="item" key={f.id}>{form(f)}<ActionForm action="filter_delete" target={f.id} label="Delete" back={back} danger /></div>
      ))}
    </>
  );
}

async function Appeals({ back }: { back: string }) {
  const { data } = await adminClient().from("appeals").select("id, message, created_at, verse:verses(" + VSEL + ")").eq("status", "open").order("created_at");
  return (
    <>
      <h1>Appeals</h1>
      {(data ?? []).length === 0 && <p>No open appeals.</p>}
      {((data ?? []) as unknown as { id: string; message: string; verse: VerseRow }[]).map((a) => (
        <div className="item" key={a.id}>
          <p className="meta">{ref(a.verse)} · {a.verse.status}</p><p>{a.verse.body}</p><p><em>Appeal:</em> {a.message}</p>
          <div className="acts"><ActionForm action="uphold_appeal" target={a.id} label="Uphold (restore)" back={back} note /><ActionForm action="deny_appeal" target={a.id} label="Deny" back={back} note danger /></div>
        </div>
      ))}
    </>
  );
}

async function Abuse() {
  const sb = adminClient();
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [{ data: events }, { data: votes }, { data: flagged }] = await Promise.all([
    sb.from("suspicious_events").select("kind, details, created_at, participant:participants(alias)").order("created_at", { ascending: false }).limit(50),
    sb.from("votes").select("participant_id").gte("created_at", since).limit(5000),
    sb.from("verses").select(VSEL).eq("status", "pending").not("flag_reason", "is", null),
  ]);
  const tally = new Map<string, number>();
  for (const v of (votes ?? []) as { participant_id: string }[]) tally.set(v.participant_id, (tally.get(v.participant_id) ?? 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  return (
    <>
      <h1>Abuse and suspicious activity</h1>
      <p className="meta">Browser tokens are pseudonymous. Heavy voting from one token is worth a look; it is not proof of wrongdoing.</p>
      <h2>Flagged submissions waiting ({flagged?.length ?? 0})</h2><p className="meta">Approve or reject them in the Queue tab.</p>
      <h2>Most votes in the last 24 hours</h2>
      <ul>{top.map(([id, n]) => <li key={id}>token …{id.slice(0, 6)}: {n} votes</li>)}</ul>
      <h2>Triggered limits</h2>
      {((events ?? []) as unknown as { kind: string; details: Record<string, unknown>; created_at: string; participant: { alias: string } | null }[]).map((e, i) => (
        <p className="meta" key={i}>{new Date(e.created_at).toLocaleString()} · {e.kind} · {e.participant?.alias ?? "?"} · {JSON.stringify(e.details)}</p>
      ))}
    </>
  );
}

async function Audit({ q }: { q: string }) {
  let query = adminClient().from("audit_events").select("*").order("created_at", { ascending: false }).limit(100);
  const term = q.replace(/[%,()]/g, " ").trim().slice(0, 60);
  if (term) query = query.or(`action.ilike.%${term}%,actor_label.ilike.%${term}%,target_type.ilike.%${term}%`);
  const { data } = await query;
  return (
    <>
      <h1>Audit log</h1>
      <form method="get" action="/moderation"><input type="hidden" name="tab" value="audit" /><input type="search" name="q" defaultValue={term} placeholder="Search action, actor or target type" aria-label="Search audit log" /></form>
      <p className="meta">Append-only. Entries cannot be edited or deleted, even by administrators.</p>
      <table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>
        {((data ?? []) as { id: number; created_at: string; actor_label: string; action: string; target_type: string | null; target_id: string | null; details: unknown }[]).map((e) => (
          <tr key={e.id}><td>{new Date(e.created_at).toLocaleString()}</td><td>{e.actor_label}</td><td>{e.action}</td><td>{e.target_type}{e.target_id ? ` ${e.target_id.slice(0, 8)}` : ""}</td><td><code>{JSON.stringify(e.details)}</code></td></tr>
        ))}
      </tbody></table>
    </>
  );
}

async function Settings({ back }: { back: string }) {
  const { data } = await adminClient().from("site_settings").select("key, value").order("key");
  return (
    <>
      <h1>Settings (admin)</h1>
      <p className="meta">Changes take effect immediately for new activity. Existing verses keep the references and pages they already have. Every change is audit-logged.</p>
      {((data ?? []) as { key: string; value: unknown }[]).map((s) => (
        <form key={s.key} method="post" action="/api/moderation/action" className="filterform">
          <input type="hidden" name="action" value="setting_set" /><input type="hidden" name="back" value={back} /><input type="hidden" name="key" value={s.key} />
          <code style={{ minWidth: 240 }}>{s.key}</code>
          <input name="value" defaultValue={String(s.value)} aria-label={s.key} />
          <button className="btn small" type="submit">Save</button>
        </form>
      ))}
    </>
  );
}

async function Editions({ back, isAdmin }: { back: string; isAdmin: boolean }) {
  const sb = adminClient();
  const [{ data: eds }, { data: prog }, { count: pending }, { count: votes }, { count: reports }, { count: appeals }] = await Promise.all([
    sb.from("editions").select("number, name, status, target_verses, verse_count, frozen_at, content_hash").order("number"),
    sb.rpc("book_progress"),
    sb.from("verses").select("id", { count: "exact", head: true }).eq("status", "pending"),
    sb.from("challenges").select("id", { count: "exact", head: true }).eq("status", "voting"),
    sb.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    sb.from("appeals").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const open = ((eds ?? []) as { status: string }[]).some((e) => e.status === "open");
  const p = prog as { published: number; target_verses: number };
  return (
    <>
      <h1>Editions</h1>
      <p className="meta">Current edition: {p?.published} of {p?.target_verses} verses. Outstanding before freezing: {pending ?? 0} held verses, {votes ?? 0} open votes, {reports ?? 0} open reports, {appeals ?? 0} open appeals.</p>
      {((eds ?? []) as { number: number; name: string; status: string; verse_count: number | null; frozen_at: string | null; content_hash: string | null }[]).map((e) => (
        <div className="item" key={e.number}>
          <p><strong>{e.name}</strong> · {e.status}{e.verse_count ? ` · ${e.verse_count} verses` : ""}</p>
          {e.content_hash && <p className="meta">SHA-256 {e.content_hash}</p>}
          {e.status === "frozen" && <p className="meta"><a href={`/editions/${e.number}/print`}>print layout</a> · <a href={`/editions/${e.number}/export.json`}>manuscript JSON</a></p>}
        </div>
      ))}
      {isAdmin ? (
        <>
          {open && (
            <form method="post" action="/api/moderation/action" className="filterform item">
              <input type="hidden" name="action" value="freeze_edition" /><input type="hidden" name="back" value={back} />
              <label><input type="checkbox" name="force" /> force (freeze before the target is reached)</label>
              <button className="btn small danger" type="submit">Freeze the open edition</button>
              <span className="meta">Permanent. Requires everything outstanding to be settled.</span>
            </form>
          )}
          {!open && (
            <form method="post" action="/api/moderation/action" className="filterform item">
              <input type="hidden" name="action" value="start_edition" /><input type="hidden" name="back" value={back} />
              <input name="name" placeholder="Second Edition" maxLength={80} aria-label="Edition name" />
              <button className="btn small" type="submit">Start the next edition</button>
            </form>
          )}
        </>
      ) : <p className="meta">Only administrators can freeze or start editions.</p>}
    </>
  );
}

async function Gifs({ back }: { back: string }) {
  const { data } = await adminClient().from("verse_reactions")
    .select("id, preview_url, title, status, created_at, verse:verses(" + VSEL + ")").order("created_at", { ascending: false }).limit(60);
  type R = { id: string; preview_url: string; title: string | null; status: string; created_at: string; verse: VerseRow };
  return (
    <>
      <h1>GIF reactions</h1>
      <p className="meta">Newest 60. Hiding a GIF removes it from the public panel at once; it is audit-logged and can be undone. Images load from the GIF provider.</p>
      {((data ?? []) as unknown as R[]).map((r) => (
        <div className="item" key={r.id} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.preview_url} alt={r.title ?? "GIF"} width={120} loading="lazy" referrerPolicy="no-referrer" style={{ borderRadius: 3, opacity: r.status === "hidden" ? 0.35 : 1 }} />
          <div>
            <p className="meta">{ref(r.verse)} · {r.status} · {new Date(r.created_at).toLocaleString()}</p>
            <p>{r.title}</p>
            <div className="acts">
              {r.status === "visible"
                ? <ActionForm action="hide_reaction" target={r.id} label="Hide" back={back} danger />
                : <ActionForm action="unhide_reaction" target={r.id} label="Unhide" back={back} />}
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
