# Test and verification report (final delivery)

Be skeptical of any "done" claim that is not in the Executed column. This project was built in a sandbox with **no network and no Postgres**, so `npm install`, the Next.js build, a browser, and a live Supabase were not available.

## Executed in the build sandbox (real runs)
| What | Result |
|---|---|
| `npm test`, 70 unit tests (incl. the pagination rules: capacity, order, write-box room, left/right widths, oversize verse, determinism): verse validation and normalization, duplicate folding, anonymous signed cookies and hashes, reference parsing, page/spread math, rate limiter, decision rules (20 votes / 72 h / more than 60%, exactly 60% is not enough), role permissions, SEO helpers (canonical URLs, titles, descriptions, indexing thresholds, JSON-LD, sitemap contents), page navigation math for desktop spreads and mobile pages, reconciliation clamp | 70 of 70 passed |
| `npm run test:pdf`, 12 tests on a real generated PDF: 6x9in trim, front matter and parody notice, fingerprint printed, contents page numbers match the actual pages, every verse present and in order, chapter and book headings, body folios 1..N with none on front pages, verse numbers are text (this test caught a real bug), unsupported glyphs reported not boxed, fonts embedded, PDF outline | 12 of 12 passed |
| Visual check of the PDF's first pages (rendered to an image) | looked correct |
| `node --check` on every script | OK |
| Partial `tsc`: only "cannot find module" noise from uninstalled packages remained | no other errors reported (not a substitute for `npm run typecheck`) |
| Static SQL sanity (balanced quotes/parentheses) | OK (not a substitute for running it) |
| Secrets scan; service-role key only referenced from server-only modules | clean |

| `npm run test:layout`: **real Chromium** renders the project's actual stylesheet and the same measuring and pagination code at 6 screen sizes x 6 scenarios (17 verses, 60 mixed lengths, 40 verses of the maximum 500 characters, 100 very short verses, a very long book name, empty book). Checks on every page: no overflow, the write box inside its page, pager and page number never overlapping, pager on one line, every verse an exact whole number of text lines, no verse lost or duplicated. The test also checks the gutter: the upvote citation never overlaps its verse number, the hover icons stay inside their own verse and gutter, and neither changes any verse's height. Two deliberate sabotages (pages claimed 120px taller; citation moved onto the number) were each confirmed to FAIL the test. The test found and I fixed three real bugs: the Challenge link wrapping and inflating verse spacing, the running header wrapping on the narrow right page, and pages stretching past the book instead of scrolling | 36 of 36 configurations passed |

| GIF helpers and rules (unit): host allowlist rejects look-alike domains (`giphy.com.evil.example`), http, data: and javascript: URLs; GIPHY and Tenor parsers drop items with unsafe URLs; query/paging/id validation; compact counts; landing-page rule | passed, **using sample responses written from the providers' public docs, not live responses** |

| `npm run test:cards`: the exact layout tree the server renders is turned into DOM in **Chromium** for 2 styles x 4 sizes x 6 verse lengths (16 to 500 characters, plus a long book name) = 48 cards. Checks: nothing outside the card; verse inside its box; no collision with header/footer or the inner rule; 9:16 text inside the TikTok/Reels/Stories safe zone; font never below 26px. Disabling the font fitting was confirmed to FAIL it. It also caught the header/footer touching the inner rule, which I fixed. Screenshots land in `tests/browser/out/` | 0 problems in 48 cards |
| Import parser (unit): strings, objects, `{verses:[]}`, field aliases, BOM, bad entries reported by position, size limits | passed |

## Written but NOT executed (need your machine and a database)
| What | How to run |
|---|---|
| `npm run typecheck`, `npm run lint`, `npm run build` | after `npm install` |
| SQL migrations 0001-0006 and the seed on a real Postgres | `supabase db reset` locally, or the dashboard steps in the README |
| `npm run test:concurrency`: 40 simultaneous writers get unique, contiguous positions; same-identity burst yields exactly one success; idempotent replay; duplicate and simultaneous-twin handling; a rejected attempt does not burn the cooldown | local/scratch DB |
| `npm run test:voting`: reports promote to a vote; one vote per token (including parallel repeats); thresholds incl. exactly 60%; the 72-hour minimum; rejected registry and near-duplicate review; filters; audit log immutability; moderator functions refuse non-moderators; RLS as an anonymous client | local/scratch DB |
| `npm run test:edition`: target stops publishing; freeze refused while work is outstanding; role checks; hash recomputation; immutability; closed state; next edition; anon access | local/scratch DB (freezes an edition) |
| The real Next.js app in a browser (the layout test uses a harness that shares the stylesheet and measuring code, not the React tree itself): page-turn feedback, swipe, keyboard, write dialog and countdown, realtime between two browsers, challenge and vote screens, moderation dashboard | `npm run dev` |
| Social preview rendering of `/og/verse/<id>` and platform debuggers | after deploy |
| Playwright-style end-to-end tests for mobile navigation and realtime reconciliation | not written: the navigation and reconciliation rules are covered as pure functions; the browser behavior itself is unexecuted |

## Not verified for the votes / GIF feature
SQL `0012` (never run on Postgres); the GIPHY/Tenor HTTP calls (never called: no network and no key here); the verse panel, picker, vote buttons and the jump-to-unfinished-page button in the real running app. Run `0012`, add `GIF_API_KEY`, then try: vote on someone else's verse, send a GIF, open the panel in a second browser.

## Not verified for import and image cards
SQL `0013` (never run on Postgres); the import screen and upload in the real app; the PNG itself as drawn by satori/`next/og` (not runnable in the sandbox; layout verified in Chromium instead, so line breaks may differ slightly); the download and native-share buttons on real devices. Run `0013`, try Preview then Import with a 3-verse file, open `/og/card?id=<a verse id>&style=dark&format=story` in a browser.

## Requires credentials or external action (cannot be done by this code)
Supabase project and keys; domain registration (nothing was purchased; availability and prices unverified, see `docs/DOMAIN.md`); hosting; payment provider link for donations; Google AdSense approval; Search Console verification; physical printing (nothing has been printed or published).

## Known risks to look at first on the first real run
1. The SQL was written without a Postgres to run it against. Run the three integration scripts immediately after applying migrations; fix-ups, if any, are likely to be small typos.
2. Next.js 15 route typing: `params` and `searchParams` are Promises (handled), but run `npm run build` to catch anything the partial type check could not.
3. Public pages render on demand; add a short CDN cache if traffic requires it.
