import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Donate",
  description: "Voluntary donations pay for hosting, moderation, preservation and printing The Internet Bible. Donations never buy votes or control of the text.",
  alternates: { canonical: "/donate" },
};

function safeUrl(raw?: string): string | null {
  try { const u = new URL(raw ?? ""); return u.protocol === "https:" ? u.toString() : null; } catch { return null; }
}

export default function Donate() {
  const url = safeUrl(process.env.DONATE_URL ?? process.env.NEXT_PUBLIC_DONATE_URL);
  const contact = process.env.CONTACT_EMAIL;
  return (
    <>
      <SiteHeader />
      <main className="sheet prose">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Donate" }]} />
        <h1>Donate</h1>
        <p className="lede">Voluntary, and never required to read or write.</p>
        <h2>What your money pays for</h2>
        <ul>
          <li>Hosting and maintaining the website and database</li>
          <li>Moderation tools and the time to use them</li>
          <li>Preserving the collective work, including the permanent digital edition</li>
          <li>Producing and printing the physical first edition</li>
        </ul>
        <h2>What it does not buy</h2>
        <p>Donations do not buy votes, moderation privileges, placement, or any influence over what the book says. Nobody can pay to keep or remove a verse.</p>
        {url ? (
          <p style={{ textAlign: "center", marginTop: 26 }}>
            <a className="btn primary" href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none", display: "inline-block" }}>Donate on our payment page</a>
          </p>
        ) : (
          <p className="lede" style={{ marginTop: 26 }}>Donations are not open yet. Check back soon.</p>
        )}
        <p className="meta" style={{ textAlign: "center" }}>You leave this site to pay. Your payment provider, not us, handles your payment details and confirms the donation.</p>
        {contact && <p className="meta" style={{ textAlign: "center" }}>Questions or removal requests: {contact}</p>}
      </main>
    </>
  );
}
