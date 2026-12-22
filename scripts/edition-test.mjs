#!/usr/bin/env node
// Integration test for edition target, freeze rules, immutability, closed state and the next edition.
// DESTRUCTIVE: it freezes the open edition. Use a LOCAL or scratch database only.
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... SUPABASE_ANON_KEY=... npm run test:edition
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID, createHash } from "node:crypto";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(2); }
if (!/127\.0\.0\.1|localhost/.test(url) && !process.argv.includes("--allow-nonlocal")) { console.error("Refusing: this test freezes an edition. Local/scratch databases only."); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false } });
const run = randomBytes(4).toString("hex");
const tok = () => randomBytes(32).toString("hex");
const call = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); return { data, error }; };
const submit = (body) => call("submit_verse", { p_token_hash: tok(), p_body: body, p_idem: randomUUID() });
let failures = 0;
const check = (name, cond, detail = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`); if (!cond) failures++; };

// a throwaway administrator and a plain moderator
const mkUser = async (role) => {
  const { data, error } = await sb.auth.admin.createUser({ email: `${role}-${run}@example.test`, password: randomBytes(12).toString("hex"), email_confirm: true });
  if (error) throw new Error(error.message);
  await sb.from("moderators").insert({ user_id: data.user.id, role });
  return data.user.id;
};
const admin = await mkUser("admin"), mod = await mkUser("moderator");

const { data: ed } = await sb.from("editions").select("*").eq("status", "open").single();
const { count: have } = await sb.from("verses").select("id", { count: "exact", head: true }).eq("edition_id", ed.id).eq("status", "published");
await sb.from("editions").update({ target_verses: have + 3 }).eq("id", ed.id);

for (let i = 1; i <= 3; i++) check(`verse ${i} of 3 before the target accepted`, (await submit(`Edition test verse ${i} of run ${run}, nothing special.`)).data?.ok === true);
const over = await submit(`One verse too many in run ${run}, for the edition target.`);
check("verse beyond the target is refused with edition_full", /edition_full/.test(over.error?.message ?? ""), JSON.stringify(over));
const { count: after } = await sb.from("verses").select("id", { count: "exact", head: true }).eq("edition_id", ed.id).eq("status", "published");
check("refused verse left no phantom row", after === have + 3);

// outstanding work blocks freezing
const { data: held } = await sb.from("verses").insert({ body: `held ${run}`, body_normalized: `held ${run}`, body_hash: `h${run}`, status: "pending" }).select("id").single();
const blocked = (await call("freeze_edition", { p_actor: admin, p_force: false })).data;
check("freeze refused while a held verse is waiting", blocked?.error === "outstanding" && blocked.held_verses >= 1, JSON.stringify(blocked));
await sb.from("verses").delete().eq("id", held.id);

check("a plain moderator cannot freeze", (await call("freeze_edition", { p_actor: mod, p_force: true })).data?.error === "forbidden");
check("a stranger cannot freeze", (await call("freeze_edition", { p_actor: randomUUID(), p_force: true })).data?.error === "forbidden");

const frozen = (await call("freeze_edition", { p_actor: admin, p_force: false })).data;
check("admin freezes the edition once the target is reached and nothing is outstanding", frozen?.ok === true, JSON.stringify(frozen));

// the snapshot is exact and fingerprinted
const manifest = (await call("edition_manifest", { p_number: ed.number })).data;
const recomputed = createHash("sha256").update(manifest.verses.map((v) => `${v.book_slug} ${v.chapter}:${v.verse} ${v.body}`).join("\n")).digest("hex");
check("manifest hash matches an independent recomputation", recomputed === manifest.edition.content_hash && recomputed === frozen.hash);
check("manifest verse count equals the frozen count", manifest.verses.length === frozen.verses);
const seqs = manifest.verses.map((v) => v.seq);
check("manifest is in publication order", seqs.every((s, i) => i === 0 || s > seqs[i - 1]));

// immutability
const u = await sb.from("edition_verses").update({ body: "tampered" }).eq("edition_id", ed.id);
const d = await sb.from("edition_verses").delete().eq("edition_id", ed.id);
const e1 = await sb.from("editions").update({ name: "tampered" }).eq("id", ed.id);
check("frozen snapshot rejects UPDATE", Boolean(u.error));
check("frozen snapshot rejects DELETE", Boolean(d.error));
check("frozen edition row rejects changes", Boolean(e1.error));

// editing the live verse later does not alter the frozen text
const victim = manifest.verses[0];
await sb.from("verses").update({ status: "hidden" }).eq("seq", victim.seq);
const m2 = (await call("edition_manifest", { p_number: ed.number })).data;
check("hiding a live verse does not change the frozen edition", m2.edition.content_hash === manifest.edition.content_hash && m2.verses.length === manifest.verses.length);
await sb.from("verses").update({ status: "published" }).eq("seq", victim.seq);

// closed between editions, then the next edition continues
const closed = await submit(`Written while no edition is open, run ${run}, so refused.`);
check("writing is refused while no edition is open", /edition_closed/.test(closed.error?.message ?? ""), JSON.stringify(closed));
check("a plain moderator cannot start an edition", (await call("start_next_edition", { p_actor: mod, p_name: "x" })).data?.error === "forbidden");
const next = (await call("start_next_edition", { p_actor: admin, p_name: "Second Edition" })).data;
check("admin starts the next edition", next?.ok === true && next.number === ed.number + 1, JSON.stringify(next));
check("a second open edition cannot be started", (await call("start_next_edition", { p_actor: admin, p_name: "again" })).data?.error === "edition_already_open");
const cont = await submit(`First verse of the next edition, run ${run}, continuing the book.`);
check("writing resumes in the new edition", cont.data?.ok === true, JSON.stringify(cont));
const m3 = (await call("edition_manifest", { p_number: ed.number })).data;
check("frozen edition is unchanged by the new edition", m3.edition.content_hash === manifest.edition.content_hash && m3.verses.length === manifest.verses.length);
check("references keep counting (no renumbering)", cont.data.verse.seq > Math.max(...seqs));
const prog = (await call("book_progress", {})).data;
check("progress now reports the new edition", prog.edition_number === next.number && prog.edition_status === "open");

if (anonKey) {
  const anon = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data: pub } = await anon.rpc("edition_manifest", { p_number: ed.number });
  check("anyone can read a frozen edition manifest", pub?.verses?.length === manifest.verses.length);
  const { error: fe } = await anon.rpc("freeze_edition", { p_actor: admin, p_force: true });
  check("anon cannot call freeze_edition", Boolean(fe));
  const { data: raw, error: re } = await anon.from("edition_verses").select("*").limit(1);
  check("anon cannot read edition_verses directly", Boolean(re) || (raw ?? []).length === 0);
}
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll edition checks passed.");
process.exit(failures ? 1 : 0);
