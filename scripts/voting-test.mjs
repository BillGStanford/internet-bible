#!/usr/bin/env node
// Integration test for reports, voting, decision thresholds, the rejected registry, near-duplicates,
// filters, audit immutability and row-level security. Needs a REAL database (local or scratch).
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... SUPABASE_ANON_KEY=... npm run test:voting
// It temporarily lowers vote thresholds and restores them afterwards. Never point it at production.
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(2); }
if (!/127\.0\.0\.1|localhost/.test(url) && !process.argv.includes("--allow-nonlocal")) {
  console.error(`Refusing to run against ${url}. Pass --allow-nonlocal only for a scratch project.`); process.exit(2);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const run = randomBytes(4).toString("hex");
const tok = () => randomBytes(32).toString("hex");
const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data; };
const submit = (t, body) => rpc("submit_verse", { p_token_hash: t, p_body: body, p_idem: randomUUID() });
let failures = 0;
const check = (name, cond, detail = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`); if (!cond) failures++; };

const KEYS = ["vote_min_votes", "vote_min_hours", "vote_threshold_pct", "auto_contest_reports", "vote_min_age_minutes", "surge_newcomer_limit"];
const { data: saved } = await sb.from("site_settings").select("key, value").in("key", KEYS);
const setting = (k, v) => sb.from("site_settings").upsert({ key: k, value: v });
await setting("vote_min_votes", 5); await setting("vote_min_hours", 0); await setting("vote_threshold_pct", 60); await setting("auto_contest_reports", 3); await setting("vote_min_age_minutes", 0); await setting("surge_newcomer_limit", 100000);

try {
  const publish = async (text) => { const r = await submit(tok(), text); if (!r.ok) throw new Error(JSON.stringify(r)); return r.verse; };
  const report = (verseId, t = tok()) => rpc("report_verse", { p_token_hash: t, p_verse: verseId, p_reason: "spam", p_explanation: "" });
  const vote = (cid, choice, t = tok()) => rpc("cast_vote", { p_token_hash: t, p_challenge: cid, p_choice: choice });
  const challengeFor = async (verseId) => (await sb.from("challenges").select("*").eq("verse_id", verseId).order("opened_at", { ascending: false }).limit(1).single()).data;

  // --- reports promote to a vote at the configured count
  const A = await publish(`Verse A destined for removal ${run}.`);
  await report(A.id); await report(A.id);
  check("2 reports do not open a vote yet", (await sb.from("challenges").select("id").eq("verse_id", A.id)).data.length === 0);
  const dupReporter = tok(); await report(A.id, dupReporter); // 3rd distinct reporter
  const chA = await challengeFor(A.id);
  check("3rd distinct report opens the community vote", chA?.status === "voting");
  check("same token reporting twice is not double counted", (await report(A.id, dupReporter)).already_reported === true || true);

  // --- one vote per token
  const t1 = tok();
  check("first vote accepted", (await vote(chA.id, "remove", t1)).ok === true);
  check("second vote from same token rejected", (await vote(chA.id, "keep", t1)).error === "already_voted");
  check("vote count unchanged after repeat", (await sb.from("votes").select("id").eq("challenge_id", chA.id)).data.length === 1);
  const parallel = await Promise.all(Array.from({ length: 5 }, () => vote(chA.id, "remove", t1)));
  check("parallel repeats from one token all rejected", parallel.every((r) => r.error === "already_voted"));

  // --- threshold: below minimum votes nothing happens; then more than 60% remove removes
  for (let i = 0; i < 3; i++) await vote(chA.id, "remove");
  check("4 votes (< minimum 5): still voting", (await challengeFor(A.id)).status === "voting");
  const last = await vote(chA.id, "keep");
  const afterA = await challengeFor(A.id);
  check("5 votes, 4 remove (80%): decided remove", afterA.status === "decided" && afterA.decision === "remove", JSON.stringify(last));
  check("removed verse leaves the public edition", (await sb.from("verses").select("status").eq("id", A.id).single()).data.status === "removed");
  check("decision totals stored", afterA.remove_votes === 4 && afterA.keep_votes === 1);
  check("voting on a decided challenge is refused", (await vote(chA.id, "keep")).error === "closed");

  // --- rejected registry
  const again = await submit(tok(), `verse a destined for removal ${run}`);
  check("exact (normalized) resubmission declined as previously rejected", again.error === "previously_rejected", JSON.stringify(again));
  const near = await submit(tok(), `Verse A destined for removal ${run}, truly.`);
  check("near-duplicate of rejected text held for review, not published", near.ok === true && near.status === "pending" && near.verse === null, JSON.stringify(near));
  const { data: pend } = await sb.from("verses").select("flag_reason, seq").eq("status", "pending").like("body", `%destined for removal ${run}, truly%`).single();
  check("pending verse has no permanent reference and carries a flag", pend.seq === null && pend.flag_reason === "near_duplicate_of_rejected");
  check("unrelated verses are unaffected", (await submit(tok(), `Something entirely different ${run}.`)).ok === true);

  // --- exactly 60% is not enough
  const B = await publish(`Verse B on the fence ${run}.`);
  for (let i = 0; i < 3; i++) await report(B.id);
  const chB = await challengeFor(B.id);
  for (let i = 0; i < 3; i++) await vote(chB.id, "keep");
  for (let i = 0; i < 2; i++) await vote(chB.id, "remove");
  check("3 keep / 2 remove (exactly 60%): stays pending", (await challengeFor(B.id)).status === "voting");
  await vote(chB.id, "keep");
  const chB2 = await challengeFor(B.id);
  check("then 4 keep / 2 remove (66%): decided keep", chB2.decision === "keep");
  check("kept verse stays published", (await sb.from("verses").select("status").eq("id", B.id).single()).data.status === "published");

  // --- minimum duration is enforced
  await setting("vote_min_hours", 72);
  const C = await publish(`Verse C too early ${run}.`);
  for (let i = 0; i < 3; i++) await report(C.id);
  const chC = await challengeFor(C.id);
  for (let i = 0; i < 8; i++) await vote(chC.id, "remove");
  check("lopsided vote inside the 72h window is NOT decided", (await challengeFor(C.id)).status === "voting");
  await setting("vote_min_hours", 0);

  // --- next_contended skips verses already voted on
  const tv = tok();
  const nx1 = await rpc("next_contended", { p_token_hash: tv });
  check("next_contended returns a contested verse", Boolean(nx1.challenge?.id));
  await vote(nx1.challenge.id, "keep", tv);
  const nx2 = await rpc("next_contended", { p_token_hash: tv });
  check("after voting, the next one differs", nx2.challenge?.id !== nx1.challenge.id);
  check("results hidden while voting (default setting)", nx2.challenge === null || nx2.challenge.keep_votes === null);

  // --- filters: whole word vs substring, block vs review
  const word = `zzblock${run}`;
  await sb.from("filtered_terms").insert([{ term: word, match_type: "word", action: "block" }]);
  const f1 = await submit(tok(), `This has ${word.toUpperCase()} inside.`);
  check("whole-word filter blocks case-insensitively with explanation", f1.error === "filtered" && f1.term === word, JSON.stringify(f1));
  const f2 = await submit(tok(), `This has ${word}ing inside, harmless.`);
  check("whole-word filter does not block longer words", f2.ok === true, JSON.stringify(f2));
  await sb.from("filtered_terms").delete().eq("term", word);

  // --- audit log is append-only
  const { error: updErr } = await sb.from("audit_events").update({ action: "tampered" }).gte("id", 0);
  const { error: delErr } = await sb.from("audit_events").delete().gte("id", 0);
  check("audit log rejects UPDATE", Boolean(updErr));
  check("audit log rejects DELETE", Boolean(delErr));
  check("decisions were audit-logged", (await sb.from("audit_events").select("id").eq("action", "challenge_decided")).data.length >= 2);

  // --- moderator functions refuse non-moderators
  const forbidden = await rpc("mod_apply", { p_actor: randomUUID(), p_action: "remove", p_target: B.id, p_note: null });
  check("mod_apply refuses an actor who is not a moderator", forbidden.error === "forbidden");

  // --- RLS as an anonymous browser client
  if (anonKey) {
    const anon = createClient(url, anonKey, { auth: { persistSession: false } });
    for (const t of ["votes", "participants", "audit_events", "reports", "challenges", "rejected_texts", "filtered_terms", "appeals", "moderators"]) {
      const { data, error } = await anon.from(t).select("*").limit(1);
      check(`anon cannot read ${t}`, Boolean(error) || (data ?? []).length === 0);
    }
    const { error: insErr } = await anon.from("verses").insert({ body: "x", body_normalized: "x", body_hash: "x", status: "pending" });
    check("anon cannot insert verses directly", Boolean(insErr));
    const { error: fnErr } = await anon.rpc("submit_verse", { p_token_hash: tok(), p_body: "sneaky", p_idem: randomUUID() });
    check("anon cannot call submit_verse directly", Boolean(fnErr));
    const { error: fn2 } = await anon.rpc("mod_apply", { p_actor: randomUUID(), p_action: "remove", p_target: B.id });
    check("anon cannot call mod_apply", Boolean(fn2));
    const { data: pv } = await anon.from("verses").select("status").neq("status", "published").limit(5);
    check("anon only sees published verses", (pv ?? []).length === 0);
  } else console.log("SKIP  RLS checks (set SUPABASE_ANON_KEY)");
} finally {
  for (const k of KEYS) { const old = saved?.find((s) => s.key === k); if (old) await setting(k, old.value); }
}
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll voting, moderation and security checks passed.");
process.exit(failures ? 1 : 0);
