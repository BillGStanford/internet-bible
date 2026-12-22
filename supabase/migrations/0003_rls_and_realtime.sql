-- The Internet Bible, phase 1: Row Level Security, grants, realtime.

alter table public.site_settings   enable row level security;
alter table public.books           enable row level security;
alter table public.sequence_state  enable row level security;
alter table public.participants    enable row level security;
alter table public.verses          enable row level security;
alter table public.filtered_terms  enable row level security;
alter table public.rejected_texts  enable row level security;

-- Public read access: published verses, books, and non-sensitive settings only.
create policy "public reads published verses" on public.verses
  for select to anon, authenticated using (status = 'published');
create policy "public reads books" on public.books
  for select to anon, authenticated using (true);
create policy "public reads public settings" on public.site_settings
  for select to anon, authenticated
  using (key in ('verses_per_chapter','verses_per_page','cooldown_seconds','max_length',
                 'edition_target_verses','edition_target_chapters'));
-- sequence_state, participants, filtered_terms, rejected_texts: no policies = no access
-- for anon/authenticated. Only the service role (which bypasses RLS) can touch them.

-- No direct writes from the browser, ever.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
-- Participants hold token hashes: not even readable.
revoke all on public.participants, public.sequence_state, public.filtered_terms, public.rejected_texts
  from anon, authenticated;

-- Functions: lock down by default, then open only what the public needs.
revoke execute on function
  public.internal_publish_verse(text, uuid, text, text, boolean),
  public.submit_verse(text, text, text),
  public.get_cooldown(text),
  public.check_filters(text),
  public.verse_json(public.verses)
from public, anon, authenticated;
grant execute on function
  public.internal_publish_verse(text, uuid, text, text, boolean),
  public.submit_verse(text, text, text),
  public.get_cooldown(text),
  public.check_filters(text),
  public.verse_json(public.verses)
to service_role;
grant execute on function public.book_progress() to anon, authenticated, service_role;
grant execute on function public.book_toc() to anon, authenticated, service_role;
grant execute on function public.search_verses(text, int, int) to anon, authenticated, service_role;

-- Realtime: broadcast verse changes. RLS applies, so clients only receive published rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.verses;
  end if;
end $$;
