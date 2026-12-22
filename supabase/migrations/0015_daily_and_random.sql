-- Verse of the Day (one stored pick per UTC day, no repeats until every verse has had a turn) and Random Verse.
create table if not exists public.daily_verses (
  day      date primary key,
  verse_id uuid not null references public.verses(id) on delete cascade
);
alter table public.daily_verses enable row level security;
grant all on public.daily_verses to service_role;

-- New page names that a book slug must never take.
alter table public.books drop constraint if exists books_slug_not_reserved_2;
alter table public.books add constraint books_slug_not_reserved_2
  check (slug not in ('read', 'today', 'random', 'saved', 'scroll', 'embed'));

create or replace function public.read_daily(p_lim int default 1) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_day date := (now() at time zone 'utc')::date; v_pick uuid;
begin
  -- Replace today's pick if it has since been hidden or removed.
  delete from public.daily_verses d using public.verses v
   where d.day = v_day and v.id = d.verse_id and v.status <> 'published';
  if not exists (select 1 from public.daily_verses where day = v_day) then
    select v.id into v_pick from public.verses v
     where v.status = 'published'
     order by (select max(d.day) from public.daily_verses d where d.verse_id = v.id) asc nulls first,
              (select coalesce(sum(x.value), 0) from public.verse_votes x where x.verse_id = v.id) desc,
              md5(v_day::text || v.id::text)
     limit 1;
    if v_pick is not null then
      insert into public.daily_verses (day, verse_id) values (v_day, v_pick) on conflict (day) do nothing;
    end if;
  end if;
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.day desc) from (
    select d.day, v.id, v.body, v.chapter_no, v.verse_no, b.slug, b.title
      from public.daily_verses d join public.verses v on v.id = d.verse_id join public.books b on b.id = v.book_id
     where v.status = 'published' order by d.day desc limit least(greatest(p_lim, 1), 60)) q), '[]'::jsonb);
end $$;

create or replace function public.read_random() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  return (select to_jsonb(q) from (
    select v.chapter_no, v.verse_no, b.slug from public.verses v join public.books b on b.id = v.book_id
     where v.status = 'published' order by random() limit 1) q);
end $$;

revoke execute on function public.read_daily(int), public.read_random() from public;
grant execute on function public.read_daily(int), public.read_random() to anon, authenticated, service_role;
