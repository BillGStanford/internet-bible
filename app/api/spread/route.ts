import { NextResponse, type NextRequest } from "next/server";
import { getSpread } from "@/lib/book";

export const dynamic = "force-dynamic";

/** Two facing pages plus progress. The client re-calls this to reconcile with the database. */
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("p");
  const p = raw && /^\d{1,7}$/.test(raw) ? Number(raw) : null;
  const data = await getSpread(p);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
