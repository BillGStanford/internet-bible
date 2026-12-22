import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";
import { AdSlot } from "@/components/AdSlot";
import { JsonLd } from "@/components/JsonLd";
import { getBookList } from "@/lib/content";
import { breadcrumbJsonLd, siteBase } from "@/lib/seo";

export const metadata = {
  title: "Books and contents",
  description: "Table of contents of The Internet Bible: every book that has verses so far. A community-created parody.",
  alternates: { canonical: "/books" },
};

export default async function Books() {
  const rows = await getBookList();
  const base = siteBase(process.env.NEXT_PUBLIC_SITE_URL);
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Books" }]} />
        <h1>Contents</h1>
        <p className="lede">Books fill in order as the community writes. Empty books are not listed as pages yet.</p>
        <ul className="results">
          {rows.map((b) => (
            <li key={b.slug}>
              {b.verses > 0 ? <a href={`/${b.slug}`}>{b.title}</a> : <span>{b.title}</span>}
              {b.subtitle && <em> — {b.subtitle}</em>}
              <div className="r">{b.verses > 0 ? `${b.chapters} chapter${b.chapters === 1 ? "" : "s"} · ${b.verses} verses` : "No verses yet"}</div>
            </li>
          ))}
        </ul>
        <AdSlot />
      </main>
      <JsonLd data={breadcrumbJsonLd([{ name: "The Internet Bible", path: "/" }, { name: "Books", path: "/books" }], base)} />
    </>
  );
}
