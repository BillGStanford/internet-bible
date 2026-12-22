import { NextResponse } from "next/server";
import { getBookText, getProgress } from "@/lib/book";

export const dynamic = "force-dynamic";

/** Published text in reading order plus progress. The reader re-calls this to reconcile with the database. */
export async function GET() {
  const [{ verses, error }, progress] = await Promise.all([getBookText(), getProgress()]);
  return NextResponse.json({ verses, progress, ...(error ? { readError: error } : {}) }, { headers: { "Cache-Control": "no-store" } });
}
