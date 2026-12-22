import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SiteFooter } from "@/components/SiteFooter";

const garamond = localFont({
  src: [
    { path: "../assets/fonts/web/eb-garamond-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/web/eb-garamond-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../assets/fonts/web/eb-garamond-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../assets/fonts/web/eb-garamond-latin-500-italic.woff2", weight: "500", style: "italic" },
    { path: "../assets/fonts/web/eb-garamond-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../assets/fonts/web/eb-garamond-latin-600-italic.woff2", weight: "600", style: "italic" },
  ],
  display: "swap", variable: "--font-serif",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "The Internet Bible — Something we all build together", template: "%s — The Internet Bible" },
  description:
    "A satirical scripture written by the internet, one verse at a time. A community-created parody, not an authentic religious text. No account required.",
  applicationName: "The Internet Bible",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", siteName: "The Internet Bible", title: "The Internet Bible — Something we all build together",
    description: "A satirical scripture written by the internet, one verse at a time. A community-created parody.",
    images: [{ url: "/og/site", width: 1200, height: 630, alt: "The Internet Bible" }],
  },
  twitter: { card: "summary_large_image", images: ["/og/site"] },
};
export const viewport: Viewport = { themeColor: "#1a120c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={garamond.variable}>
      <body>{children}<SiteFooter /></body>
    </html>
  );
}
