// Parses an uploaded verse file. Pure, so the accepted formats are unit tested.
// Accepted: ["text", ...]  |  [{ "text": "...", "author": "...", "created_at": "..." }, ...]  |  { "verses": [ ... ] }
// The text field may be called text, body, verse, content or message; the author field author, name, user or username.
export type ImportItem = { body: string; author?: string; created_at?: string };
export type ImportParse = { items: ImportItem[]; problems: { index: number; reason: string }[]; error?: string };

export const MAX_IMPORT_ITEMS = 2000;
const TEXT_KEYS = ["body", "text", "verse", "content", "message"];
const AUTHOR_KEYS = ["author", "name", "user", "username"];
const DATE_KEYS = ["created_at", "createdAt", "date", "timestamp"];

function firstString(o: Record<string, unknown>, keys: string[]): string | undefined {
  for (const k of keys) { const v = o[k]; if (typeof v === "string" && v.trim()) return v; }
  return undefined;
}

export function parseImport(input: string): ImportParse {
  const text = input.replace(/^\uFEFF/, "").trim();
  if (!text) return { items: [], problems: [], error: "The file is empty." };
  let data: unknown;
  try { data = JSON.parse(text); } catch (e) {
    return { items: [], problems: [], error: `That is not valid JSON (${e instanceof Error ? e.message : "parse error"}).` };
  }
  let list: unknown = data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const o = data as Record<string, unknown>;
    list = o.verses ?? o.items ?? o.data;
  }
  if (!Array.isArray(list)) return { items: [], problems: [], error: 'Expected a list of verses: ["…", "…"] or { "verses": [ … ] }.' };
  if (list.length === 0) return { items: [], problems: [], error: "The list is empty." };
  if (list.length > MAX_IMPORT_ITEMS) return { items: [], problems: [], error: `Too many verses in one file (${list.length}). The limit is ${MAX_IMPORT_ITEMS}; split the file.` };

  const items: ImportItem[] = []; const problems: { index: number; reason: string }[] = [];
  list.forEach((raw, index) => {
    if (typeof raw === "string") {
      if (raw.trim()) items.push({ body: raw }); else problems.push({ index: index + 1, reason: "empty text" });
      return;
    }
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const o = raw as Record<string, unknown>;
      const body = firstString(o, TEXT_KEYS);
      if (!body) { problems.push({ index: index + 1, reason: "no text field" }); return; }
      const item: ImportItem = { body };
      const author = firstString(o, AUTHOR_KEYS); if (author) item.author = author.slice(0, 40);
      const d = firstString(o, DATE_KEYS); if (d && !Number.isNaN(Date.parse(d))) item.created_at = new Date(d).toISOString();
      items.push(item);
      return;
    }
    problems.push({ index: index + 1, reason: "not text" });
  });
  return { items, problems };
}
