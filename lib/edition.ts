import "server-only";
import { publicClient } from "./supabase-server";

export type ManifestVerse = { seq: number; book_slug: string; book_title: string; book_subtitle: string | null; chapter: number; verse: number; body: string };
export type Manifest = {
  edition: { number: number; name: string; frozen_at: string; content_hash: string; verse_count: number; chapter_count: number };
  verses: ManifestVerse[];
};

export async function getManifest(n: number): Promise<Manifest | null> {
  const { data } = await publicClient().rpc("edition_manifest", { p_number: n });
  return (data as Manifest | null) ?? null;
}

/** Groups the flat, ordered verse list into books and chapters, preserving permanent references. */
export function groupManifest(verses: ManifestVerse[]) {
  const books: { slug: string; title: string; subtitle: string | null; chapters: { chapter: number; verses: ManifestVerse[] }[] }[] = [];
  for (const v of verses) {
    let b = books.at(-1);
    if (!b || b.slug !== v.book_slug) { b = { slug: v.book_slug, title: v.book_title, subtitle: v.book_subtitle, chapters: [] }; books.push(b); }
    let c = b.chapters.at(-1);
    if (!c || c.chapter !== v.chapter) { c = { chapter: v.chapter, verses: [] }; b.chapters.push(c); }
    c.verses.push(v);
  }
  return books;
}
