#!/usr/bin/env node
// Concurrency proof for atomic verse sequencing, cooldown and idempotency.
// Runs against a REAL Supabase/Postgres database. Use a local or scratch project:
//   supabase start && supabase db reset
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=<local service key> npm run test:concurrency
// It inserts real (test) verses, so do NOT point it at production.
import { createClient } from "@supabase/supabase-js";
import { randomUUID, randomBytes } from "node:crypto";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(2); }
if (!/127\.0\.0\.1|localhost/.test(url) && !process.argv.includes("--allow-nonlocal")) {
  console.error(`Refusing to write test verses to ${url}. Pass --allow-nonlocal if this is a scratch project.`);
  process.exit(2);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
const run = randomBytes(4).toString("hex");
const hash = () => randomBytes(32).toString("hex"); // stands in for participantHash()
const submit = (token, body, idem = randomUUID()) =>
  sb.rpc("submit_verse", { p_token_hash: token, p_body: body, p_idem: idem }).then(({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  });

let failures = 0;
const check = (name, cond, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
  if (!cond) failures++;
};

// 1. N different anonymous participants publish at the same instant.
const N = 40;
const results = await Promise.all(Array.from({ length: N }, (_, i) => submit(hash(), `Concurrent verse ${i} of run ${run}.`)));
const ok = results.filter((r) => r.ok);
check(`all ${N} concurrent submissions accepted`, ok.length === N, JSON.stringify(results.filter((r) => !r.ok)));
const seqs = ok.map((r) => r.verse.seq).sort((a, b) => a - b);
check("every publication seq is unique", new Set(seqs).size === ok.length);
check("seqs are contiguous (no phantom gaps)", seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1));
const refs = ok.map((r) => r.verse.reference);
check("every reference (book chapter:verse) is unique", new Set(refs).size === ok.length);
const { data: rows } = await sb.from("verses").select("seq, chapter_no, verse_no, page_no, book_id").in("seq", seqs).order("seq");
let monotone = true;
for (let i = 1; i < rows.length; i++) {
  const a = rows[i - 1], b = rows[i];
  if (a.book_id === b.book_id && (b.chapter_no < a.chapter_no || (b.chapter_no === a.chapter_no && b.verse_no <= a.verse_no))) monotone = false;
}
check("reading order (chapter, verse) follows seq order", monotone);

// 2. One participant fires 12 requests at once: exactly one may win (cooldown is race-proof).
const same = hash();
const burst = await Promise.all(Array.from({ length: 12 }, (_, i) => submit(same, `Burst verse ${i} of run ${run}.`)));
check("same-identity burst: exactly 1 accepted", burst.filter((r) => r.ok).length === 1, JSON.stringify(burst.map((r) => r.error ?? "ok")));
check("same-identity burst: the rest hit the cooldown", burst.filter((r) => r.error === "cooldown").length === 11);
const cd = burst.find((r) => r.error === "cooldown");
check("cooldown response carries a server-side next_eligible_at", Boolean(cd?.next_eligible_at));

// 3. Idempotent retry: same key returns the same verse and does not publish twice.
const t = hash(), idem = randomUUID(), body = `Idempotent verse of run ${run}.`;
const first = await submit(t, body, idem);
const retry = await submit(t, body, idem);
check("idempotent retry returns the original verse", first.ok && retry.ok && retry.replayed && retry.verse.id === first.verse.id);

// 4. Duplicate text from a different identity is declined.
const dup = await submit(hash(), body.toUpperCase());
check("duplicate text (case/punctuation-insensitive) declined", dup.error === "duplicate", JSON.stringify(dup));

// 5. Two identical texts submitted simultaneously by different identities: one wins.
const same2 = `Twin verse of run ${run}.`;
const twins = await Promise.all([submit(hash(), same2), submit(hash(), same2)]);
check("simultaneous identical texts: exactly one published", twins.filter((r) => r.ok).length === 1, JSON.stringify(twins));

// 6. A rejected submission must not burn the cooldown.
const fresh = hash();
const bad = await submit(fresh, "   ");
const good = await submit(fresh, `After a rejected attempt, run ${run}.`);
check("empty submission rejected, then valid one accepted immediately", bad.error === "empty" && good.ok);

console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll concurrency checks passed.");
process.exit(failures ? 1 : 0);
