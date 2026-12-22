import { cookies } from "next/headers";
import { SiteHeader } from "@/components/SiteHeader";
import { Voter, type Next } from "@/components/Voter";
import { adminClient, publicClient } from "@/lib/supabase-server";
import { ANON_COOKIE, participantHash, verifyAnonCookie } from "@/lib/anon";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Contended Verses",
  description: "Challenged verses of The Internet Bible. Vote to keep or remove each one.",
  robots: { index: false, follow: true },
};

type Decided = { reference: string; decision: string; keep_votes: number; remove_votes: number; decided_at: string };
const OUTCOME: Record<string, string> = { keep: "Kept", remove: "Removed", inconclusive: "Closed without a decision (kept)" };

export default async function Contended() {
  const id = verifyAnonCookie((await cookies()).get(ANON_COOKIE)?.value, env.anonTokenSecret);
  const hash = id ? participantHash(id, env.anonTokenSecret) : "none".padEnd(32, "0");
  const [{ data: next }, { data: decided }] = await Promise.all([
    adminClient().rpc("next_contended", { p_token_hash: hash }),
    publicClient().rpc("recent_decisions", { lim: 8 }),
  ]);
  const initial: Next = (next as Next) ?? { challenge: null, remaining: 0 };
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <h1>Contended Verses</h1>
        <p className="lede">Readers challenged these verses. You decide whether each stays in the book. One vote per verse, and votes can&apos;t be changed.</p>
        <Voter initial={initial} />
        {((decided ?? []) as Decided[]).length > 0 && (
          <section style={{ marginTop: 36 }}>
            <h2 className="lede" style={{ fontSize: "1.2rem" }}>Recently decided</h2>
            <ul className="results">
              {((decided ?? []) as Decided[]).map((d, i) => (
                <li key={i}><span className="r">{d.reference}</span><br />{OUTCOME[d.decision] ?? d.decision} · Keep {d.keep_votes}, Remove {d.remove_votes}</li>
              ))}
            </ul>
          </section>
        )}
        <p className="lede" style={{ marginTop: 28, fontSize: "0.98rem" }}>
          Voting uses an anonymous browser token, so determined people can vote more than once from several browsers.
          A decision needs at least 20 votes over at least 72 hours and more than 60% one way. <a href="/appeal">Wrote a verse that was removed? Appeal.</a>
        </p>
      </main>
    </>
  );
}
