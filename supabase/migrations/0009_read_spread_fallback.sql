-- read_spread: if no verse has a stored page_no matching the requested pages, place verses by their
-- publication sequence instead (page = ceil(seq / verses_per_page)). Verses always appear.
create or replace function public.read_spread(p_pages int[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_vpp int := public.setting_int('verses_per_page', 10); v_lo int; v_hi int; r jsonb;
begin
  if p_pages is null or cardinality(p_pages) = 0 or cardinality(p_pages) > 4 then return '[]'::jsonb; end if;

  select jsonb_agg(jsonb_build_object(
      'id', v.id, 'seq', v.seq, 'chapter_no', v.chapter_no, 'verse_no', v.verse_no, 'page_no', v.page_no, 'body', v.body,
      'book', jsonb_build_object('slug', b.slug, 'title', b.title, 'subtitle', b.subtitle)) order by v.seq)
    into r
    from public.verses v join public.books b on b.id = v.book_id
    where v.status = 'published' and v.page_no = any (p_pages);
  if r is not null then return r; end if;

  select min(x), max(x) into v_lo, v_hi from unnest(p_pages) x;
  select jsonb_agg(jsonb_build_object(
      'id', v.id, 'seq', v.seq, 'chapter_no', v.chapter_no, 'verse_no', v.verse_no,
      'page_no', ((v.seq - 1) / v_vpp)::int + 1, 'body', v.body,
      'book', jsonb_build_object('slug', b.slug, 'title', b.title, 'subtitle', b.subtitle)) order by v.seq)
    into r
    from public.verses v join public.books b on b.id = v.book_id
    where v.status = 'published' and v.seq > (v_lo - 1) * v_vpp and v.seq <= v_hi * v_vpp;
  return coalesce(r, '[]'::jsonb);
end $$;
grant execute on function public.read_spread(int[]) to anon, authenticated, service_role;
