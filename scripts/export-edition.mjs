#!/usr/bin/env node
// Writes a frozen edition (or a preview of the open one) to JSON for scripts/build-pdf.py.
//   node scripts/export-edition.mjs 1 edition-1.json            frozen edition 1 (needs only the public URL + anon key)
//   node scripts/export-edition.mjs --preview edition-preview.json   current open edition (needs the service-role key)
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const preview = args[0] === "--preview";
const [first, out] = preview ? [null, args[1]] : args;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
if (!url || !out) { console.error("Usage: export-edition.mjs <number> <out.json>  |  export-edition.mjs --preview <out.json>"); process.exit(2); }

if (!preview) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!key) { console.error("Set NEXT_PUBLIC_SUPABASE_ANON_KEY."); process.exit(2); }
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("edition_manifest", { p_number: Number(first) });
  if (error || !data) { console.error(error?.message ?? `Edition ${first} is not frozen or does not exist.`); process.exit(1); }
  writeFileSync(out, JSON.stringify(data, null, 1));
  console.log(`Wrote ${data.verses.length} verses to ${out}. Hash ${data.edition.content_hash}`);
} else {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) { console.error("Preview needs SUPABASE_SERVICE_ROLE_KEY."); process.exit(2); }
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: ed } = await sb.from("editions").select("*").eq("status", "open").single();
  const { data: rows, error } = await sb.from("verses").select("seq, chapter_no, verse_no, body, book:books(slug, title, subtitle)")
    .eq("edition_id", ed.id).eq("status", "published").order("seq").limit(100000);
  if (error) { console.error(error.message); process.exit(1); }
  const verses = rows.map((r) => ({ seq: r.seq, book_slug: r.book.slug, book_title: r.book.title, book_subtitle: r.book.subtitle, chapter: r.chapter_no, verse: r.verse_no, body: r.body }));
  const hash = createHash("sha256").update(verses.map((v) => `${v.book_slug} ${v.chapter}:${v.verse} ${v.body}`).join("\n")).digest("hex");
  const chapters = new Set(verses.map((v) => `${v.book_slug}|${v.chapter}`)).size;
  writeFileSync(out, JSON.stringify({ edition: { number: ed.number, name: `${ed.name} (PREVIEW, not frozen)`, frozen_at: new Date().toISOString(), content_hash: hash, verse_count: verses.length, chapter_count: chapters }, verses }, null, 1));
  console.log(`Wrote PREVIEW of ${verses.length} verses to ${out}. This is NOT the frozen text.`);
}
