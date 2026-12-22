-- Run on a SCRATCH database after all migrations: psql -v ON_ERROR_STOP=1 -f supabase/tests/anti_flood.sql
-- Everything is rolled back.
begin;
do $$
declare r jsonb; i int; v_pub int; v_held int; v_busy int := 0; v_cid uuid; v_verse uuid; a jsonb; b jsonb;
begin
  update public.site_settings set value = '5' where key = 'surge_newcomer_limit';
  update public.site_settings set value = '3' where key = 'surge_queue_max';
  -- age out whatever the seed wrote
  update public.verses set published_at = now() - interval '1 day' where published_at is not null;
  for i in 1..12 loop
    r := public.submit_verse(md5('t'||i)||md5('x'), 'Flood test '||i||' '||md5(i::text)||' '||md5((i*7)::text), 'flood'||i);
    if r->>'error' = 'busy' then v_busy := v_busy + 1; end if;
  end loop;
  select count(*) into v_pub from public.verses where body like 'Flood test%' and status = 'published';
  select count(*) into v_held from public.verses where flag_reason = 'surge_hold' and status = 'pending';
  assert v_pub = 5, 'published '||v_pub;
  assert v_held = 3, 'held '||v_held;
  assert v_busy = 4, 'busy '||v_busy;

  select id into v_verse from public.verses where body like 'Flood test 1 %';
  insert into public.challenges (verse_id, reason, source) values (v_verse, 'spam', 'moderator') returning id into v_cid;
  r := public.cast_vote(repeat('n', 40), v_cid, 'remove');
  assert r->>'error' = 'too_new', 'new browser voted: '||r;
  update public.participants set created_at = now() - interval '2 hours' where token_hash = repeat('n', 40);
  r := public.cast_vote(repeat('n', 40), v_cid, 'remove');
  assert (r->>'ok')::boolean, 'aged browser refused: '||r;

  a := public.read_daily(5); b := public.read_daily(5);
  assert jsonb_array_length(a) = 1 and a = b, 'daily pick not stable';
  update public.verses set status = 'hidden' where id = (a->0->>'id')::uuid;
  assert public.read_daily(1)->0->>'id' <> a->0->>'id', 'hidden pick not replaced';
  assert public.read_random() ? 'slug', 'random';
  assert has_function_privilege('anon', 'public.read_daily(int)', 'execute'), 'anon daily';
  assert not has_function_privilege('anon', 'public.submit_verse(text,text,text)', 'execute'), 'anon can submit';
  assert not has_function_privilege('anon', 'public.cast_vote(text,uuid,text)', 'execute'), 'anon can vote';
  assert not has_table_privilege('anon', 'public.daily_verses', 'select'), 'anon reads table';
  raise notice 'anti-flood and daily tests passed';
end $$;
rollback;
