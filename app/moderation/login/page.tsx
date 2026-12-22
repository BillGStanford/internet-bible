export const metadata = { title: "Moderator sign-in", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  credentials: "Email or password is incorrect, or this account is not a moderator.",
  rate: "Too many attempts. Wait ten minutes and try again.",
  origin: "Request blocked. Reload the page and try again.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const err = (await searchParams).error;
  return (
    <main className="sheet" style={{ maxWidth: 460 }}>
      <h1>Moderation</h1>
      <p className="lede">Authorised moderators only.</p>
      <form method="post" action="/api/moderation/login" className="modform">
        <label>Email<input type="email" name="email" required autoComplete="username" /></label>
        <label>Password<input type="password" name="password" required autoComplete="current-password" /></label>
        {err && <p role="alert" style={{ color: "#7a2a14" }}>{ERRORS[err] ?? "Sign-in failed."}</p>}
        <button className="btn primary" type="submit">Sign in</button>
      </form>
    </main>
  );
}
