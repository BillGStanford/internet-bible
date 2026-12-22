import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { getProgress } from "@/lib/book";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Progress toward the first edition",
  description: "How many verses The Internet Bible has, how many remain, and what happens when the first edition is finished and printed.",
  alternates: { canonical: "/progress" },
};

export default async function Progress() {
  const p = await getProgress();
  const pct = Math.min(100, Math.round((p.published / Math.max(1, p.target_verses)) * 1000) / 10);
  const frozen = p.edition_status === "frozen";
  return (
    <>
      <SiteHeader />
      <main className="sheet prose">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Progress" }]} />
        <h1>Progress</h1>
        <p className="lede">{p.edition_name ?? "First Edition"}{frozen ? " · frozen" : ""}</p>
        <div className="bigbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Edition progress"><i style={{ width: `${pct}%` }} /></div>
        <p style={{ textAlign: "center", fontSize: "1.3rem" }}><strong>{p.published.toLocaleString()}</strong> of {p.target_verses.toLocaleString()} verses · {pct}%</p>
        <p style={{ textAlign: "center" }}>{Math.max(0, p.target_verses - p.published).toLocaleString()} verses remain · {p.chapters} of {p.target_chapters} chapters begun</p>
        <h2>What happens at the finish line</h2>
        <p>When the target is reached, new verses stop for this edition. Moderators settle every open challenge and appeal, then the accepted text is frozen exactly as it stands, with a content fingerprint so anyone can check it was not altered. A print-ready manuscript is generated, a physical copy is produced, and the frozen edition stays online forever. A later edition can then continue the book without touching this one.</p>
        <p>Nothing has been printed yet. This page reports real counts from the database.</p>
        <p style={{ textAlign: "center" }}><a href="/read?end">Write the next verse</a> · <a href="/editions">Editions</a></p>
      </main>
    </>
  );
}
