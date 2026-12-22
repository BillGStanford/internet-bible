-- Explicit Data API privileges. Newer Supabase projects do not automatically grant table access to the
-- API roles, so without these the public reader sees NO verses (the query is denied) and server-side
-- table reads by the service role fail. Safe to run more than once. Run after 0006.
grant usage on schema public to anon, authenticated, service_role;

-- What the public site may read (row level security still limits which rows):
grant select on public.verses, public.books, public.site_settings to anon, authenticated;
do $$
begin
  if to_regclass('public.editions') is not null then
    execute 'grant select on public.editions to anon, authenticated';
  end if;
end $$;

-- The server (service role) does all writes and moderator reads:
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Nothing here widens access: RLS policies still apply to anon/authenticated, and
-- participants, votes, reports, audit_events, rejected_texts etc. stay ungranted to them.
revoke all on public.participants, public.sequence_state, public.filtered_terms, public.rejected_texts from anon, authenticated;
do $$
begin
  if to_regclass('public.moderators') is not null then
    execute 'revoke all on public.moderators, public.reports, public.challenges, public.votes, public.appeals, public.suspicious_events, public.audit_events from anon, authenticated';
  end if;
  if to_regclass('public.edition_verses') is not null then
    execute 'revoke all on public.edition_verses from anon, authenticated';
  end if;
end $$;
