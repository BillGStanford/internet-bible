-- The Internet Bible, phase 2: reports, community voting, rejected registry, moderation, audit.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

alter table public.verses add column if not exists flag_reason text;
alter table public.verses drop constraint verses_pending_or_referenced;
alter table public.verses add constraint verses_pending_or_referenced check (
  status in ('pending', 'rejected')
  or (seq is not null and book_id is not null and chapter_no is not null
      and verse_no is not null and page_no is not null)
);

create index if not exists rejected_trgm_idx on public.rejected_texts
  using gin (body_normalized extensions.gin_trgm_ops);

insert into public.site_settings (key, value) values
  ('vote_min_votes', '20'), ('vote_min_hours', '72'), ('vote_threshold_pct', '60'),
  ('vote_max_days', '30'), ('show_results_during_voting', 'false'),
  ('reports_per_hour', '5'), ('votes_per_minute', '30'),
  ('auto_contest_reports', '3'), ('near_duplicate_pct', '85')
on conflict (key) do nothing;

create or replace function public.setting_bool(k text, d boolean)
returns boolean language sql stable as $$
  select coalesce((select (value #>> '{}')::boolean from public.site_settings where key = k), d)
$$;

-- ---------- tables ----------
create table public.moderators (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('moderator', 'admin')),
  created_at timestamptz not null default now()
);

create table public.reports (
  id             uuid primary key default gen_random_uuid(),
  verse_id       uuid not null references public.verses(id),
  participant_id uuid not null references public.participants(id),
  reason         text not null check (reason in ('spam', 'offensive', 'off_topic', 'other')),
  explanation    text check (char_length(explanation) <= 300),
  status         text not null default 'open' check (status in ('open', 'dismissed', 'promoted')),
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz
);
create unique index reports_one_open on public.reports (verse_id, participant_id) where status = 'open';
create index reports_status_idx on public.reports (status, created_at);

create table public.challenges (
  id          uuid primary key default gen_random_uuid(),
  verse_id    uuid not null references public.verses(id),
  source      text not null check (source in ('reports', 'moderator')),
  reason      text not null,
  status      text not null default 'voting' check (status in ('voting', 'decided')),
  decision    text check (decision in ('keep', 'remove', 'inconclusive')),
  keep_votes  int,
  remove_votes int,
  opened_by   uuid,
  opened_at   timestamptz not null default now(),
  decided_at  timestamptz
);
-- one live contest per verse at a time
create unique index challenges_one_active on public.challenges (verse_id) where status = 'voting';

create table public.votes (
  id             uuid primary key default gen_random_uuid(),
  challenge_id   uuid not null references public.challenges(id),
  verse_id       uuid not null references public.verses(id),
  participant_id uuid not null references public.participants(id),
  choice         text not null check (choice in ('keep', 'remove')),
  created_at     timestamptz not null default now(),
  constraint votes_one_per_participant unique (challenge_id, participant_id)
);
create index votes_participant_time on public.votes (participant_id, created_at desc);

create table public.appeals (
  id              uuid primary key default gen_random_uuid(),
  verse_id        uuid not null references public.verses(id),
  participant_id  uuid not null references public.participants(id),
  message         text not null check (char_length(message) between 1 and 600),
  status          text not null default 'open' check (status in ('open', 'upheld', 'denied')),
  resolved_by     uuid,
  resolution_note text,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz
);
create unique index appeals_one_open on public.appeals (verse_id) where status = 'open';

create table public.suspicious_events (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null,
  participant_id uuid references public.participants(id),
  details        jsonb not null default '{}',
  created_at     timestamptz not null default now()
);

create table public.audit_events (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  actor_label text not null,
  action      text not null,
  target_type text,
  target_id   uuid,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index audit_created_idx on public.audit_events (created_at desc);

-- Append-only: nobody (not even the service role) can edit or delete audit history.
create or replace function public.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_events is append-only'; end $$;
create trigger audit_no_change before update or delete on public.audit_events
  for each row execute function public.audit_immutable();
create trigger audit_no_truncate before truncate on public.audit_events
  for each statement execute function public.audit_immutable();

alter table public.moderators        enable row level security;
alter table public.reports           enable row level security;
alter table public.challenges        enable row level security;
alter table public.votes             enable row level security;
alter table public.appeals           enable row level security;
alter table public.suspicious_events enable row level security;
alter table public.audit_events      enable row level security;
-- No policies on any of these: only the service role (server) can read or write.
revoke all on public.moderators, public.reports, public.challenges, public.votes, public.appeals,
  public.suspicious_events, public.audit_events from anon, authenticated;

-- ---------- helpers ----------
create or replace function public.log_audit(p_actor uuid, p_action text, p_ttype text, p_tid uuid, p_details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_events (actor_id, actor_label, action, target_type, target_id, details)
  values (p_actor,
          case when p_actor is null then 'system'
               else coalesce((select email from auth.users where id = p_actor), p_actor::text) end,
          p_action, p_ttype, p_tid, coalesce(p_details, '{}'));
$$;

create or replace function public.ensure_participant(p_hash text)
returns public.participants language plpgsql security definer set search_path = public as $$
declare v public.participants;
begin
  insert into public.participants (token_hash, alias)
  values (p_hash, 'Anonymous #' || lpad((floor(random() * 10000))::int::text, 4, '0'))
  on conflict (token_hash) do update set last_seen_at = now()
  returning * into v;
  return v;
end $$;

create or replace function public.allocate_position(
  out o_seq bigint, out o_book uuid, out o_chapter int, out o_verse int, out o_page int)
language plpgsql as $$
declare
  v_vpc int := public.setting_int('verses_per_chapter', 20);
  v_vpp int := public.setting_int('verses_per_page', 10);
  v_book public.books; v_found boolean := false; v_last_ch int; v_last_v int;
begin
  update public.sequence_state set last_seq = last_seq + 1 where id = 1 returning last_seq into o_seq;
  for v_book in select * from public.books order by sort_order for update loop
    select chapter_no, verse_no into v_last_ch, v_last_v from public.verses
      where book_id = v_book.id and seq is not null order by seq desc limit 1;
    if v_last_ch is null then o_chapter := 1; o_verse := 1;
    elsif v_last_v >= v_vpc then o_chapter := v_last_ch + 1; o_verse := 1;
    else o_chapter := v_last_ch; o_verse := v_last_v + 1; end if;
    if o_chapter <= v_book.max_chapters then v_found := true; o_book := v_book.id; exit; end if;
  end loop;
  if not v_found then raise exception 'edition_full' using errcode = 'P0001'; end if;
  o_page := ((o_seq - 1) / v_vpp)::int + 1;
end $$;

create or replace function public.apply_removal(p_verse uuid)
returns void language plpgsql as $$
begin
  update public.verses set status = 'removed' where id = p_verse and status in ('published', 'hidden');
  if found then
    insert into public.rejected_texts (body_hash, body_normalized, verse_id)
      select body_hash, body_normalized, id from public.verses where id = p_verse
    on conflict (body_hash) do nothing;
  end if;
  update public.reports set status = 'promoted', resolved_at = now() where verse_id = p_verse and status = 'open';
end $$;

create or replace function public.reinstate(p_verse uuid)
returns boolean language plpgsql as $$
begin
  update public.verses set status = 'published' where id = p_verse and status in ('hidden', 'removed');
  if not found then return false; end if;
  delete from public.rejected_texts where verse_id = p_verse;
  return true;
end $$;

-- ---------- voting rules ----------
-- >= min votes AND >= min hours: >threshold% remove => removed; >threshold% keep => retained;
-- otherwise stays open until the maximum review period, then closes inconclusive (verse retained).
create or replace function public.evaluate_challenge(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  c public.challenges; v_keep int; v_remove int; v_total int; v_decision text;
  v_min int := public.setting_int('vote_min_votes', 20);
  v_hours int := public.setting_int('vote_min_hours', 72);
  v_pct int := public.setting_int('vote_threshold_pct', 60);
  v_days int := public.setting_int('vote_max_days', 30);
begin
  select * into c from public.challenges where id = p_id for update;
  if not found or c.status <> 'voting' then return null; end if;
  select count(*) filter (where choice = 'keep'), count(*) filter (where choice = 'remove')
    into v_keep, v_remove from public.votes where challenge_id = p_id;
  v_total := v_keep + v_remove;
  if v_total >= v_min and now() >= c.opened_at + make_interval(hours => v_hours) then
    if v_remove * 100 > v_pct * v_total then v_decision := 'remove';
    elsif v_keep * 100 > v_pct * v_total then v_decision := 'keep'; end if;
  end if;
  if v_decision is null and now() >= c.opened_at + make_interval(days => v_days) then
    v_decision := 'inconclusive';
  end if;
  if v_decision is null then return null; end if;
  update public.challenges set status = 'decided', decision = v_decision, decided_at = now(),
    keep_votes = v_keep, remove_votes = v_remove where id = p_id;
  if v_decision = 'remove' then perform public.apply_removal(c.verse_id); end if;
  perform public.log_audit(null, 'challenge_decided', 'challenge', p_id,
    jsonb_build_object('decision', v_decision, 'keep', v_keep, 'remove', v_remove, 'verse_id', c.verse_id));
  return v_decision;
end $$;

create or replace function public.evaluate_due_challenges()
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.challenges where status = 'voting' loop
    perform public.evaluate_challenge(r.id);
  end loop;
end $$;

-- ---------- public actions (called by server routes with the service role) ----------
create or replace function public.report_verse(p_token_hash text, p_verse uuid, p_reason text, p_explanation text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_part public.participants; v_verse public.verses; v_n int; v_rid uuid; v_top text;
  v_limit int := public.setting_int('reports_per_hour', 5);
  v_auto int := public.setting_int('auto_contest_reports', 3);
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token'); end if;
  if p_reason not in ('spam', 'offensive', 'off_topic', 'other') then
    return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  v_part := public.ensure_participant(p_token_hash);
  select * into v_verse from public.verses where id = p_verse and status = 'published';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select count(*) into v_n from public.reports where participant_id = v_part.id and created_at > now() - interval '1 hour';
  if v_n >= v_limit then
    insert into public.suspicious_events (kind, participant_id, details)
      values ('report_burst', v_part.id, jsonb_build_object('reports_last_hour', v_n));
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  insert into public.reports (verse_id, participant_id, reason, explanation)
    values (p_verse, v_part.id, p_reason, nullif(btrim(left(coalesce(p_explanation, ''), 300)), ''))
  on conflict (verse_id, participant_id) where status = 'open' do nothing
  returning id into v_rid;
  if v_rid is null then return jsonb_build_object('ok', true, 'already_reported', true); end if;

  select count(distinct participant_id) into v_n from public.reports where verse_id = p_verse and status = 'open';
  if v_n >= v_auto and not exists (select 1 from public.challenges where verse_id = p_verse and status = 'voting') then
    select reason into v_top from public.reports where verse_id = p_verse and status = 'open'
      group by reason order by count(*) desc, reason limit 1;
    begin
      insert into public.challenges (verse_id, source, reason) values (p_verse, 'reports', v_top);
      update public.reports set status = 'promoted', resolved_at = now() where verse_id = p_verse and status = 'open';
      perform public.log_audit(null, 'challenge_opened', 'verse', p_verse, jsonb_build_object('source', 'reports', 'reason', v_top));
    exception when unique_violation then null;
    end;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.next_contended(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_pid uuid; v_show boolean := public.setting_bool('show_results_during_voting', false); r record; v_remaining int;
begin
  perform public.evaluate_due_challenges();
  select id into v_pid from public.participants where token_hash = p_token_hash;
  select count(*) into v_remaining
    from public.challenges c join public.verses v on v.id = c.verse_id
    where c.status = 'voting' and v.status = 'published'
      and not exists (select 1 from public.votes x where x.challenge_id = c.id and x.participant_id = v_pid);
  select c.id, c.reason, c.opened_at, v.body, b.title || ' ' || v.chapter_no || ':' || v.verse_no as reference,
         (select count(*) from public.votes x where x.challenge_id = c.id and x.choice = 'keep') as keep_votes,
         (select count(*) from public.votes x where x.challenge_id = c.id and x.choice = 'remove') as remove_votes
    into r
    from public.challenges c join public.verses v on v.id = c.verse_id join public.books b on b.id = v.book_id
    where c.status = 'voting' and v.status = 'published'
      and not exists (select 1 from public.votes x where x.challenge_id = c.id and x.participant_id = v_pid)
    order by c.opened_at limit 1;
  if r.id is null then return jsonb_build_object('challenge', null, 'remaining', 0); end if;
  return jsonb_build_object('remaining', v_remaining, 'challenge', jsonb_build_object(
    'id', r.id, 'reference', r.reference, 'body', r.body, 'reason', r.reason, 'opened_at', r.opened_at,
    'keep_votes', case when v_show then r.keep_votes end,
    'remove_votes', case when v_show then r.remove_votes end));
end $$;

create or replace function public.cast_vote(p_token_hash text, p_challenge uuid, p_choice text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_part public.participants; c public.challenges; v_n int; v_vid uuid;
  v_limit int := public.setting_int('votes_per_minute', 30);
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token'); end if;
  if p_choice not in ('keep', 'remove') then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  v_part := public.ensure_participant(p_token_hash);

  select count(*) into v_n from public.votes where participant_id = v_part.id and created_at > now() - interval '1 minute';
  if v_n >= v_limit then
    insert into public.suspicious_events (kind, participant_id, details)
      values ('vote_burst', v_part.id, jsonb_build_object('votes_last_minute', v_n));
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  -- Lock the challenge: concurrent votes and the decision check are serialized.
  select * into c from public.challenges where id = p_challenge for update;
  if not found or c.status <> 'voting' then return jsonb_build_object('ok', false, 'error', 'closed'); end if;

  insert into public.votes (challenge_id, verse_id, participant_id, choice)
    values (c.id, c.verse_id, v_part.id, p_choice)
  on conflict (challenge_id, participant_id) do nothing returning id into v_vid;
  if v_vid is null then return jsonb_build_object('ok', false, 'error', 'already_voted'); end if;

  return jsonb_build_object('ok', true, 'decision', public.evaluate_challenge(c.id));
end $$;

create or replace function public.recent_decisions(lim int default 10)
returns table (reference text, decision text, keep_votes int, remove_votes int, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.title || ' ' || v.chapter_no || ':' || v.verse_no, c.decision, c.keep_votes, c.remove_votes, c.decided_at
  from public.challenges c join public.verses v on v.id = c.verse_id join public.books b on b.id = v.book_id
  where c.status = 'decided' order by c.decided_at desc limit least(greatest(lim, 1), 50)
$$;

create or replace function public.my_removed_verses(p_token_hash text)
returns table (id uuid, reference text, body text, status text, appeal_status text)
language sql stable security definer set search_path = public as $$
  select v.id, b.title || ' ' || v.chapter_no || ':' || v.verse_no, v.body, v.status::text,
         (select a.status from public.appeals a where a.verse_id = v.id order by a.created_at desc limit 1)
  from public.verses v
  join public.participants p on p.id = v.participant_id and p.token_hash = p_token_hash
  join public.books b on b.id = v.book_id
  where v.status in ('removed', 'hidden') order by v.seq desc limit 50
$$;

create or replace function public.open_appeal(p_token_hash text, p_verse uuid, p_message text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_part public.participants; v_verse public.verses; v_aid uuid;
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token'); end if;
  select * into v_part from public.participants where token_hash = p_token_hash;
  select * into v_verse from public.verses where id = p_verse and status in ('removed', 'hidden');
  if v_part.id is null or not found or v_verse.participant_id is distinct from v_part.id then
    return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if char_length(btrim(coalesce(p_message, ''))) = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  insert into public.appeals (verse_id, participant_id, message)
    values (p_verse, v_part.id, left(btrim(p_message), 600))
  on conflict (verse_id) where status = 'open' do nothing returning id into v_aid;
  if v_aid is null then return jsonb_build_object('ok', true, 'already_open', true); end if;
  perform public.log_audit(null, 'appeal_opened', 'verse', p_verse, '{}');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- moderation (every function re-checks the actor's role in the database) ----------
create or replace function public.mod_role(p_actor uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.moderators where user_id = p_actor
$$;

create or replace function public.mod_apply(p_actor uuid, p_action text, p_target uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.mod_role(p_actor);
  v_verse public.verses; v_pos record; v_ch public.challenges; v_ap public.appeals; v_ttype text := 'verse';
begin
  if v_role is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_action = 'reverse_decision' and v_role <> 'admin' then
    return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;

  if p_action = 'approve_pending' then
    select * into v_verse from public.verses where id = p_target and status = 'pending' for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    select * into v_pos from public.allocate_position();
    update public.verses set seq = v_pos.o_seq, book_id = v_pos.o_book, chapter_no = v_pos.o_chapter,
      verse_no = v_pos.o_verse, page_no = v_pos.o_page, status = 'published', published_at = now(), flag_reason = null
      where id = v_verse.id;

  elsif p_action = 'reject_pending' then
    select * into v_verse from public.verses where id = p_target and status = 'pending' for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    update public.verses set status = 'rejected' where id = v_verse.id;
    insert into public.rejected_texts (body_hash, body_normalized, verse_id)
      values (v_verse.body_hash, v_verse.body_normalized, v_verse.id) on conflict (body_hash) do nothing;

  elsif p_action = 'hide' then
    update public.verses set status = 'hidden' where id = p_target and status = 'published';
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  elsif p_action = 'restore' then
    begin
      if not public.reinstate(p_target) then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'duplicate_live');
    end;

  elsif p_action = 'remove' then
    perform 1 from public.verses where id = p_target and status in ('published', 'hidden');
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    perform public.apply_removal(p_target);
    update public.challenges c set status = 'decided', decision = 'remove', decided_at = now(),
      keep_votes = (select count(*) from public.votes where challenge_id = c.id and choice = 'keep'),
      remove_votes = (select count(*) from public.votes where challenge_id = c.id and choice = 'remove')
      where verse_id = p_target and status = 'voting';

  elsif p_action = 'refer_to_vote' then
    perform 1 from public.verses where id = p_target and status = 'published';
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    begin
      insert into public.challenges (verse_id, source, reason, opened_by)
        values (p_target, 'moderator', coalesce(nullif(btrim(p_note), ''), 'other'), p_actor);
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'already_voting');
    end;
    update public.reports set status = 'promoted', resolved_at = now() where verse_id = p_target and status = 'open';

  elsif p_action = 'dismiss_reports' then
    update public.reports set status = 'dismissed', resolved_at = now() where verse_id = p_target and status = 'open';

  elsif p_action in ('uphold_appeal', 'deny_appeal') then
    v_ttype := 'appeal';
    select * into v_ap from public.appeals where id = p_target and status = 'open' for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    if p_action = 'uphold_appeal' then
      begin perform public.reinstate(v_ap.verse_id);
      exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'duplicate_live'); end;
    end if;
    update public.appeals set status = case when p_action = 'uphold_appeal' then 'upheld' else 'denied' end,
      resolved_by = p_actor, resolution_note = nullif(btrim(p_note), ''), resolved_at = now() where id = p_target;

  elsif p_action = 'reverse_decision' then
    v_ttype := 'challenge';
    select * into v_ch from public.challenges where id = p_target and status = 'decided' for update;
    if not found or v_ch.decision not in ('keep', 'remove') then
      return jsonb_build_object('ok', false, 'error', 'nothing_to_reverse'); end if;
    if v_ch.decision = 'remove' then
      begin perform public.reinstate(v_ch.verse_id);
      exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'duplicate_live'); end;
    else
      perform public.apply_removal(v_ch.verse_id);
    end if;
  else
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end if;

  perform public.log_audit(p_actor, p_action, v_ttype, p_target, jsonb_build_object('note', p_note));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mod_filter_save(
  p_actor uuid, p_id uuid, p_term text, p_match text, p_case boolean, p_action text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id;
begin
  if public.mod_role(p_actor) is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  begin
    if p_id is null then
      insert into public.filtered_terms (term, match_type, case_sensitive, action, note)
        values (btrim(p_term), p_match, coalesce(p_case, false), p_action, nullif(btrim(p_note), ''))
        returning id into v_id;
    else
      update public.filtered_terms set term = btrim(p_term), match_type = p_match,
        case_sensitive = coalesce(p_case, false), action = p_action, note = nullif(btrim(p_note), '') where id = p_id;
      if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    end if;
  exception when check_violation then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  perform public.log_audit(p_actor, 'filter_saved', 'filter', v_id,
    jsonb_build_object('term', p_term, 'match', p_match, 'case_sensitive', p_case, 'action', p_action));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mod_filter_delete(p_actor uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_term text;
begin
  if public.mod_role(p_actor) is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  delete from public.filtered_terms where id = p_id returning term into v_term;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform public.log_audit(p_actor, 'filter_deleted', 'filter', p_id, jsonb_build_object('term', v_term));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mod_setting_set(p_actor uuid, p_key text, p_value jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_num numeric; v_min numeric;
begin
  if public.mod_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_key not in ('verses_per_chapter','verses_per_page','cooldown_seconds','max_length','edition_target_verses',
      'edition_target_chapters','vote_min_votes','vote_min_hours','vote_threshold_pct','vote_max_days',
      'show_results_during_voting','reports_per_hour','votes_per_minute','auto_contest_reports','near_duplicate_pct') then
    return jsonb_build_object('ok', false, 'error', 'unknown_setting'); end if;
  if p_key = 'show_results_during_voting' then
    if jsonb_typeof(p_value) <> 'boolean' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  else
    if jsonb_typeof(p_value) <> 'number' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
    v_num := (p_value #>> '{}')::numeric;
    v_min := case when p_key = 'vote_min_hours' then 0 else 1 end;
    if v_num <> floor(v_num) or v_num < v_min then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
    if p_key = 'vote_threshold_pct' and (v_num < 50 or v_num > 99) then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
    if p_key = 'near_duplicate_pct' and v_num > 100 then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  end if;
  select value into v_old from public.site_settings where key = p_key;
  insert into public.site_settings (key, value) values (p_key, p_value)
    on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.log_audit(p_actor, 'setting_changed', 'setting', null,
    jsonb_build_object('key', p_key, 'from', v_old, 'to', p_value));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- submit_verse: now also flags near-duplicates of rejected text for review ----------
create or replace function public.submit_verse(p_token_hash text, p_body text, p_idem text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_part public.participants; v_now timestamptz := clock_timestamp();
  v_cd int := public.setting_int('cooldown_seconds', 600); v_max int := public.setting_int('max_length', 500);
  v_near numeric := public.setting_int('near_duplicate_pct', 85) / 100.0;
  v_norm text; v_fold text; v_hash text; v_existing public.verses; v_term text; v_action text; v_flag text;
  v_row public.verses; v_next timestamptz;
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token'); end if;

  insert into public.participants (token_hash, alias)
  values (p_token_hash, 'Anonymous #' || lpad((floor(random() * 10000))::int::text, 4, '0'))
  on conflict (token_hash) do update set last_seen_at = now() returning * into v_part;

  if p_idem is not null then
    select * into v_existing from public.verses where participant_id = v_part.id and idempotency_key = p_idem;
    if found then
      return jsonb_build_object('ok', true, 'replayed', true, 'status', v_existing.status,
        'verse', case when v_existing.status = 'pending' then null else public.verse_json(v_existing) end,
        'next_eligible_at', v_part.next_eligible_at, 'server_now', v_now);
    end if;
  end if;

  if v_part.next_eligible_at is not null and v_part.next_eligible_at > v_now then
    return jsonb_build_object('ok', false, 'error', 'cooldown', 'next_eligible_at', v_part.next_eligible_at, 'server_now', v_now);
  end if;

  v_norm := public.normalize_verse_text(p_body);
  if char_length(v_norm) = 0 then return jsonb_build_object('ok', false, 'error', 'empty', 'server_now', v_now); end if;
  if char_length(v_norm) > v_max then
    return jsonb_build_object('ok', false, 'error', 'too_long', 'max', v_max, 'server_now', v_now); end if;

  v_fold := public.fold_verse_text(v_norm);
  v_hash := public.hash_text(v_fold);

  if exists (select 1 from public.rejected_texts where body_hash = v_hash) then
    return jsonb_build_object('ok', false, 'error', 'previously_rejected', 'server_now', v_now); end if;
  if exists (select 1 from public.verses where body_hash = v_hash and status in ('pending', 'published')) then
    return jsonb_build_object('ok', false, 'error', 'duplicate', 'server_now', v_now); end if;

  select term, action into v_term, v_action from public.check_filters(v_norm) limit 1;
  if v_action = 'block' then
    return jsonb_build_object('ok', false, 'error', 'filtered', 'term', v_term, 'server_now', v_now); end if;
  if v_action is null and exists (
       select 1 from public.rejected_texts r where extensions.similarity(r.body_normalized, v_fold) >= v_near) then
    v_action := 'review'; v_flag := 'near_duplicate_of_rejected';
  elsif v_action = 'review' then v_flag := 'filter_review';
  end if;

  v_next := v_now + make_interval(secs => v_cd);
  begin
    if v_action = 'review' then
      insert into public.verses (body, body_normalized, body_hash, status, participant_id, author_alias, idempotency_key, flag_reason)
      values (v_norm, v_fold, v_hash, 'pending', v_part.id, v_part.alias, p_idem, v_flag) returning * into v_row;
    else
      v_row := public.internal_publish_verse(v_norm, v_part.id, v_part.alias, p_idem);
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'duplicate', 'server_now', v_now);
  end;

  update public.participants set last_success_at = v_now, next_eligible_at = v_next, verse_count = verse_count + 1
   where id = v_part.id;
  return jsonb_build_object('ok', true, 'replayed', false, 'status', v_row.status,
    'verse', case when v_row.status = 'pending' then null else public.verse_json(v_row) end,
    'next_eligible_at', v_next, 'server_now', v_now);
end $$;

-- ---------- privileges: deny by default, then open only what the public needs ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.book_progress(), public.book_toc(), public.search_verses(text, int, int),
  public.recent_decisions(int) to anon, authenticated;
