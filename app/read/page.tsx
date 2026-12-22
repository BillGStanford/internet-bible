import { BookReader } from "@/components/BookReader";
import { getBookText, getBooks, getProgress, getVerseStats } from "@/lib/book";
import { gifsEnabled } from "@/lib/gifs-server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

type SP = Promise<{ v?: string; book?: string; end?: string }>;

export default async function Read({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const [{ verses, error }, progress, books, stats] = await Promise.all([getBookText(), getProgress(), getBooks(), getVerseStats()]);

  // Where to open: ?v=genesis-1-16 (a permanent verse reference), ?book=genesis (its first verse), else the end.
  let anchor: number | "tail" | null = sp.end !== undefined ? "tail" : null;
  const m = sp.v ? /^([a-z0-9-]{1,80})-(\d{1,4})-(\d{1,4})$/.exec(sp.v) : null;
  if (m) anchor = verses.find((v) => v.book.slug === m[1] && v.chapter_no === Number(m[2]) && v.verse_no === Number(m[3]))?.seq ?? null;
  else if (sp.book && /^[a-z0-9-]{1,80}$/.test(sp.book)) anchor = verses.find((v) => v.book.slug === sp.book)?.seq ?? null;

  return (
    <BookReader initialVerses={verses} initialProgress={progress} initialAnchor={anchor} books={books} siteUrl={env.siteUrl}
      readError={error} initialStats={stats} gifsEnabled={gifsEnabled()} gifProviderName={env.gifProvider === "tenor" ? "Tenor" : "GIPHY"} />
  );
}

export function generateMetadata() {
  return {
    title: "Read the book", alternates: { canonical: "/read" },
    description:
      "The Internet Bible is a community-written satirical book. Read it, write the next verse, and help finish the first edition. Parody, not scripture.",
  };
}
