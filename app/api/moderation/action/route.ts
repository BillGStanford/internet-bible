import { NextResponse, type NextRequest } from "next/server";
import { currentModerator } from "@/lib/mod-auth";
import { adminClient } from "@/lib/supabase-server";
import { sameOrigin } from "@/lib/anon-server";
import { canPerform, isModAction } from "@/lib/permissions";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every privileged operation passes through here: session -> role -> database function (which checks role again). */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "origin" }, { status: 403 });
  const mod = await currentModerator();
  if (!mod) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const form = await req.formData();
  const action = String(form.get("action") ?? "");
  if (!isModAction(action)) return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  if (!canPerform(mod.role, action)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const rawBack = String(form.get("back") ?? "/moderation");
  const back = rawBack.startsWith("/moderation") && !rawBack.startsWith("//") ? rawBack : "/moderation";
  const field = (k: string) => String(form.get(k) ?? "");
  const target = field("target");
  const note = field("note").slice(0, 500);
  const sb = adminClient();

  let result: { ok?: boolean; error?: string } | null = null;
  let err: string | null = null;

  if (action === "filter_save") {
    const id = field("id");
    const r = await sb.rpc("mod_filter_save", {
      p_actor: mod.id, p_id: UUID.test(id) ? id : null, p_term: field("term").slice(0, 100),
      p_match: field("match_type"), p_case: form.get("case_sensitive") === "on", p_action: field("filter_action"), p_note: note,
    });
    result = r.data; err = r.error?.message ?? null;
  } else if (action === "filter_delete") {
    if (!UUID.test(target)) return NextResponse.json({ error: "bad_target" }, { status: 400 });
    const r = await sb.rpc("mod_filter_delete", { p_actor: mod.id, p_id: target });
    result = r.data; err = r.error?.message ?? null;
  } else if (action === "setting_set") {
    const raw = field("value").trim();
    const value = raw === "true" ? true : raw === "false" ? false : /^\d+$/.test(raw) ? Number(raw) : null;
    if (value === null) return NextResponse.redirect(new URL(`${back}${back.includes("?") ? "&" : "?"}flash=invalid`, req.url), 303);
    const r = await sb.rpc("mod_setting_set", { p_actor: mod.id, p_key: field("key"), p_value: value });
    result = r.data; err = r.error?.message ?? null;
  } else if (action === "freeze_edition") {
    const r = await sb.rpc("freeze_edition", { p_actor: mod.id, p_force: form.get("force") === "on" });
    result = r.data; err = r.error?.message ?? null;
  } else if (action === "start_edition") {
    const r = await sb.rpc("start_next_edition", { p_actor: mod.id, p_name: field("name").slice(0, 80) });
    result = r.data; err = r.error?.message ?? null;
  } else if (action === "hide_reaction" || action === "unhide_reaction") {
    if (!UUID.test(target)) return NextResponse.json({ error: "bad_target" }, { status: 400 });
    const r = await sb.rpc("mod_hide_reaction", { p_actor: mod.id, p_id: target, p_hide: action === "hide_reaction" });
    result = r.data; err = r.error?.message ?? null;
  } else if (action === "feature" || action === "unfeature") {
    if (!UUID.test(target)) return NextResponse.json({ error: "bad_target" }, { status: 400 });
    const r = await sb.rpc("mod_feature", { p_actor: mod.id, p_verse: target, p_on: action === "feature" });
    result = r.data; err = r.error?.message ?? null;
  } else {
    if (!UUID.test(target)) return NextResponse.json({ error: "bad_target" }, { status: 400 });
    const r = await sb.rpc("mod_apply", { p_actor: mod.id, p_action: action, p_target: target, p_note: note });
    result = r.data; err = r.error?.message ?? null;
  }

  if (err) console.error("moderation", action, err);
  const flash = err ? "error" : result?.ok ? "done" : result?.error ?? "error";
  const url = new URL(back, req.url);
  url.searchParams.set("flash", flash);
  return NextResponse.redirect(url, 303);
}
