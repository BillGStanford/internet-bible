import { NextResponse, type NextRequest } from "next/server";
import { currentModerator } from "@/lib/mod-auth";
import { adminClient } from "@/lib/supabase-server";
import { clientIp, sameOrigin } from "@/lib/anon-server";
import { canPerform } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { parseImport } from "@/lib/import";

export const dynamic = "force-dynamic";
const MAX_BYTES = 3_000_000;
const MSG: Record<string, string> = {
  edition_closed: "No edition is open, so verses cannot be added. Start the next edition first.",
  empty: "There is nothing to import.",
  too_many: "Too many verses in one file. Split it into files of at most 2,000.",
  forbidden: "Only administrators can import verses.",
};

/** Administrator-only. { json: string, commit: boolean, applyFilters: boolean }. commit=false is a dry run that saves nothing. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, message: "Request blocked." }, { status: 403 });
  const mod = await currentModerator();
  if (!mod) return NextResponse.json({ ok: false, message: "Please sign in again." }, { status: 401 });
  if (!canPerform(mod.role, "import_verses")) return NextResponse.json({ ok: false, message: MSG.forbidden }, { status: 403 });
  if (!rateLimit(`import:${clientIp(req)}`, 12, 60_000).ok) return NextResponse.json({ ok: false, message: "Too many attempts. Wait a minute." }, { status: 429 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return NextResponse.json({ ok: false, message: "That file is over 3 MB. Split it." }, { status: 413 });

  let body: { json?: unknown; commit?: unknown; applyFilters?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, message: "Bad request." }, { status: 400 }); }
  if (typeof body.json !== "string") return NextResponse.json({ ok: false, message: "No file content received." }, { status: 400 });

  const parsed = parseImport(body.json);
  if (parsed.error) return NextResponse.json({ ok: false, message: parsed.error }, { status: 422 });

  const { data, error } = await adminClient().rpc("mod_import_verses", {
    p_actor: mod.id, p_items: parsed.items, p_commit: body.commit === true, p_apply_filters: body.applyFilters !== false,
  });
  if (error) { console.error("mod_import_verses", error.message); return NextResponse.json({ ok: false, message: "The database refused the import. Check the server log (is migration 0013 applied?)." }, { status: 500 }); }
  if (!data?.ok) return NextResponse.json({ ok: false, message: MSG[data?.error] ?? "The import could not run." }, { status: data?.error === "forbidden" ? 403 : 422 });
  return NextResponse.json({ ...data, parsed: parsed.items.length, problems: parsed.problems.slice(0, 50), problemCount: parsed.problems.length });
}
