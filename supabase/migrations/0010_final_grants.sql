-- RUN THIS LAST, and again after any other migration. Idempotent.
-- 0005 and 0006 end with a blanket "revoke execute on all functions ... from anon", which silently removes the
-- public site's access to the read_* functions if 0008 ran earlier. This restores exactly what the site needs.
grant usage on schema public to anon, authenticated, service_role;

do $$
declare f text;
begin
  for f in
    select p.oid::regprocedure::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'book_progress','book_toc','search_verses','recent_decisions','edition_manifest',
      'read_book','read_book_list','read_spread','read_book_text','read_verse_stats','read_first_page','read_outline','read_chapter',
      'read_verse','read_verse_by_id','read_sitemap','read_featured','read_editions')
  loop
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
end $$;

-- table access for the server (service role) and read-only public tables (RLS still limits rows)
grant select on public.verses, public.books, public.site_settings to anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- verification: every column must say true
select
  has_function_privilege('anon', 'public.read_spread(int[])', 'execute')  as anon_can_read_spread,
  has_function_privilege('anon', 'public.book_progress()', 'execute')     as anon_can_read_progress,
  has_function_privilege('anon', 'public.search_verses(text,int,int)', 'execute') as anon_can_search;
