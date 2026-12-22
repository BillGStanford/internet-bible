-- The reader paginates by measured height in the browser, so it needs the published text in order.
-- Capped at 5000 verses per call (one edition is 1,000 by default). If a book ever outgrows this,
-- load by chapter instead; see docs/DEPLOYMENT.md.
create or replace function public.read_book_text(p_limit int default 5000) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'seq', seq, 'chapter_no', chapter_no, 'verse_no', verse_no, 'body', body,
      'book', jsonb_build_object('slug', slug, 'title', title, 'subtitle', subtitle)) order by seq)
    from (select v.id, v.seq, v.chapter_no, v.verse_no, v.body, b.slug, b.title, b.subtitle
          from public.verses v join public.books b on b.id = v.book_id
          where v.status = 'published' order by v.seq limit least(greatest(p_limit, 1), 5000)) q), '[]'::jsonb);
end $$;
grant execute on function public.read_book_text(int) to anon, authenticated, service_role;
