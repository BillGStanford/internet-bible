import "server-only";
import { publicClient } from "./supabase-server";

export type BookRow = { id: string; slug: string; title: string; subtitle: string | null };
export type VerseRow = { id: string; seq: number; chapter_no: number; verse_no: number; page_no: number; body: string; published_at: string | null };
type Neighbor = Pick<VerseRow, "chapter_no" | "verse_no" | "body">;

// Every public read goes through a SECURITY DEFINER function (migration 0008), so the site never
// depends on the API roles having direct SELECT on tables. All of them return published content only.
async function rpc<T>(fn: string, args: Record<string, unknown>, fallback: T): Promise<T> {
  const { data, error } = await publicClient().rpc(fn, args);
  if (error) { console.error(`${fn} failed:`, error.message, "(apply migration 0008_public_read_functions.sql)"); return fallback; }
  return (data ?? fallback) as T;
}

export async function getBook(slug: string): Promise<BookRow | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return rpc<BookRow | null>("read_book", { p_slug: slug }, null);
}

export async function getBookList() {
  return rpc<{ slug: string; title: string; subtitle: string | null; chapters: number; verses: number }[]>("read_book_list", {}, []);
}

export async function getOutline(bookId: string): Promise<{ chapter: number; verses: number }[]> {
  return rpc("read_outline", { p_book: bookId }, []);
}

export async function getChapterVerses(bookId: string, chapter: number): Promise<VerseRow[]> {
  return rpc("read_chapter", { p_book: bookId, p_chapter: chapter }, []);
}

export async function getVerseWithNeighbors(bookId: string, chapter: number, verse: number) {
  const r = await rpc<{ verse: VerseRow; prev: Neighbor | null; next: Neighbor | null } | null>(
    "read_verse", { p_book: bookId, p_chapter: chapter, p_verse: verse }, null);
  return r;
}

export async function getVerseById(id: string) {
  return rpc<{ slug: string; book_title: string; chapter_no: number; verse_no: number; body: string } | null>("read_verse_by_id", { p_id: id }, null);
}

export async function getSitemapData() {
  return rpc<{
    books: { slug: string }[];
    chapters: { slug: string; chapter: number; verses: number }[];
    verses: { slug: string; chapter: number; verse: number; body: string; published_at: string | null }[];
  }>("read_sitemap", {}, { books: [], chapters: [], verses: [] });
}

export async function getFeatured(limit = 60) {
  return rpc<{ id: string; chapter_no: number; verse_no: number; body: string; book: { slug: string; title: string } }[]>("read_featured", { p_lim: limit }, []);
}

export async function getEditions() {
  return rpc<{ number: number; name: string; status: string; frozen_at: string | null; verse_count: number | null; chapter_count: number | null; content_hash: string | null }[]>("read_editions", {}, []);
}
