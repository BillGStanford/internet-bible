export function SiteHeader({ live }: { live?: boolean | null }) {
  return (
    <header className="site-header">
      <a className="brand" href="/">
        <strong>The Internet Bible</strong>
        <span>Something we all build together.</span>
      </a>
      <nav aria-label="Site">
        {live !== undefined && live !== null && (
          <span className="live" data-on={live ? "true" : "false"} title={live ? "New verses appear as they are written" : "Reconnecting to live updates"}>
            <i aria-hidden="true" />{live ? "Live" : "Offline"}
          </span>
        )}
        <a href="/search">Search</a>
        <a href="/#contents">Contents</a>
        <a href="/contended">Contended Verses</a>
        <a href="/donate">Donate</a>
      </nav>
    </header>
  );
}
