-- Run this ONE query in the Supabase SQL editor and send me the single row it returns.
select
  (select count(*) from public.verses where status = 'published')                       as published_verses,
  (select min(page_no) || ' to ' || max(page_no) from public.verses where status = 'published') as stored_page_range,
  (select min(seq) || ' to ' || max(seq) from public.verses where status = 'published')  as seq_range,
  (select last_seq from public.sequence_state)                                           as last_seq,
  (select (value #>> '{}') from public.site_settings where key = 'verses_per_page')      as verses_per_page,
  to_regprocedure('public.read_spread(integer[])') is not null                           as read_spread_exists,
  case when to_regprocedure('public.read_spread(integer[])') is null then null
       else jsonb_array_length(public.read_spread(array[1,2])) end                       as verses_returned_for_pages_1_2;
