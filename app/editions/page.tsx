import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { getEditions } from "@/lib/content";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Editions",
  description: "Frozen, permanent editions of The Internet Bible, with a content fingerprint for each.",
  alternates: { canonical: "/editions" },
};
type Ed = { number: number; name: string; status: string; frozen_at: string | null; verse_count: number | null; chapter_count: number | null; content_hash: string | null };

export default async function Editions() {
  const data = await getEditions();
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Editions" }]} />
        <h1>Editions</h1>
        <p className="lede">A frozen edition never changes. Later editions continue the book.</p>
        <ul className="results">
          {(data as Ed[]).map((e) => (
            <li key={e.number}>
              {e.status === "frozen" ? <a href={`/editions/${e.number}`}>{e.name}</a> : <span>{e.name}</span>}
              <div className="r">{e.status === "frozen" ? `Frozen ${new Date(e.frozen_at as string).toLocaleDateString("en-US", { timeZone: "UTC" })} · ${e.verse_count} verses · ${e.chapter_count} chapters` : "Open for writing"}</div>
              {e.content_hash && <div className="meta">SHA-256 {e.content_hash}</div>}
              {e.status === "frozen" && <div className="meta"><a href={`/editions/${e.number}/print`}>Print layout</a> · <a href={`/editions/${e.number}/export.json`}>Manuscript data (JSON)</a></div>}
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
