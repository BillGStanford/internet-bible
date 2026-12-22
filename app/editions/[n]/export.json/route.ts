import { NextResponse, type NextRequest } from "next/server";
import { getManifest } from "@/lib/edition";

export const dynamic = "force-dynamic";

/** The exact frozen text, in order, as JSON. Input for scripts/build-pdf.py. Public by design. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  const m = Number.isInteger(n) && n > 0 ? await getManifest(n) : null;
  if (!m) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(m, { headers: { "Content-Disposition": `attachment; filename="internet-bible-edition-${n}.json"`, "Cache-Control": "public, max-age=300" } });
}
