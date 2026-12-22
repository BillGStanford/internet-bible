-- Public reading goes through SECURITY DEFINER functions, exactly like book_progress() and search_verses()
-- already do. The site therefore never depends on the API roles having direct SELECT on tables.
-- They return published content only. plpgsql bodies are checked at run time, so this file also applies
-- cleanly before 0005/0006 (functions that use later columns simply return empty until those exist).

create or replace function public.read_book(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return (select to_jsonb(x) from (select id, slug, title, subtitle from public.books where slug = p_slug) x);
end $$;

create or replace function public.read_book_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'title', b.title, 'subtitle', b.subtitle,
      'chapters', coalesce(s.chapters, 0), 'verses', coalesce(s.verses, 0)) order by b.sort_order)
    from public.books b
    left join (select book_id, count(distinct chapter_no) as chapters, count(*) as verses
               from public.verses where status = 'published' group by book_id) s on s.book_id = b.id), '[]'::jsonb);
end $$;

create or replace function public.read_spread(p_pages int[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_pages is null or cardinality(p_pages) > 4 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', v.id, 'seq', v.seq, 'chapter_no', v.chapter_no, 'verse_no', v.verse_no, 'page_no', v.page_no, 'body', v.body,
      'book', jsonb_build_object('slug', b.slug, 'title', b.title, 'subtitle', b.subtitle)) order by v.seq)
    from public.verses v join public.books b on b.id = v.book_id
    where v.status = 'published' and v.page_no = any (p_pages)), '[]'::jsonb);
end $$;

create or replace function public.read_first_page(p_slug text) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  return (select min(v.page_no) from public.verses v join public.books b on b.id = v.book_id
          where b.slug = p_slug and v.status = 'published');
end $$;

create or replace function public.read_outline(p_book uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object('chapter', chapter_no, 'verses', n) order by chapter_no)
    from (select chapter_no, count(*) as n from public.verses
          where book_id = p_book and status = 'published' group by chapter_no) q), '[]'::jsonb);
end $$;

create or replace function public.read_chapter(p_book uuid, p_chapter int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'seq', seq, 'chapter_no', chapter_no, 'verse_no', verse_no,
      'page_no', page_no, 'body', body, 'published_at', published_at) order by verse_no)
    from public.verses where book_id = p_book and chapter_no = p_chapter and status = 'published'), '[]'::jsonb);
end $$;

create or replace function public.read_verse(p_book uuid, p_chapter int, p_verse int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v public.verses; v_prev jsonb; v_next jsonb;
begin
  select * into v from public.verses
    where book_id = p_book and chapter_no = p_chapter and verse_no = p_verse and status = 'published';
  if not found then return null; end if;
  select jsonb_build_object('chapter_no', chapter_no, 'verse_no', verse_no, 'body', body) into v_prev
    from public.verses where book_id = p_book and status = 'published' and seq < v.seq order by seq desc limit 1;
  select jsonb_build_object('chapter_no', chapter_no, 'verse_no', verse_no, 'body', body) into v_next
    from public.verses where book_id = p_book and status = 'published' and seq > v.seq order by seq limit 1;
  return jsonb_build_object(
    'verse', jsonb_build_object('id', v.id, 'seq', v.seq, 'chapter_no', v.chapter_no, 'verse_no', v.verse_no,
      'page_no', v.page_no, 'body', v.body, 'published_at', v.published_at),
    'prev', v_prev, 'next', v_next);
end $$;

create or replace function public.read_verse_by_id(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return (select jsonb_build_object('slug', b.slug, 'book_title', b.title, 'chapter_no', v.chapter_no,
            'verse_no', v.verse_no, 'body', v.body)
          from public.verses v join public.books b on b.id = v.book_id
          where v.id = p_id and v.status = 'published');
end $$;

create or replace function public.read_sitemap() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object(
    'books', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug) order by b.sort_order) from public.books b
                       where exists (select 1 from public.verses v where v.book_id = b.id and v.status = 'published')), '[]'::jsonb),
    'chapters', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'chapter', chapter_no, 'verses', n))
                          from (select b.slug, v.chapter_no, count(*) as n from public.verses v join public.books b on b.id = v.book_id
                                where v.status = 'published' group by b.slug, v.chapter_no) q), '[]'::jsonb),
    'verses', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'chapter', chapter_no, 'verse', verse_no,
                          'body', body, 'published_at', published_at))
                        from (select b.slug, v.chapter_no, v.verse_no, v.body, v.published_at
                              from public.verses v join public.books b on b.id = v.book_id
                              where v.status = 'published' order by v.seq limit 45000) q), '[]'::jsonb));
end $$;

create or replace function public.read_featured(p_lim int default 60) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'chapter_no', chapter_no, 'verse_no', verse_no, 'body', body,
      'book', jsonb_build_object('slug', slug, 'title', title)) order by seq desc)
    from (select v.id, v.chapter_no, v.verse_no, v.body, v.seq, b.slug, b.title
          from public.verses v join public.books b on b.id = v.book_id
          where v.status = 'published' and v.featured order by v.seq desc limit least(greatest(p_lim, 1), 200)) q), '[]'::jsonb);
end $$;

create or replace function public.read_editions() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object('number', number, 'name', name, 'status', status, 'frozen_at', frozen_at,
      'verse_count', verse_count, 'chapter_count', chapter_count, 'content_hash', content_hash) order by number)
    from public.editions), '[]'::jsonb);
exception when undefined_table then
  return '[]'::jsonb;
end $$;

grant execute on function public.read_book(text), public.read_book_list(), public.read_spread(int[]), public.read_first_page(text),
  public.read_outline(uuid), public.read_chapter(uuid, int), public.read_verse(uuid, int, int), public.read_verse_by_id(uuid),
  public.read_sitemap(), public.read_featured(int), public.read_editions() to anon, authenticated, service_role;
