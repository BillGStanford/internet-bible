import "server-only";
import { publicClient } from "./supabase-server";

export type Daily = { day: string; id: string; body: string; chapter_no: number; verse_no: number; slug: string; title: string };

export async function getDaily(limit = 1): Promise<Daily[]> {
  const { data, error } = await publicClient().rpc("read_daily", { p_lim: limit });
  if (error) { console.error("read_daily:", error.message, "(apply migration 0015)"); return []; }
  return (data ?? []) as Daily[];
}
