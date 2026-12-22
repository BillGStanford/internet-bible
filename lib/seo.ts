// Pure SEO helpers: canonical URLs, titles, descriptions, indexing policy, structured data.
// Kept dependency-free so the rules are unit tested.
export const SITE_NAME = "The Internet Bible";
export const TAGLINE = "Something we all build together.";
export const PARODY_NOTE = "A community-created parody, not an authentic religious text.";

export const MIN_VERSE_CHARS_FOR_INDEX = 25;
export const MIN_CHAPTER_VERSES_FOR_INDEX = 3;

export function siteBase(raw?: string): string {
  return (raw ?? "http://localhost:3000").replace(/\/+$/, "");
}
export function canonicalUrl(path: string, base: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${siteBase(base)}${p === "/" ? "" : p.replace(/\/+$/, "")}` || siteBase(base);
}
export const bookPath = (slug: string) => `/${slug}`;
export const chapterPath = (slug: string, ch: number) => `/${slug}/${ch}`;
export const versePath = (slug: string, ch: number, v: number) => `/${slug}/${ch}/${v}`;

export function truncate(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if ([...t].length <= max) return t;
  const cut = [...t].slice(0, max - 1).join("");
  return cut.replace(/\s+\S*$/, "").replace(/[,;:\-–—\s]+$/, "") + "…";
}

export function verseTitle(reference: string): string {
  return `${reference} — ${SITE_NAME}`;
}
export function verseDescription(body: string): string {
  return `${truncate(body, 110)} — a verse written by the internet. ${TAGLINE}`;
}
export function chapterTitle(book: string, chapter: number): string {
  return `${book} ${chapter} — ${SITE_NAME}`;
}
export function chapterDescription(book: string, chapter: number, verseCount: number, firstVerse?: string): string {
  const lead = firstVerse ? ` It begins: ${truncate(firstVerse, 80)}` : "";
  return `${book} chapter ${chapter} of The Internet Bible, with ${verseCount} community-written verse${verseCount === 1 ? "" : "s"}.${lead} Parody.`;
}
export function bookTitle(book: string): string {
  return `${book} — ${SITE_NAME}`;
}
export function bookDescription(book: string, chapters: number, verses: number): string {
  return `${book} in The Internet Bible: ${chapters} chapter${chapters === 1 ? "" : "s"} and ${verses} verse${verses === 1 ? "" : "s"} written by the internet. ${PARODY_NOTE}`;
}

/** Thin pages are kept out of the index but still crawlable so links keep working. */
export function isVerseIndexable(body: string): boolean {
  return [...body.trim()].length >= MIN_VERSE_CHARS_FOR_INDEX;
}
export function isChapterIndexable(publishedVerses: number): boolean {
  return publishedVerses >= MIN_CHAPTER_VERSES_FOR_INDEX;
}
export function robotsFor(indexable: boolean) {
  return indexable ? { index: true, follow: true } : { index: false, follow: true };
}

export type Crumb = { name: string; path: string };
export function breadcrumbJsonLd(crumbs: Crumb[], base: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem", position: i + 1, name: c.name, item: canonicalUrl(c.path, base),
    })),
  };
}
/** Describes the page honestly: a web page that is part of a community parody. No religious-authority claims. */
export function pageJsonLd(opts: { name: string; description: string; path: string; base: string; datePublished?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: opts.name,
    description: opts.description,
    url: canonicalUrl(opts.path, opts.base),
    inLanguage: "en",
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: siteBase(opts.base) },
    genre: "parody",
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
  };
}

export type SitemapEntry = { url: string; lastModified?: string; changeFrequency?: "daily" | "weekly" | "monthly"; priority?: number };
export type SitemapInput = {
  books: { slug: string }[];
  chapters: { slug: string; chapter: number; verses: number }[];
  verses: { slug: string; chapter: number; verse: number; body: string; published_at?: string | null }[];
};
export const STATIC_PUBLIC_PATHS = ["/", "/read", "/today", "/scroll", "/books", "/about", "/privacy", "/progress", "/collections", "/donate", "/editions"];

export function buildSitemapEntries(input: SitemapInput, base: string): SitemapEntry[] {
  const out: SitemapEntry[] = STATIC_PUBLIC_PATHS.map((p) => ({
    url: canonicalUrl(p, base), changeFrequency: p === "/" ? "daily" : "weekly", priority: p === "/" ? 1 : 0.6,
  }));
  for (const b of input.books) out.push({ url: canonicalUrl(bookPath(b.slug), base), changeFrequency: "daily", priority: 0.8 });
  for (const c of input.chapters) {
    if (isChapterIndexable(c.verses)) out.push({ url: canonicalUrl(chapterPath(c.slug, c.chapter), base), changeFrequency: "daily", priority: 0.7 });
  }
  for (const v of input.verses) {
    if (isVerseIndexable(v.body)) {
      out.push({ url: canonicalUrl(versePath(v.slug, v.chapter, v.verse), base), lastModified: v.published_at ?? undefined, changeFrequency: "monthly", priority: 0.5 });
    }
  }
  return out;
}
