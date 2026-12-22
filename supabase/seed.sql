-- Development / demonstration seed. All verses are flagged is_demo = true.
-- Before launching production, either keep this chapter on purpose or run:
--   delete from public.verses where is_demo; update public.sequence_state set last_seq = 0;
-- (only safe while no real verses exist.)

insert into public.books (slug, title, subtitle, sort_order, max_chapters) values
  ('genesis',         'Genesis',               'The Beginning of Everything', 1, 50),
  ('exodus',          'Exodus',                null, 2, 50),
  ('leviticus',       'Leviticus',             null, 3, 50),
  ('numbers',         'Numbers',               null, 4, 50),
  ('deuteronomy',     'Deuteronomy',           null, 5, 50),
  ('the-book-of-memes',      'The Book of Memes',      null, 6, 50),
  ('the-book-of-work',       'The Book of Work',       null, 7, 50),
  ('the-book-of-love',       'The Book of Love',       null, 8, 50),
  ('the-book-of-technology', 'The Book of Technology', null, 9, 50),
  ('the-book-of-chaos',      'The Book of Chaos',      null, 10, 50)
on conflict (slug) do nothing;

-- Example filter rules. Moderators replace these in phase 2 without redeploying.
insert into public.filtered_terms (term, match_type, action, note) values
  ('buy followers', 'phrase',    'review', 'Demo rule: spam-like phrase goes to review'),
  ('spamlink.example', 'substring', 'block', 'Demo rule: blocked outright')
on conflict do nothing;

do $$
declare
  t text;
  texts text[] := array[
    'In the beginning, there was nothing, and then someone asked if the Wi-Fi password was available.',
    'And the people saw that the Wi-Fi was free, and they did not question who paid the bill.',
    'Then came the advertisements, and lo, they were everywhere.',
    'And the people said, “This must be a sign,” and they scrolled for hours.',
    'And God said, “Let there be memes,” and there were memes.',
    'And it was good.',
    'Then came the overthinkers, and they made everything complicated.',
    'And the people divided into two groups: those who use dark mode and those who do not.',
    'And God saw that it was not balanced, so He created the group chats.',
    'And the group chats were a source of both great wisdom and great chaos.',
    'And the people said, “Let us make a plan,” but it was never followed.',
    'And someone always said, “Just one more episode,” and it became three.',
    'And the earth was filled with notifications, and the people were happy.',
    'And God said, “It is good,” but also, “Go outside sometimes.”',
    'And the people laughed, for they had no idea what outside was.'
  ];
begin
  if not exists (select 1 from public.verses) then
    foreach t in array texts loop
      perform public.internal_publish_verse(t, null, 'Demo Scribe', null, true);
    end loop;
  end if;
end $$;
