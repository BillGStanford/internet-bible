import type { Metadata, Viewport } from "next";
import { EB_Garamond } from "next/font/google";
import "./globals.css";
import { SiteFooter } from "@/components/SiteFooter";

const garamond = EB_Garamond({
  subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap",
  variable: "--font-serif",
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
