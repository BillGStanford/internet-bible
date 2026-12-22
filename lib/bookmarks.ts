// Bookmarks and reading position live only in this browser. Nothing is sent to the server.
export type Bookmark = { path: string; reference: string; body: string; savedAt: number };
const KEY = "ib_bookmarks";
const POS = "ib_position";

export function loadBookmarks(): Bookmark[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((b): b is Bookmark => typeof b?.path === "string" && /^\/(?!\/)/.test(b.path) && typeof b.reference === "string") : [];
  } catch { return []; }
}
export function storeBookmarks(list: Bookmark[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500))); return true; } catch { return false; }
}
export function savePosition(url: string): void {
  try { localStorage.setItem(POS, url); } catch { /* private mode */ }
}
export function loadPosition(): string | null {
  try { const p = localStorage.getItem(POS); return p?.startsWith("/read") ? p : null; } catch { return null; }
}
/** "The Book of Love 2:5" -> "/the-book-of-love/2/5" (slugs are the slugified titles). */
export function refToSlugPath(reference: string): string {
  const m = /^(.*) (\d+):(\d+)$/.exec(reference);
  if (!m) return "/read";
  const slug = m[1].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `/${slug}/${m[2]}/${m[3]}`;
}
