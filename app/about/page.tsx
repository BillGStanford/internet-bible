import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";

export const metadata = {
  title: "About",
  description: "What The Internet Bible is: a satirical book written one verse at a time by anyone on the internet. A community-created parody, not scripture.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <>
      <SiteHeader />
      <main className="sheet prose">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "About" }]} />
        <h1>About</h1>
        <p className="lede">Something we all build together.</p>
        <p><strong>The Internet Bible is a parody.</strong> It is a funny, continuously growing book written by whoever shows up. It is not an authentic religious text, it does not claim any religious authority, and it is not affiliated with any church or publisher.</p>
        <h2>How it works</h2>
        <p>Anyone can read it and anyone can write the next verse, with no account. Each accepted verse gets a permanent reference such as Genesis 1:16 that never changes, even if other verses are later removed. One browser can add one verse every ten minutes.</p>
        <p>Readers can challenge a verse. When enough readers agree it deserves a closer look, the community votes to keep or remove it. A decision needs at least 20 votes over at least 72 hours, and more than 60% on one side. Moderators can hide anything unsafe at once and every moderation action is recorded in a public-policy audit trail.</p>
        <h2>The goal</h2>
        <p>The mission is to finish the first edition, 1,000 verses in 50 chapters, freeze it, and print a real copy. The edition will then be preserved exactly as accepted, and later editions continue without changing it. <a href="/progress">See how close we are.</a></p>
        <h2>Funding</h2>
        <p>Hosting, moderation and printing are paid for by voluntary <a href="/donate">donations</a> and discreet ads outside the book (only if you allow them). Money never buys votes, moderation power or control over the text.</p>
        <p><a href="/">Back to the book</a> · <a href="/privacy">Privacy</a></p>
      </main>
    </>
  );
}
