import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { env } from "./env";
import { adminClient } from "./supabase-server";
import type { Role } from "./permissions";

export const MOD_COOKIE = "ib_mod";

export type Moderator = { id: string; email: string; role: Role };

/** Verifies the session token with Supabase Auth, then the role in the moderators table. Null if either fails. */
export async function currentModerator(): Promise<Moderator | null> {
  const token = (await cookies()).get(MOD_COOKIE)?.value;
  if (!token) return null;
  const admin = adminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: m } = await admin.from("moderators").select("role").eq("user_id", data.user.id).maybeSingle();
  if (!m || (m.role !== "moderator" && m.role !== "admin")) return null;
  return { id: data.user.id, email: data.user.email ?? "", role: m.role as Role };
}

export async function signIn(email: string, password: string): Promise<{ token: string; expiresIn: number } | null> {
  const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) return null;
  const { data: m } = await adminClient().from("moderators").select("role").eq("user_id", data.user.id).maybeSingle();
  if (!m) return null; // valid account, but not a moderator
  return { token: data.session.access_token, expiresIn: data.session.expires_in };
}
