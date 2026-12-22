import type { MetadataRoute } from "next";
import { siteBase } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const base = siteBase(process.env.NEXT_PUBLIC_SITE_URL);
  return {
    rules: [{ userAgent: "*", allow: ["/", "/og/"], disallow: ["/moderation", "/api/", "/search", "/appeal", "/contended"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
