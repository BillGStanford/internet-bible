import "server-only";
import { publicClient } from "./supabase-server";

export type Progress = {
  published: number; chapters: number; last_seq: number; target_verses: number; target_chapters: number;
  verses_per_page: number; cooldown_seconds: number; max_length: number;
  edition_number?: number; edition_name?: string; edition_status?: "open" | "frozen";
};
export type BookEntry = { slug: string; title: string; has_content: boolean };
export type BookVerse = {
  id: string; seq: number; chapter_no: number; verse_no: number; body: string;
  book: { slug: string; title: string; subtitle: string | null };
};

const EMPTY_PROGRESS: Progress = {
  published: 0, chapters: 0, last_seq: 0, target_verses: 1000, target_chapters: 50,
  verses_per_page: 10, cooldown_seconds: 600, max_length: 500,
};

export async function getProgress(): Promise<Progress> {
  const { data, error } = await publicClient().rpc("book_progress");
  if (error || !data) return EMPTY_PROGRESS;
  return data as Progress;
}

/** All published verses in reading order. The browser paginates them by measured height. */
export async function getBookText(): Promise<{ verses: BookVerse[]; error?: string }> {
  const { data, error } = await publicClient().rpc("read_book_text", { p_limit: 5000 });
  if (error) {
    console.error("getBookText: could not read verses:", error.message, "(apply migrations 0008-0011 and 0010_final_grants.sql)");
    return { verses: [], error: error.message };
  }
  return { verses: (data ?? []) as BookVerse[] };
}

export async function getBooks(): Promise<BookEntry[]> {
  const { data } = await publicClient().rpc("book_toc");
  return ((data ?? []) as { slug: string; title: string; has_content: boolean }[]).map((b) => ({
    slug: b.slug, title: b.title, has_content: b.has_content,
  }));
}

export type VerseStats = Record<string, { u: number; d: number; g: number }>;

export async function getVerseStats(): Promise<VerseStats> {
  const { data, error } = await publicClient().rpc("read_verse_stats");
  if (error) { console.error("getVerseStats:", error.message, "(apply migration 0012_verse_votes_and_gifs.sql)"); return {}; }
  return (data ?? {}) as VerseStats;
}
