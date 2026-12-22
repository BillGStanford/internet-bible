import { SiteHeader } from "@/components/SiteHeader";
import { Crumbs } from "@/components/Crumbs";

export const metadata = {
  title: "Privacy",
  description: "Plain-language privacy notice for The Internet Bible: no accounts, no tracking, one limited anonymous identifier to stop spam.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <>
      <SiteHeader />
      <main className="sheet prose">
        <Crumbs items={[{ name: "The Internet Bible", href: "/" }, { name: "Privacy" }]} />
        <h1>Privacy</h1>
        <p className="lede">No account required. No tracking. Just write.</p>
        <h2>What we use</h2>
        <p>To enforce the one-verse-every-ten-minutes rule, to stop duplicate votes and to fight spam, your browser keeps one first-party cookie called <code>ib_anon</code>. It holds a random value signed by our server. It does not contain your name, email, device details or location. It lasts one year and is not used for advertising.</p>
        <p>Our database stores a one-way hash of that value (not the value itself), a random display name such as “Anonymous #1234”, the verses you write, your votes and challenges, and timestamps. We do not store your IP address. A short-lived counter in server memory uses your IP address only to slow down request floods, and is not written to the database.</p>
        <h2>Votes and GIF reactions</h2>
        <p>Up and down votes on verses and GIF reactions are stored against the same anonymous identifier. Visitors see only the counts and the GIFs, never who sent them. GIF searches go through our server, which sends the search words and our API key to the GIF provider (GIPHY or Tenor, whichever the operator has set up); the provider does not receive your address from us. When you open a verse&rsquo;s panel, your browser loads the GIF images directly from the provider&rsquo;s servers, which can see your IP address and that your browser requested those images. Nothing is loaded from them on the main book pages.</p>
        <h2>What this does not do</h2>
        <p>One cookie is not one person. If you clear your cookies you become a new anonymous participant, and a determined person can vote from several browsers. We say so plainly rather than pretending the system is perfect. We do not fingerprint devices.</p>
        <h2>Who sees what</h2>
        <p>Published verses are public. Votes, challenges and cookie hashes are visible only to moderators and administrators, who sign in with an email address and password. Moderator actions are recorded in an append-only audit log. Records of suspicious activity are deleted after 90 days.</p>
        <h2>Advertising and donations</h2>
        <p>Nothing from an advertiser loads unless you click “Allow ads”. If you do, your browser contacts Google AdSense (pagead2.googlesyndication.com and related Google domains), which may set its own cookies and process data under Google’s policies. Choose “No thanks” and nothing is loaded; you can clear the choice by clearing this site’s storage. Donations are made on our payment provider’s own site, which has its own privacy policy. We do not receive your card details.</p>
        <h2>Your choices</h2>
        <p>You can delete the cookie at any time. Because we cannot tell who wrote a verse once the cookie is gone, we cannot later link a verse to a person. To ask for something to be removed, challenge the verse or contact the operators using the address on the donation page.</p>
        <p><a href="/">Back to the book</a></p>
      </main>
    </>
  );
}
