# The Internet Bible

*Something we all build together.* A satirical scripture written by the internet, one verse at a time.
This is a **community-created parody**, not an authentic religious text.

**Status: all three phases delivered.** Read `docs/TEST_REPORT.md` first: it states exactly what was executed and what still needs your machine, your Supabase project, or your credentials.

## Features
- **Open-book reader with measured pagination**: every verse is measured at the real page width and pages are filled only as far as they fit; when a page is full a new one starts, and the "write the next verse" box always has its own room (it moves to a fresh page if needed). Nothing overlaps, nothing is packed. Two facing pages on desktop, one page with swipe on mobile, contents/search/share rail, keyboard and swipe navigation, reduced-motion safe. Verse numbers link to permanent pages.
- **Anonymous writing**: no accounts; signed first-party cookie; **10-minute cooldown enforced in Postgres** (race-proof, survives refresh and extra tabs); idempotent retries; duplicate, rejected-text and filter checks.
- **Atomic sequencing**: a single-row counter locked inside the same transaction as the insert. No duplicate positions, no phantom gaps.
- **Live updates**: Supabase Realtime notifies, then the client reconciles with the database.
- **Contended Verses** (`/contended`): reports, community vote, 20 votes / 72 hours / more than 60% rules, next-verse flow, rejected registry and near-duplicate review.
- **Moderation** (`/moderation`): Supabase Auth, roles, queue, filtered-term editor, appeals, abuse view, append-only audit log, featured verses, admin settings, edition freeze.
- **SEO**: server-rendered `/books`, `/<book>`, `/<book>/<chapter>`, `/<book>/<chapter>/<verse>`, `/verse/<id>` (308 to canonical), canonical URLs, breadcrumbs, JSON-LD (BreadcrumbList and an honest "parody" WebPage), `sitemap.xml` from published content only, `robots.txt`, thin-page noindex rules.
- **Social previews**: server-rendered Open Graph and Twitter metadata and a generated 1200x630 parchment image per verse (`/og/verse/<id>`) and per page (`/og/site`).
- **Editions**: target 1,000 verses / 50 chapters (editable). At the target new verses stop; admin settles outstanding items, freezes (immutable snapshot + SHA-256), exports JSON, and builds a typeset 6x9in PDF. A later edition continues without touching the frozen one.
- **Verse reactions**: click a verse (or press Enter on it) to open its panel: upvote/downvote (one per browser, changeable, not on your own verse) and the GIFs people sent. A tiny citation-style marker (`▲12`) in the number gutter shows the upvote count; the flag and GIF icons appear in the gutter on hover (always faintly visible on touch screens). GIFs: set `GIF_API_KEY` (and `GIF_PROVIDER=giphy|tenor`); the key stays on the server, the browser only searches through `/api/gifs/search`, and a GIF is accepted only after the server looks its ID up at the provider, so stored URLs always come from the provider (and the database refuses any other host). Per browser: 3 GIFs per verse, 10 per hour. Moderators hide GIFs in the `gifs` tab.
- **Import verses** (`/moderation?tab=import`, administrators only): upload or paste JSON (a list of strings, or objects with `text`/`author`/`created_at`, or `{ "verses": [...] }`; up to 2,000 per file). **Preview** shows what would be published, held for review, or skipped (and why) and saves nothing; **Import** then runs the same engine as live writing in file order: normalisation, duplicate and previously-rejected checks, word filters, near-duplicate review, the edition target, and the sequencer that assigns permanent references. Re-importing the same file is harmless (duplicates are skipped). Every import is recorded in `import_batches` and the audit log.
- **Image cards**: in a verse's panel, **Save as image** downloads a card in one click (your last style and size are remembered); **Style & size** previews it first. Parchment (double-ruled manuscript frame) or Dark (gold on near-black); sizes: X 1200x675, Instagram square 1080x1080, Instagram portrait 1080x1350, TikTok/Reels/Stories 1080x1920 with the text kept out of the app-button zones. On phones **Share…** hands the image straight to the share sheet. Each verse's permanent page also lists direct download links. Cards are generated on our server (`/og/card?id=…&style=…&format=…`), published verses only, no third parties.
- **Landing**: the book opens on the last page that has verses, with a "Go to the page that needs a verse" button that jumps to the unfinished page.
- **Funding**: donation link (`DONATE_URL`), consent-gated AdSense slot outside the text, off by default.
- Pages: about, privacy, progress, collections, editions, donate.

## Flood protection, discovery and sharing
- **Surge hold** (`0014`): after `surge_newcomer_limit` (30) first-time verses from new browsers in `surge_window_minutes` (10), further first verses are held for a moderator. The held queue is capped at `surge_queue_max` (200). Nothing uses IP addresses or fingerprints. It slows scripts but does not prove anyone is human.
- **Vote age**: a browser must be `vote_min_age_minutes` (60) old to vote on removing a verse.
- **Pages**: `/` home, `/read` book (old `/?v=` links redirect), `/scroll` continuous and distraction-free, `/today`, `/random`, `/saved` (browser-local), `/embed/<id>`.

## Setup (step by step)

### 1. Clone and install
```bash
git clone https://github.com/BillGStanford/internet-bible && cd internet-bible
npm install            # creates package-lock.json (commit it). Node 22.6+ required.
```

### 2. Create a Supabase project
Create a project at supabase.com. In **Project Settings -> API** copy the Project URL, the `anon` key and the `service_role` key. In **Authentication -> Providers** keep Email enabled (moderators sign in with it).

### 3. Environment variables
```bash
cp .env.example .env.local
openssl rand -base64 48        # paste as ANON_TOKEN_SECRET
```
Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANON_TOKEN_SECRET`, `NEXT_PUBLIC_SITE_URL`. The service-role key and token secret are server-only. Never prefix them with `NEXT_PUBLIC_`, never commit `.env.local`. Changing `ANON_TOKEN_SECRET` later resets every visitor's anonymous identity.

### 4. Apply migrations and seed
Supabase CLI:
```bash
npx supabase login && npx supabase link --project-ref YOUR_REF
npx supabase db push
```
Then run `supabase/seed.sql` in the dashboard SQL editor.

Dashboard only: in **SQL Editor** run these files **one at a time, in order, each as its own run** (`0004` adds an enum value and must commit before `0005`):
`0001_core_schema.sql`, `0002_functions.sql`, `0003_rls_and_realtime.sql`, `0004_verse_rejected_status.sql`, `0005_voting_moderation.sql`, `0006_editions_featured_retention.sql`, `0007_api_grants.sql`, `0008_public_read_functions.sql`, `0009_read_spread_fallback.sql`, `0010_final_grants.sql`, `0011_read_book_text.sql`, `0012_verse_votes_and_gifs.sql`, `0013_import_verses.sql`, `0014_anti_flood.sql`, `0015_daily_and_random.sql`, then `0010_final_grants.sql` once more (always last), then `supabase/seed.sql`.

The seed adds the 15-verse demo chapter (flagged `is_demo`) and two example filter rules. **Before launch, remove demo content** (see `docs/PRODUCTION_CHECKLIST.md`).

### 5. Create the first administrator
```bash
set -a; source .env.local; set +a
npm run create-admin -- you@example.com        # prompts for a password (12+ chars)
```
Add moderators the same way: `npm run create-admin -- other@example.com moderator`.
SQL alternative: create the user in Authentication -> Users, then
`insert into public.moderators (user_id, role) select id, 'admin' from auth.users where email = 'you@example.com';`
Sign in at `/moderation/login`.

### 6. Run locally
```bash
npm run dev            # http://localhost:3000
```

### 7. Tests
```bash
npm test               # unit tests (Node, no database)
npm run test:layout    # real-browser layout test of the open book (pip install playwright; playwright install chromium; Node 22.13+)
npm run test:cards     # real-browser test of the social cards (all styles x sizes x verse lengths)
npm run test:pdf       # real PDF export test (needs: pip install reportlab pypdf; poppler's pdftotext for 2 checks)
npm run typecheck && npm run lint && npm run build
# Integration tests: LOCAL or scratch database only (they write data; test:edition freezes an edition)
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... SUPABASE_ANON_KEY=... npm run test:concurrency
SUPABASE_URL=...  SUPABASE_SERVICE_ROLE_KEY=... SUPABASE_ANON_KEY=... npm run test:voting
SUPABASE_URL=...  SUPABASE_SERVICE_ROLE_KEY=... SUPABASE_ANON_KEY=... npm run test:edition
```
Local database: `npx supabase start` prints the local URL and keys; `npx supabase db reset` applies all migrations and the seed.

### 8. Production build
```bash
npm run build && npm start
```

### 9. Deploy, domain, Search Console, donations, ads, printing, backups
See **`docs/DEPLOYMENT.md`** (deploy, custom domain, Google Search Console and sitemap, donations, advertising, physical edition workflow, backup and restore) and **`docs/PRODUCTION_CHECKLIST.md`**. Domain research and name notes are in **`docs/DOMAIN.md`**.

## How the key rules work
- **Cooldown**: stored on the participant row. `submit_verse()` locks that row, so parallel requests queue and only one succeeds. The UI countdown is display only, offset by server time.
- **Unique positions**: `internal_publish_verse()` increments a locked counter in the same transaction as the insert; failures roll the counter back. `UNIQUE(seq)` and `UNIQUE(book, chapter, verse)` are the safety net.
- **Removed verses (decision)**: the row and reference stay; the reading edition omits the text and keeps the numbering gap. References never shift.
- **Pages**: page breaks are computed in the browser from measured heights, so page numbers depend on screen size (a phone has more pages than a desktop). Permanent references are the verse references (Genesis 1:16); links into the book use them (`/?v=genesis-1-16`), never page numbers. The print edition is typeset separately. The reader loads up to 5,000 published verses at once; beyond that, load by chapter.
- **Editions**: new verses join the single open edition; at the target, publishing stops; `freeze_edition` copies the accepted text into an immutable table and records a SHA-256 over `book chapter:verse text` lines in order.

## Security model
- Browsers never write to the database. All writes go through route handlers using the service-role key, calling SECURITY DEFINER functions. RLS exposes only published verses, books, public settings and editions.
- Moderator session: httpOnly, SameSite=Strict cookie (max 8 hours), re-verified with Supabase Auth on every request; the role is read from `moderators` and checked again inside each SQL function. Sessions are not auto-refreshed; sign in again after expiry.
- Origin check on every mutation, JSON-only bodies, per-IP burst limiter (in memory per instance; the database limits are authoritative), React escapes all verse text, JSON-LD escapes `<`.
- Audit log and frozen editions are protected by triggers (no update/delete/truncate).

## Known limits (honest)
- One cookie is not one human. Clearing cookies gives a new identity; voting can be gamed with many browsers. The 10-minute rule, per-token vote limits and the abuse tab slow this down; they cannot prove uniqueness. Browser fingerprinting is deliberately not used.
- Public pages are rendered on demand (no-store fetches) so new verses never hide behind a stale cache. If traffic grows, put a CDN with short `s-maxage` in front (see `docs/DEPLOYMENT.md`).
- The 10-minute countdown on the button shows whenever this browser has an active cooldown; the server decides regardless.
- Emoji and other glyphs missing from Liberation Serif are dropped (and reported) in the print PDF.
