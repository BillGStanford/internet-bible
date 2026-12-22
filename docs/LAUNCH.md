# Launch plan

Nothing here guarantees a spike. It gives the site the best chance and keeps it standing if one comes.

## Before anyone sees it
1. Deploy, apply migrations 0014 and 0015, and test writing, voting and moderating on a phone.
2. Remove the demo verses (see PRODUCTION_CHECKLIST.md).
3. Ask 20 to 40 friends to each write one real verse. An empty book gives visitors nothing to answer.
   Never write fake "community" verses or fake counts.
4. Check a shared link's preview in iMessage, WhatsApp, Discord and X.

## Launch week
- **Hacker News:** "Show HN: The internet writes one 1,000-verse book, one anonymous verse at a time". Post the link with no login, stay to answer comments, never ask for upvotes.
- **Reddit:** communities that allow project posts, such as r/InternetIsBeautiful or r/SideProject. Read each one's rules first.
- **Short video:** screen-record the pencil writing a verse, then the "Verse #N of 1,000" stamp. Post several, each with a different verse.
- **Daily:** post the Verse of the Day card and the day's prompt.
- **Creators and campus clubs:** offer a themed hour ("our community writes chapter 3 tonight").

## On the day
- Have at least two moderators. Watch the held queue.
- If real newcomers are being held, raise `surge_newcomer_limit` in Moderation > settings.
- Put a CDN with a short cache in front of public pages before a big post (DEPLOYMENT.md).

## Measure
Verses per day, share of visitors who write, and where visitors come from (your host's aggregate analytics; no tracking added to the site).
