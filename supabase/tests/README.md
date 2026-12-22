# Database tests

`scripts/concurrency-test.mjs` is the integration test for atomic sequencing, the
race-proof cooldown, idempotent retries and duplicate handling. It needs a live
Postgres (local `supabase start` is enough). Phase 2 adds SQL assertions for voting.
