import { cookies } from "next/headers";
import { SiteHeader } from "@/components/SiteHeader";
import { AppealForm } from "@/components/AppealForm";
import { adminClient } from "@/lib/supabase-server";
import { ANON_COOKIE, participantHash, verifyAnonCookie } from "@/lib/anon";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "Appeal a removal", robots: { index: false } };
type Row = { id: string; reference: string; body: string; status: string; appeal_status: string | null };

export default async function Appeal() {
  const id = verifyAnonCookie((await cookies()).get(ANON_COOKIE)?.value, env.anonTokenSecret);
  const rows: Row[] = id ? (((await adminClient().rpc("my_removed_verses", { p_token_hash: participantHash(id, env.anonTokenSecret) })).data ?? []) as Row[]) : [];
  return (
    <>
      <SiteHeader />
      <main className="sheet">
        <h1>Appeal a removal</h1>
        <p className="lede">Verses written in this browser that were hidden or removed. Only the browser that wrote a verse can appeal it.</p>
        {rows.length === 0 && <p className="lede">Nothing to appeal. <a href="/">Back to the book</a>.</p>}
        <ul className="results">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="r">{r.reference} · {r.status}</span>
              <p>{r.body}</p>
              {r.appeal_status === "open" ? <p><em>Appeal under review.</em></p>
                : r.appeal_status === "denied" ? <p><em>Appeal denied.</em></p>
                : r.appeal_status === "upheld" ? <p><em>Appeal upheld.</em></p>
                : <AppealForm verseId={r.id} />}
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
