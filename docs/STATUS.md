# Build status

## Phase 3 (this ZIP, final): discovery, edition, launch
Done: migration 0006 (editions, freeze, snapshot, featured, retention, reserved slugs), SEO routes and metadata, sitemap and robots, generated share images, about/privacy/progress/collections/editions pages, print layout, `scripts/build-pdf.py` (tested), export script, edition integration test, donation and consent-gated ad components, full README and docs, test report. See `docs/TEST_REPORT.md` for exactly what was executed.

---

## Phase 2 (this ZIP): community and control
Done: migrations 0004-0005, reports and auto-contest, voting with the 20-votes / 72-hours / 60% rules, next-verse flow, rejected registry + near-duplicate review, moderator login and dashboard (queue, verses, filters, appeals, abuse, audit, admin settings), appeals page, admin bootstrap script, `scripts/voting-test.mjs`.

### Phase 2 verification
| Check | Result |
|---|---|
| Unit tests (now 27: adds decision rules and permissions) | 27 of 27 passed (executed) |
| `scripts/*.mjs` syntax | checked with `node --check` |
| Type check | Partial only (no packages installable here); only missing-package noise reported |
| SQL migrations 0004-0005, `test:voting`, moderation UI in a browser, lint, build | NOT run (no Postgres, no network). Treat as untested until you run them. |

The first real run of the SQL may surface typos; run `npm run test:voting` right after applying migrations and send me any failure.

---

## Phase 1 (this ZIP): foundation and the book
Done:
- Project scaffold (Next.js 15, TypeScript, Tailwind, Supabase)
- Migrations 0001-0003, seed, RLS, realtime publication
- Atomic sequencing, server cooldown, idempotency, duplicate/rejected checks, filter checks (all in SQL)
- Reader UI (desktop spread, mobile single page, swipe, keyboard, page-turn feedback honoring reduced motion)
- Write dialog with server-clock countdown; signed anonymous cookie; origin check; IP burst limiter
- Search by words and by reference; progress counter; table of contents from the database
- Header links to /contended and /donate (placeholder pages for now)

## Phase 2: done (see above)

## Phase 3: discovery, edition, launch
SEO routes (/genesis/1/1 etc.), sitemap, robots, metadata, share-image endpoint, collections, about/privacy/progress
pages, edition freeze and print PDF export, donation and ad configuration, README completion, deployment and domain docs,
production checklist, full test pass, final ZIP.

## Verification performed in phase 1
| Check | Result |
|---|---|
| Unit tests (`npm test`): validation, anon tokens, references, rate limiter | 16 of 16 passed (executed) |
| Type check | Partial only: the sandbox has no network, so React/Next/Supabase types were not installed. No errors other than missing-package ones were reported. Run `npm run typecheck`. |
| Lint, production build, UI in a browser | Not run (no dependencies installable) |
| SQL migrations on a real Postgres | Not run (no Postgres available). Written carefully but unexecuted. |
| Concurrency test | Written, not executed. Run it as described in the README. |
| Domain research / Namecheap | Not done in phase 1 (scheduled with phase 3; cannot be verified without live browsing) |
