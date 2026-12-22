# Deployment and operations

## 1. Deploy the app (Vercel, or any Node 22 host for Next.js 15)
1. Push the project to a Git repository (never commit `.env.local`).
2. Import it in Vercel. Framework preset: Next.js. Node 22.
3. Add environment variables (Production and Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANON_TOKEN_SECRET`, `NEXT_PUBLIC_SITE_URL` (your final https URL, no trailing slash), optionally `DONATE_URL`, `CONTACT_EMAIL`, `NEXT_PUBLIC_ADSENSE_CLIENT`, `NEXT_PUBLIC_ADSENSE_SLOT`.
4. Deploy. Check `/`, `/sitemap.xml`, `/robots.txt`, `/og/site`, `/moderation/login`.
5. In Supabase **Database -> Replication**, confirm `verses` is in the `supabase_realtime` publication (migration 0003 does this).
6. Optional CDN caching: public content pages are dynamic. If you add caching, keep `s-maxage` at 30-60 seconds so new verses appear promptly.

The share-image routes read fonts from `assets/fonts`; `next.config.mjs` includes them in the serverless bundle.

## 2. Custom domain
1. Register a domain (see `docs/DOMAIN.md`). Registration is manual: nothing here purchases anything.
2. Vercel -> Project -> Settings -> Domains -> add the domain; create the DNS records Vercel shows (A/CNAME) at your registrar.
3. Set `NEXT_PUBLIC_SITE_URL` to the new https origin and redeploy. Canonical URLs, the sitemap and share images all derive from it.
4. Supabase -> Authentication -> URL configuration: add the site URL.

## 3. Google Search Console
1. https://search.google.com/search-console -> Add property -> Domain (DNS TXT verification) or URL prefix.
2. After verification: Sitemaps -> submit `https://YOUR-DOMAIN/sitemap.xml`.
3. Use URL Inspection on `/`, a chapter and a verse to confirm they render and are indexable.
4. Expect thin verse pages (under 25 characters) and chapters with fewer than 3 verses to be `noindex` by design. Indexing and ranking are Google's decision; nothing here can promise traffic.

## 4. Donations
1. Create a payment page with a provider you choose (for example a Stripe Payment Link, Ko-fi or Open Collective). Use a link that goes to the provider's own page.
2. Set `DONATE_URL` (https only) and `CONTACT_EMAIL`, redeploy. The donate page then shows the button.
3. This app never handles card data and never marks a donation as received; confirmation comes from your provider. Donations do not alter votes or moderation.

## 5. Advertising (optional, off by default)
1. Apply to Google AdSense for your live domain. Approval is Google's decision.
2. After approval set `NEXT_PUBLIC_ADSENSE_CLIENT` (ca-pub-...) and `NEXT_PUBLIC_ADSENSE_SLOT`, redeploy.
3. Visitors see a short notice; nothing from Google loads until they click "Allow ads". Slots sit under the book and at the foot of the books, book and chapter pages, never between verses.
4. Third-party requests after consent: `pagead2.googlesyndication.com` and related Google ad domains. The privacy page already says so; update it if you add other networks.

## 6. Producing the physical edition
1. Watch `/progress`. At the target, publishing stops (`edition_full`).
2. `/moderation?tab=queue` and `?tab=appeals`: settle every held verse, open vote, report and appeal. Reasons: freezing refuses while any remain.
3. `/moderation?tab=editions` (admin): **Freeze the open edition**. This is permanent. It stores the immutable snapshot and the SHA-256.
4. Export and typeset:
   ```bash
   set -a; source .env.local; set +a
   npm run export:edition -- 1 edition-1.json
   pip install reportlab
   npm run build:pdf -- edition-1.json internet-bible-edition-1.pdf
   ```
   Preview before freezing: `npm run export:edition -- --preview preview.json` (service-role key; clearly labelled PREVIEW).
5. Check the PDF (6x9in, embedded fonts, contents, folios, parody notice and fingerprint on the copyright page). Add a cover and decide ISBN, paper and binding with your printer; those are outside this software.
6. Upload to a print-on-demand or offset printer of your choice, order a proof copy, review it, then order the run. **Nothing has been printed by this project.**
7. Admin -> Editions -> **Start the next edition** to resume writing. The frozen edition stays online at `/editions/1`.
Alternative layout: `/editions/1/print` is a browser print stylesheet (Print -> Save as PDF).

## 7. Backups and restore
- Supabase paid plans include automated backups; on any plan, take your own logical backup regularly:
  ```bash
  pg_dump "postgresql://postgres:PASSWORD@db.YOUR-REF.supabase.co:5432/postgres" \
    --schema=public --no-owner --format=custom --file=backup-$(date +%F).dump
  ```
  (Get the connection string from Project Settings -> Database.) Also keep exports of each frozen edition JSON and PDF.
- Restore into a fresh Supabase project: apply migrations 0001-0006 first (empty schema), then
  ```bash
  pg_restore --data-only --disable-triggers --no-owner -d "postgresql://...NEW..." backup-DATE.dump
  ```
  `--disable-triggers` lets the immutable-table triggers and edition guard accept restored rows. Recreate moderator accounts in Auth (`npm run create-admin`), because `auth.users` is not part of the `public` dump, then re-insert `moderators` rows. Run `select public.book_progress();` and open `/` to verify.
- Test a restore once before you need one.

## 8. Routine operations
- Weekly: `select public.purge_abuse_data(90);` (or schedule with pg_cron) to apply the retention rule on suspicious-activity records.
- Review the Abuse and Audit tabs. Rotate `SUPABASE_SERVICE_ROLE_KEY` if it is ever exposed.
