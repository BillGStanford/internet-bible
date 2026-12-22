#!/usr/bin/env node
// Creates (or promotes) the first administrator. Run once, locally, with the service-role key:
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-admin.mjs you@example.com
// The password is read from the prompt (not from argv, so it stays out of shell history).
import { createClient } from "@supabase/supabase-js";
import readline from "node:readline";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.argv[2];
const role = process.argv[3] === "moderator" ? "moderator" : "admin";
if (!url || !key || !email) { console.error("Usage: node scripts/create-admin.mjs <email> [admin|moderator]  (needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)"); process.exit(2); }

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const password = await new Promise((r) => rl.question("Password (min 12 chars, visible as you type): ", r));
rl.close();
if (password.length < 12) { console.error("Use at least 12 characters."); process.exit(2); }

const sb = createClient(url, key, { auth: { persistSession: false } });
let userId;
const created = await sb.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) {
  const list = await sb.auth.admin.listUsers({ perPage: 1000 });
  userId = list.data?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!userId) { console.error("Could not create or find user:", created.error.message); process.exit(1); }
  await sb.auth.admin.updateUserById(userId, { password });
  console.log("User already existed; password updated.");
} else userId = created.data.user.id;

const { error } = await sb.from("moderators").upsert({ user_id: userId, role });
if (error) { console.error("Could not grant role:", error.message); process.exit(1); }
console.log(`${email} is now a ${role}. Sign in at /moderation/login.`);
