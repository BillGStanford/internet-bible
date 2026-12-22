import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const env = {
  get supabaseUrl() { return required("NEXT_PUBLIC_SUPABASE_URL"); },
  get anonKey() { return required("NEXT_PUBLIC_SUPABASE_ANON_KEY"); },
  get serviceRoleKey() { return required("SUPABASE_SERVICE_ROLE_KEY"); },
  get anonTokenSecret() { return required("ANON_TOKEN_SECRET"); },
  /** GIF search key (server only). Empty means the GIF feature is off. */
  get gifKey() { return process.env.GIF_API_KEY ?? ""; },
  /** "giphy" (default) or "tenor". */
  get gifProvider(): "giphy" | "tenor" { return process.env.GIF_PROVIDER === "tenor" ? "tenor" : "giphy"; },
  get gifClientKey() { return process.env.GIF_CLIENT_KEY || "internet-bible"; },
  get siteUrl() { return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"; },
};
