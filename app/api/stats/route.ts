import { NextResponse } from "next/server";
import { getVerseStats } from "@/lib/book";

export const dynamic = "force-dynamic";

/** { verseId: {u: upvotes, d: downvotes, g: gifs} } for the citation markers. */
export async function GET() {
  return NextResponse.json(await getVerseStats(), { headers: { "Cache-Control": "no-store" } });
}
