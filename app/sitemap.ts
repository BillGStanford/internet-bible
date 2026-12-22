import type { MetadataRoute } from "next";
import { getSitemapData } from "@/lib/content";
import { buildSitemapEntries, siteBase } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Built from PUBLISHED content only: pending, hidden, removed and thin pages never appear. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = buildSitemapEntries(await getSitemapData(), siteBase(process.env.NEXT_PUBLIC_SITE_URL));
  return entries.slice(0, 49_000).map((e) => ({ url: e.url, lastModified: e.lastModified, changeFrequency: e.changeFrequency, priority: e.priority }));
}
