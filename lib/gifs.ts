// GIF provider helpers: pure (no network, no secrets) so the parsing and safety rules are unit tested.
// Response shapes follow GIPHY's and Tenor v2's public API docs. They have NOT been checked against live
// responses in this project's build sandbox: if your provider's JSON differs, the parsers are the only place to adjust.
export type Gif = { id: string; title: string; url: string; preview: string; width: number; height: number };
export type GifPage = { gifs: Gif[]; next: string | null };
export type Provider = "giphy" | "tenor";

const HOST_OK = /(^|\.)(giphy|tenor)\.com$/i;

/** Only https URLs on the providers' own domains are ever stored or displayed. */
export function isAllowedGifUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 500) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && HOST_OK.test(u.hostname);
  } catch { return false; }
}

const num = (v: unknown, fallback: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback; };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function giphyOne(d: Json): Gif | null {
  const img = d?.images ?? {};
  const main = img.fixed_height ?? img.fixed_width ?? img.downsized;
  const prev = img.fixed_width_small ?? img.fixed_height_small ?? img.fixed_width ?? main;
  if (!d?.id || !isAllowedGifUrl(main?.url) || !isAllowedGifUrl(prev?.url)) return null;
  return { id: String(d.id), title: str(d.title, 120) || "GIF", url: main.url, preview: prev.url, width: num(main.width, 200), height: num(main.height, 200) };
}
export function parseGiphyList(json: Json): GifPage {
  const gifs = (Array.isArray(json?.data) ? json.data : []).map(giphyOne).filter((g: Gif | null): g is Gif => g !== null);
  const p = json?.pagination;
  const next = p && Number(p.offset) + Number(p.count) < Number(p.total_count) ? String(Number(p.offset) + Number(p.count)) : null;
  return { gifs, next };
}
export function parseGiphyOne(json: Json): Gif | null { return json?.data ? giphyOne(json.data) : null; }

function tenorOne(d: Json): Gif | null {
  const f = d?.media_formats ?? {};
  const main = f.gif ?? f.mediumgif ?? f.tinygif;
  const prev = f.tinygif ?? f.nanogif ?? main;
  if (!d?.id || !isAllowedGifUrl(main?.url) || !isAllowedGifUrl(prev?.url)) return null;
  const dims = Array.isArray(main.dims) ? main.dims : [];
  return { id: String(d.id), title: str(d.content_description ?? d.title, 120) || "GIF", url: main.url, preview: prev.url, width: num(dims[0], 200), height: num(dims[1], 200) };
}
export function parseTenorList(json: Json): GifPage {
  const gifs = (Array.isArray(json?.results) ? json.results : []).map(tenorOne).filter((g: Gif | null): g is Gif => g !== null);
  return { gifs, next: typeof json?.next === "string" && json.next ? json.next : null };
}
export function parseTenorOne(json: Json): Gif | null { return Array.isArray(json?.results) && json.results[0] ? tenorOne(json.results[0]) : null; }

export function cleanQuery(q: unknown): string {
  return typeof q === "string" ? q.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
}
/** Provider paging tokens are opaque; only a short safe charset is accepted. */
export function cleanPos(p: unknown): string {
  return typeof p === "string" && /^[A-Za-z0-9_=.-]{1,100}$/.test(p) ? p : "";
}
export function cleanGifId(id: unknown): string | null {
  return typeof id === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null;
}
/** 12 -> "12", 1234 -> "1.2k": the citation marker must stay tiny. */
export function compactCount(n: number): string {
  if (n < 1000) return String(Math.max(0, Math.floor(n)));
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, "")}k`;
}
