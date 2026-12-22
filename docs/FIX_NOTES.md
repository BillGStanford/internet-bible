# Fix notes

## 1. `syntax error ... case when p_key = 'vote_min_hours' then 0 else 1 end then`
Cause: PL/pgSQL ends an `IF` condition at the first `THEN` it sees, which was the one inside my `CASE`. Fixed in
`0005_voting_moderation.sql` (the value is computed into a variable first; the numeric cast is also no longer
evaluated before the type check).

Was 0005 applied partly? Run: `select to_regclass('public.moderators');`
- `null`  -> the failed run rolled back completely. Run the corrected whole `0005`, then `0006`, then `0007`.
- not null -> part of 0005 was kept. Do NOT re-run the whole file ("already exists" errors). Run only
  `docs/0005b_resume_if_0005_partly_applied.sql`, then `0006`, then `0007`.

## 2. Verses not showing on the page
Cause (most likely): in newer Supabase projects, tables you create are not automatically readable through the
API. The page then asks for verses, is denied, and shows empty leaves, while counts (which come from a function)
still work. That matches "16 of 1,000 verses" with blank pages. Fix: `0007_api_grants.sql` (idempotent).
Confirm with:
```sql
select has_table_privilege('anon', 'public.verses', 'select') as anon_can_read_verses;
```
`false` confirms it. After running 0007 reload the page (hard refresh). The server log now prints the real error
if reading ever fails again.
If it is `true` and the page is still blank, send me the result of
`select count(*), min(page_no), max(page_no) from public.verses where status='published';`
and your dev-server console output.

## 3. Verses still blank after 0007 (or if 0007 was never run)
Search, the contents list, the counter and the cooldown all use database functions, and they worked. Only the page's
direct table read failed. `0008_public_read_functions.sql` moves EVERY public read (reader, chapter/verse/book pages,
sitemap, collections, editions, share images) onto the same kind of function, so none of them depends on table
permissions. Run it in the SQL editor, restart `npm run dev`, hard-refresh. Check it directly:
```sql
select jsonb_array_length(public.read_spread(array[1,2])) as verses_on_first_spread;
```
It should return the number of verses on pages 1-2 (up to 20). If the app still cannot read, the page now shows a red
notice with the database error instead of silently going blank.
The moderation dashboard reads tables with the server key, which needs the `grant ... to service_role` lines in 0007.

## 4. Still blank with no red notice
No notice means either the app is still running OLD code, or the read function returned an empty list.
1. Run `supabase/diagnose.sql` (one row). `verses_returned_for_pages_1_2` should be 17 (or up to 20).
2. Run `0009_read_spread_fallback.sql` (places verses by sequence if stored page numbers do not match).
3. Confirm the running code is new: `lib/book.ts` must contain `read_spread`. If not, you are still on old files:
   extract `internet-bible-final.zip` OVER the project (keep your `.env.local`), re-apply any edits of your own
   (for example the header tagline), stop and restart `npm run dev`.
4. Open http://localhost:3000/api/spread?p=1 : the JSON `pages` must list the verses.

## 5. Data is fine (17 verses returned) but the page is blank
`diagnose.sql` runs as an admin, so it cannot prove the public site may call the function.
1. Run `0010_final_grants.sql` (last, idempotent). All three result columns must be `true`.
2. Open http://localhost:3000/api/spread?p=1 and read the JSON:
   - `pages` lists verses  -> hard-refresh the book page; done.
   - a `readError` key     -> that text is the real database error.
   - `pages` empty and NO `readError` key -> the running `lib/book.ts` is the OLD one. Replace it with the attached
     `lib/book.ts` (the only file the home page needs), restart `npm run dev`.

## 6. Pages overlapped / overflowed (fixed): measured pagination
Pages used to hold a fixed 10 verses regardless of length, so long verses overflowed and the write box collided with the pager.
Now the reader measures each verse at the real page width and fills pages only as far as they fit, adding pages whenever needed.
To apply: run `0011_read_book_text.sql` in the SQL editor, run `0010_final_grants.sql` again, replace the project files with
`internet-bible-final.zip` (keep `.env.local`; re-apply your header tagline edit), restart `npm run dev`.
Changed files that matter: `components/BookReader.tsx`, `components/BookPage.tsx`, `app/globals.css`, `lib/paginate.ts`,
`lib/book.ts`, `app/page.tsx`, `app/api/book/route.ts` (replaces `app/api/spread`).

## 7. Votes, GIFs, verse panel, new landing
Run `0012_verse_votes_and_gifs.sql`, then `0010_final_grants.sql` again. Add to `.env.local`:
```
GIF_API_KEY=your key        # server only
GIF_PROVIDER=giphy          # or tenor
```
Restart `npm run dev`. If `GIF_API_KEY` is empty the GIF icon and picker are hidden and everything else still works.
Not verified against a live provider: the GIPHY/Tenor response parsers follow their public docs but could not be tested with
the real service in the build sandbox. If GIFs do not appear, check the server console for "gif search failed".

## 8. Import and image cards
Run `0013_import_verses.sql`, then `0010_final_grants.sql` again. Extract the zip over your project and restart `npm run dev`.
- Import: sign in as an administrator, open `/moderation?tab=import`, choose a file, press **Preview**, read the result, then **Import**.
  Held verses (word-filter "review" rules, near-duplicates of removed text) appear in the Queue tab.
- Cards: open any verse, press **Save as image**. Direct links also appear on each verse's own page.
- The card image itself is drawn by `next/og` (satori) when the app runs. That library could not be run in the build sandbox, so the
  layout is verified in Chromium from the same layout tree; satori breaks lines slightly differently, so the font fit keeps a safety
  margin. If a card ever looks off, `lib/card.ts` (`fitFont`, `CHAR_W`) and `lib/card-layout.ts` are the only places to tune.
