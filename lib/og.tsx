import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { truncate } from "./seo";

const fontCache: Record<string, Promise<Buffer>> = {};
function font(name: string): Promise<Buffer> {
  return (fontCache[name] ??= readFile(path.join(process.cwd(), "assets", "fonts", name)));
}

/** Fonts shared by every generated image (Liberation Serif, SIL OFL, bundled in assets/fonts). */
export async function ogFonts() {
  const [regular, ital, bold] = await Promise.all([font("LiberationSerif-Regular.ttf"), font("LiberationSerif-Italic.ttf"), font("LiberationSerif-Bold.ttf")]);
  return [
    { name: "Liberation Serif", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Liberation Serif", data: ital, weight: 400 as const, style: "italic" as const },
    { name: "Liberation Serif", data: bold, weight: 700 as const, style: "normal" as const },
  ];
}

export function verseFontSize(len: number): number {
  return len < 70 ? 64 : len < 130 ? 54 : len < 220 ? 44 : len < 340 ? 36 : 30;
}

type Card = { eyebrow: string; text: string; footer: string; italic?: boolean; domain: string };

export async function renderCard({ eyebrow, text, footer, italic, domain }: Card) {
  const [regular, ital, bold] = await Promise.all([font("LiberationSerif-Regular.ttf"), font("LiberationSerif-Italic.ttf"), font("LiberationSerif-Bold.ttf")]);
  const body = truncate(text, 420);
  const res = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", padding: 28, background: "#1c1713", fontFamily: "Liberation Serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "34px 70px 30px", background: "radial-gradient(circle at 50% 45%, #efe4c8 0%, #e4d6b5 60%, #c9b78e 100%)", border: "2px solid #8c7a5b" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, letterSpacing: 5, color: "#52463a", textTransform: "uppercase", borderBottom: "1.5px solid #8c7a5b", paddingBottom: 12 }}>
            <span>The Internet Bible</span><span>{eyebrow}</span>
          </div>
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#1b1611", fontSize: verseFontSize(body.length), lineHeight: 1.3, fontStyle: italic ? "italic" : "normal" }}>
            {body}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#1b1611", letterSpacing: 2 }}>{footer}</div>
            <div style={{ display: "flex", fontSize: 22, color: "#52463a" }}>{domain} · A community-created parody · Something we all build together.</div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200, height: 630,
      fonts: [
        { name: "Liberation Serif", data: regular, weight: 400, style: "normal" },
        { name: "Liberation Serif", data: ital, weight: 400, style: "italic" },
        { name: "Liberation Serif", data: bold, weight: 700, style: "normal" },
      ],
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400" },
    },
  );
  return res;
}

export function siteDomain(): string {
  try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").host; } catch { return "localhost"; }
}
