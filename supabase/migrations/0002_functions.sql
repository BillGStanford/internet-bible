-- The Internet Bible, phase 1: text normalization, filters, atomic publication, cooldown.

create or replace function public.setting_int(k text, d int)
returns int language sql stable as $$
  select coalesce((select (value #>> '{}')::int from public.site_settings where key = k), d)
$$;

-- Display normalization: NFC, drop zero-width characters, collapse whitespace, drop control chars.
create or replace function public.normalize_verse_text(t text)
returns text language sql immutable as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(normalize(coalesce(t, ''), NFC), '[\u200b-\u200f\u2060\ufeff]', '', 'g'),
        '\s+', ' ', 'g'),
      '[[:cntrl:]]', '', 'g'))
$$;

-- Comparison folding for duplicate and rejected-text matching:
-- lowercase, punctuation removed, whitespace collapsed.
create or replace function public.fold_verse_text(t text)
returns text language sql immutable as $$
  select btrim(regexp_replace(
    regexp_replace(lower(public.normalize_verse_text(t)), '[^[:alnum:][:space:]]', '', 'g'),
    '\s+', ' ', 'g'))
$$;

create or replace function public.hash_text(t text)
returns text language sql immutable as $$
  select encode(sha256(convert_to(t, 'UTF8')), 'hex')
$$;

-- Returns every filtered term the text matches; blocking terms first.
create or replace function public.check_filters(p_text text)
returns table (term text, action text)
language sql stable as $$
  select ft.term, ft.action
  from public.filtered_terms ft
  cross join lateral (
    select case ft.match_type
      when 'substring' then regexp_replace(ft.term, '([.\[\]\\^$*+?(){}|-])', '\\\1', 'g')
      else '\m' || regexp_replace(ft.term, '([.\[\]\\^$*+?(){}|-])', '\\\1', 'g') || '\M'
    end as pattern
  ) p
  where (ft.case_sensitive and p_text ~ p.pattern)
     or (not ft.case_sensitive and p_text ~* p.pattern)
  order by (ft.action = 'block') desc, ft.term
$$;

-- Allocates the next publication position and inserts the verse. INTERNAL: callers
-- must already hold whatever locks they need. The UPDATE on sequence_state takes a
-- row lock that serializes every concurrent publisher until commit, so two
-- transactions can never receive the same seq or the same (book, chapter, verse).
-- If anything later in the transaction fails, the counter increment rolls back too,
-- so failed requests never leave phantom verses or gaps.
create or replace function public.internal_publish_verse(
  p_body        text,
  p_participant uuid,
  p_alias       text,
  p_idem        text,
  p_is_demo     boolean default false
) returns public.verses
language plpgsql as $$
declare
  v_seq     bigint;
  v_vpc     int := public.setting_int('verses_per_chapter', 20);
  v_vpp     int := public.setting_int('verses_per_page', 10);
  v_book    public.books;
  v_found   boolean := false;
  v_last_ch int;
  v_last_v  int;
  v_chapter int;
  v_verse   int;
  v_norm    text := public.normalize_verse_text(p_body);
  v_row     public.verses;
begin
  update public.sequence_state set last_seq = last_seq + 1 where id = 1 returning last_seq into v_seq;

  for v_book in select * from public.books order by sort_order for update loop
    select chapter_no, verse_no into v_last_ch, v_last_v
      from public.verses
      where book_id = v_book.id and seq is not null
      order by seq desc limit 1;

    if v_last_ch is null then
      v_chapter := 1; v_verse := 1;
    elsif v_last_v >= v_vpc then
      v_chapter := v_last_ch + 1; v_verse := 1;
    else
      v_chapter := v_last_ch; v_verse := v_last_v + 1;
    end if;

    if v_chapter <= v_book.max_chapters then
      v_found := true;
      exit;
    end if;
  end loop;

  if not v_found then
    raise exception 'edition_full' using errcode = 'P0001';
  end if;

  insert into public.verses (
    seq, book_id, chapter_no, verse_no, page_no,
    body, body_normalized, body_hash, status,
    participant_id, author_alias, idempotency_key, is_demo, published_at
  ) values (
    v_seq, v_book.id, v_chapter, v_verse, ((v_seq - 1) / v_vpp)::int + 1,
    v_norm, public.fold_verse_text(v_norm), public.hash_text(public.fold_verse_text(v_norm)),
    'published', p_participant, p_alias, p_idem, p_is_demo, now()
  ) returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.verse_json(v public.verses)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', v.id, 'seq', v.seq, 'status', v.status,
    'book_slug', b.slug, 'book_title', b.title,
    'chapter', v.chapter_no, 'verse', v.verse_no, 'page_no', v.page_no,
    'reference', b.title || ' ' || v.chapter_no || ':' || v.verse_no
  ) from public.books b where b.id = v.book_id
$$;

-- The one entry point for anonymous writing. Everything is decided here, on the
-- server, in one transaction. Returns jsonb: { ok, ... } and never trusts the client.
create or replace function public.submit_verse(p_token_hash text, p_body text, p_idem text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_part     public.participants;
  v_now      timestamptz := clock_timestamp();
  v_cd       int := public.setting_int('cooldown_seconds', 600);
  v_max      int := public.setting_int('max_length', 500);
  v_norm     text;
  v_hash     text;
  v_existing public.verses;
  v_term     text;
  v_action   text;
  v_row      public.verses;
  v_next     timestamptz;
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  -- Upsert and ROW-LOCK the participant. Concurrent requests from the same
  -- anonymous identity queue here, so the cooldown check below cannot be raced.
  insert into public.participants (token_hash, alias)
  values (p_token_hash, 'Anonymous #' || lpad((floor(random() * 10000))::int::text, 4, '0'))
  on conflict (token_hash) do update set last_seen_at = now()
  returning * into v_part;

  -- Idempotent replay: same key from the same participant returns the same verse.
  if p_idem is not null then
    select * into v_existing from public.verses
      where participant_id = v_part.id and idempotency_key = p_idem;
    if found then
      return jsonb_build_object(
        'ok', true, 'replayed', true, 'status', v_existing.status,
        'verse', case when v_existing.status = 'pending' then null else public.verse_json(v_existing) end,
        'next_eligible_at', v_part.next_eligible_at, 'server_now', v_now);
    end if;
  end if;

  if v_part.next_eligible_at is not null and v_part.next_eligible_at > v_now then
    return jsonb_build_object('ok', false, 'error', 'cooldown',
      'next_eligible_at', v_part.next_eligible_at, 'server_now', v_now);
  end if;

  v_norm := public.normalize_verse_text(p_body);
  if char_length(v_norm) = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty', 'server_now', v_now);
  end if;
  if char_length(v_norm) > v_max then
    return jsonb_build_object('ok', false, 'error', 'too_long', 'max', v_max, 'server_now', v_now);
  end if;

  v_hash := public.hash_text(public.fold_verse_text(v_norm));

  if exists (select 1 from public.rejected_texts where body_hash = v_hash) then
    return jsonb_build_object('ok', false, 'error', 'previously_rejected', 'server_now', v_now);
  end if;
  if exists (select 1 from public.verses where body_hash = v_hash and status in ('pending', 'published')) then
    return jsonb_build_object('ok', false, 'error', 'duplicate', 'server_now', v_now);
  end if;

  select term, action into v_term, v_action from public.check_filters(v_norm) limit 1;
  if v_action = 'block' then
    return jsonb_build_object('ok', false, 'error', 'filtered', 'term', v_term, 'server_now', v_now);
  end if;

  v_next := v_now + make_interval(secs => v_cd);

  begin
    if v_action = 'review' then
      -- Held for moderation. No permanent reference is assigned until publication.
      insert into public.verses (body, body_normalized, body_hash, status, participant_id, author_alias, idempotency_key)
      values (v_norm, public.fold_verse_text(v_norm), v_hash, 'pending', v_part.id, v_part.alias, p_idem)
      returning * into v_row;
    else
      v_row := public.internal_publish_verse(v_norm, v_part.id, v_part.alias, p_idem);
    end if;
  exception when unique_violation then
    -- Lost a race against an identical text. The subtransaction rolled back,
    -- including the sequence increment. Nothing is consumed.
    return jsonb_build_object('ok', false, 'error', 'duplicate', 'server_now', v_now);
  end;

  update public.participants
     set last_success_at = v_now, next_eligible_at = v_next, verse_count = verse_count + 1
   where id = v_part.id;

  return jsonb_build_object(
    'ok', true, 'replayed', false, 'status', v_row.status,
    'verse', case when v_row.status = 'pending' then null else public.verse_json(v_row) end,
    'next_eligible_at', v_next, 'server_now', v_now);
end;
$$;

create or replace function public.get_cooldown(p_token_hash text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'next_eligible_at',
      (select case when next_eligible_at > clock_timestamp() then next_eligible_at end
         from public.participants where token_hash = p_token_hash),
    'server_now', clock_timestamp(),
    'cooldown_seconds', public.setting_int('cooldown_seconds', 600))
$$;

create or replace function public.book_progress()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'published', (select count(*) from public.verses where status = 'published'),
    'chapters',  (select count(distinct (book_id, chapter_no)) from public.verses where status = 'published'),
    'last_seq',  (select last_seq from public.sequence_state where id = 1),
    'target_verses',   public.setting_int('edition_target_verses', 1000),
    'target_chapters', public.setting_int('edition_target_chapters', 50),
    'verses_per_page', public.setting_int('verses_per_page', 10),
    'cooldown_seconds', public.setting_int('cooldown_seconds', 600),
    'max_length', public.setting_int('max_length', 500))
$$;

create or replace function public.search_verses(q text, lim int default 20, off int default 0)
returns table (id uuid, reference text, book_slug text, chapter_no int, verse_no int, page_no int, body text, rank real)
language sql stable security definer set search_path = public as $$
  select v.id, b.title || ' ' || v.chapter_no || ':' || v.verse_no, b.slug,
         v.chapter_no, v.verse_no, v.page_no, v.body,
         ts_rank(v.search_vector, websearch_to_tsquery('english', q))
  from public.verses v join public.books b on b.id = v.book_id
  where v.status = 'published'
    and v.search_vector @@ websearch_to_tsquery('english', q)
  order by 8 desc, v.seq
  limit least(greatest(lim, 1), 50) offset greatest(off, 0)
$$;

create or replace function public.book_toc()
returns table (slug text, title text, has_content boolean)
language sql stable security definer set search_path = public as $$
  select b.slug, b.title,
         exists (select 1 from public.verses v where v.book_id = b.id and v.status = 'published')
  from public.books b order by b.sort_order
$$;
