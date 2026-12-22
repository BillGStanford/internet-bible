# Production readiness checklist

Tick each item on your own deployment. Items marked (you) need your credentials or a decision.

## Before launch
- [ ] `npm run typecheck && npm run lint && npm run build` pass on your machine
- [ ] `npm test` and `npm run test:pdf` pass
- [ ] All migrations (0001 to 0015, then 0010 again) applied to the production project, in order (you)
- [ ] Integration tests passed on a LOCAL or scratch database: `test:concurrency`, `test:voting`, `test:edition`
- [ ] Demo content removed. While no real verses exist: `delete from public.verses where is_demo; update public.sequence_state set last_seq = 0;` (or keep the demo chapter deliberately)
- [ ] Example filter rules reviewed or replaced in `/moderation?tab=filters`
- [ ] First admin created with a strong unique password (you)
- [ ] `ANON_TOKEN_SECRET` generated randomly (32+ chars) and stored only in the host's secret store (you)
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is NOT in any `NEXT_PUBLIC_` variable, the repository, or browser bundles
- [ ] `NEXT_PUBLIC_SITE_URL` equals the final https origin
- [ ] Realtime: `verses` is in the `supabase_realtime` publication
- [ ] Row Level Security enabled on every table (migrations do this; confirm in Table Editor)
- [ ] Supabase Auth: email confirmations and password policy set; public sign-ups disabled if you do not need them (moderators are created by script) (you)
- [ ] `/moderation` returns the sign-in page when logged out, and API actions return 401/403 without a session
- [ ] Privacy page reviewed against what you actually enabled (ads, donation provider); a contact address set
- [ ] `/robots.txt` and `/sitemap.xml` load; sitemap contains only published pages
- [ ] Share preview checked with the platform debuggers (Facebook Sharing Debugger, X/LinkedIn inspectors, Discord/WhatsApp paste test) (you)
- [ ] Search Console property verified and sitemap submitted (you)

## Operations
- [ ] Backup taken and a restore rehearsed (docs/DEPLOYMENT.md section 7)
- [ ] Weekly `purge_abuse_data(90)` scheduled
- [ ] A second administrator exists
- [ ] Moderation coverage agreed: who reviews held verses and open votes, and how often
- [ ] Donation page tested end to end with your provider (you)
- [ ] Ads: only after AdSense approval; consent notice appears; nothing loads before "Allow ads" (you)

## Edition day
- [ ] Target reached; outstanding items settled; edition frozen; hash recorded somewhere independent
- [ ] PDF reviewed page by page; proof copy ordered before the print run (you)
