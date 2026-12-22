import "server-only";
import { env } from "./env";
import { parseGiphyList, parseGiphyOne, parseTenorList, parseTenorOne, type Gif, type GifPage } from "./gifs";

export function gifsEnabled(): boolean { return env.gifKey.length > 0; }

async function getJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: "no-store", headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`provider returned ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

const enc = encodeURIComponent;

/** Search (or trending/featured when q is empty). The key never leaves the server. */
export async function searchGifs(q: string, pos: string): Promise<GifPage> {
  const key = env.gifKey;
  if (env.gifProvider === "tenor") {
    const base = q ? "https://tenor.googleapis.com/v2/search" : "https://tenor.googleapis.com/v2/featured";
    const url = `${base}?key=${enc(key)}&client_key=${enc(env.gifClientKey)}&limit=24&contentfilter=medium&media_filter=tinygif,gif&locale=en_US`
      + (q ? `&q=${enc(q)}` : "") + (pos ? `&pos=${enc(pos)}` : "");
    return parseTenorList((await getJson(url)) as never);
  }
  const base = q ? "https://api.giphy.com/v1/gifs/search" : "https://api.giphy.com/v1/gifs/trending";
  const url = `${base}?api_key=${enc(key)}&limit=24&rating=pg&lang=en` + (q ? `&q=${enc(q)}` : "") + (pos ? `&offset=${enc(pos)}` : "");
  return parseGiphyList((await getJson(url)) as never);
}

/** Looks a GIF up BY ID at the provider, so stored URLs always come from the provider, never from the browser. */
export async function lookupGif(id: string): Promise<Gif | null> {
  const key = env.gifKey;
  if (env.gifProvider === "tenor") {
    const url = `https://tenor.googleapis.com/v2/posts?ids=${enc(id)}&key=${enc(key)}&client_key=${enc(env.gifClientKey)}&media_filter=tinygif,gif`;
    return parseTenorOne((await getJson(url)) as never);
  }
  return parseGiphyOne((await getJson(`https://api.giphy.com/v1/gifs/${enc(id)}?api_key=${enc(key)}`)) as never);
}
