-- Anti-flood: hold surges of first-time verses for review, and require a minimum browser age to vote on removal.
-- Uses only the anonymous participant rows that already exist. Safe to run more than once.
insert into public.site_settings (key, value) values
  ('surge_window_minutes', '10'), ('surge_newcomer_limit', '30'), ('surge_queue_max', '200'), ('vote_min_age_minutes', '60')
on conflict (key) do nothing;

create or replace function public.submit_verse(p_token_hash text, p_body text, p_idem text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_part public.participants; v_now timestamptz := clock_timestamp();
  v_cd int := public.setting_int('cooldown_seconds', 600); v_max int := public.setting_int('max_length', 500);
  v_near numeric := public.setting_int('near_duplicate_pct', 85) / 100.0;
  v_norm text; v_fold text; v_hash text; v_existing public.verses; v_term text; v_action text; v_flag text;
  v_row public.verses; v_next timestamptz;
  v_win interval := make_interval(mins => public.setting_int('surge_window_minutes', 10));
  v_limit int := public.setting_int('surge_newcomer_limit', 30);
  v_queue int := public.setting_int('surge_queue_max', 200);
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

  -- Flood control. A script that discards its cookie looks like an endless stream of first-time writers.
  -- Past the limit, first verses are HELD for a moderator (never discarded); the queue itself is bounded.
  -- No IP address or fingerprint is used.
  if v_action is null and v_part.verse_count = 0 then
    perform pg_advisory_xact_lock(hashtext('ib_surge'));
    if (select count(*) from public.verses v join public.participants p on p.id = v.participant_id
         where v.published_at > clock_timestamp() - v_win and p.created_at > clock_timestamp() - v_win) >= v_limit then
      if (select count(*) from public.verses where status = 'pending' and flag_reason = 'surge_hold') >= v_queue then
        return jsonb_build_object('ok', false, 'error', 'busy', 'server_now', v_now);
      end if;
      v_action := 'review'; v_flag := 'surge_hold';
    end if;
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
  -- Removal is permanent in effect, so a browser must have been around for a while before it can vote.
  if v_part.created_at > now() - make_interval(mins => public.setting_int('vote_min_age_minutes', 60)) then
    return jsonb_build_object('ok', false, 'error', 'too_new'); end if;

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

create or replace function public.mod_setting_set(p_actor uuid, p_key text, p_value jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_num numeric; v_min numeric;
begin
  if public.mod_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_key not in ('verses_per_chapter','verses_per_page','cooldown_seconds','max_length','edition_target_verses',
      'edition_target_chapters','vote_min_votes','vote_min_hours','vote_threshold_pct','vote_max_days',
      'show_results_during_voting','reports_per_hour','votes_per_minute','auto_contest_reports','near_duplicate_pct',
      'surge_window_minutes','surge_newcomer_limit','surge_queue_max','vote_min_age_minutes') then
    return jsonb_build_object('ok', false, 'error', 'unknown_setting'); end if;
  if p_key = 'show_results_during_voting' then
    if jsonb_typeof(p_value) <> 'boolean' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  else
    if jsonb_typeof(p_value) <> 'number' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
    v_num := (p_value #>> '{}')::numeric;
    v_min := case when p_key in ('vote_min_hours','vote_min_age_minutes') then 0 else 1 end;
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

-- CREATE OR REPLACE keeps existing privileges; restated so this file is safe on its own.
revoke execute on function public.submit_verse(text, text, text), public.cast_vote(text, uuid, text),
  public.mod_setting_set(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_verse(text, text, text), public.cast_vote(text, uuid, text),
  public.mod_setting_set(uuid, text, jsonb) to service_role;
