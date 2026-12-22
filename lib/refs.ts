// Permanent reference helpers: "Genesis 1:3", slugs, and parsing search input.

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatReference(bookTitle: string, chapter: number, verse: number): string {
  return `${bookTitle} ${chapter}:${verse}`;
}

export type ParsedReference = { bookSlug: string; chapter: number; verse: number | null };

/** Parses "Genesis 1:3", "genesis 1", "the book of memes 2:5". Returns null if it is not a reference. */
export function parseReference(input: string): ParsedReference | null {
  const m = input.trim().match(/^(.+?)\s+(\d{1,4})(?:\s*[:.]\s*(\d{1,4}))?$/);
  if (!m) return null;
  const bookSlug = slugify(m[1]);
  if (!bookSlug) return null;
  return { bookSlug, chapter: Number(m[2]), verse: m[3] ? Number(m[3]) : null };
}

/** Page number -> the left page of its two-page spread (1, 3, 5, ...). */
export function spreadLeftPage(page: number): number {
  const p = Math.max(1, Math.floor(page));
  return p % 2 === 1 ? p : p - 1;
}

export function pageForSeq(seq: number, versesPerPage: number): number {
  return Math.floor((Math.max(seq, 1) - 1) / versesPerPage) + 1;
}
