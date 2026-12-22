-- The Internet Bible, phase 3: editions (freeze / next edition), featured verses, retention, reserved slugs.

-- Slugs that would collide with fixed routes can never be used for books.
alter table public.books add constraint books_slug_not_reserved check (slug not in (
  'api','books','search','contended','donate','appeal','moderation','about','privacy','progress',
  'collections','editions','verse','og','sitemap','robots','_next'));

alter table public.verses add column if not exists featured boolean not null default false;

create table public.editions (
  id              uuid primary key default gen_random_uuid(),
  number          int  not null unique,
  name            text not null,
  status          text not null default 'open' check (status in ('open', 'frozen')),
  target_verses   int  not null check (target_verses > 0),
  target_chapters int  not null check (target_chapters > 0),
  started_at      timestamptz not null default now(),
  frozen_at       timestamptz,
  frozen_by       uuid,
  verse_count     int,
  chapter_count   int,
  content_hash    text,
  manifest        jsonb
);
-- At most one open edition at any time.
create unique index editions_one_open on public.editions ((true)) where status = 'open';

-- Immutable snapshot of a frozen edition's accepted text.
create table public.edition_verses (
  edition_id   uuid not null references public.editions(id),
  seq          bigint not null,
  book_slug    text not null,
  book_title   text not null,
  chapter_no   int not null,
  verse_no     int not null,
  body         text not null,
  published_at timestamptz,
  primary key (edition_id, seq)
);

alter table public.verses add column if not exists edition_id uuid references public.editions(id);
create index if not exists verses_edition_idx on public.verses (edition_id, status);
create index if not exists verses_featured_idx on public.verses (featured) where featured and status = 'published';

insert into public.editions (number, name, status, target_verses, target_chapters)
values (1, 'First Edition', 'open',
        public.setting_int('edition_target_verses', 1000), public.setting_int('edition_target_chapters', 50));
update public.verses set edition_id = (select id from public.editions where number = 1) where seq is not null;

create or replace function public.frozen_guard() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'editions' then
    if tg_op = 'DELETE' then raise exception 'editions cannot be deleted'; end if;
    if tg_op = 'UPDATE' and old.status = 'frozen' then raise exception 'a frozen edition cannot be changed'; end if;
    return new;
  end if;
  raise exception 'edition_verses is immutable';
end $$;
create trigger editions_guard before update or delete on public.editions for each row execute function public.frozen_guard();
create trigger edition_verses_guard before update or delete on public.edition_verses for each row execute function public.frozen_guard();
create trigger edition_verses_no_truncate before truncate on public.edition_verses for each statement execute function public.frozen_guard();

-- Every newly published verse joins the OPEN edition; when none is open, or the target is
-- reached, publishing stops. Allocation already holds the sequence row lock, so this is serialized.
create or replace function public.verses_edition_guard() returns trigger language plpgsql as $$
declare e public.editions; n int;
begin
  if new.status = 'published' and new.edition_id is null then
    select * into e from public.editions where status = 'open';
    if not found then raise exception 'edition_closed' using errcode = 'P0001'; end if;
    select count(*) into n from public.verses where edition_id = e.id and status = 'published' and id <> new.id;
    if n >= e.target_verses then raise exception 'edition_full' using errcode = 'P0001'; end if;
    new.edition_id := e.id;
  end if;
  return new;
end $$;
create trigger verses_edition_guard before insert or update of status on public.verses
  for each row execute function public.verses_edition_guard();

alter table public.editions enable row level security;
alter table public.edition_verses enable row level security;
create policy "public reads editions" on public.editions for select to anon, authenticated using (true);
-- edition_verses: no policy; read through edition_manifest() below.
revoke insert, update, delete, truncate on public.editions, public.edition_verses from anon, authenticated;
revoke all on public.edition_verses from anon, authenticated;

-- Progress now measures the current edition.
create or replace function public.book_progress()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e public.editions;
begin
  select * into e from public.editions order by (status = 'open') desc, number desc limit 1;
  return jsonb_build_object(
    'published', (select count(*) from public.verses where status = 'published' and edition_id = e.id),
    'chapters',  (select count(distinct (book_id, chapter_no)) from public.verses where status = 'published' and edition_id = e.id),
    'last_seq',  (select last_seq from public.sequence_state where id = 1),
    'target_verses', e.target_verses, 'target_chapters', e.target_chapters,
    'edition_number', e.number, 'edition_name', e.name, 'edition_status', e.status,
    'verses_per_page', public.setting_int('verses_per_page', 10),
    'cooldown_seconds', public.setting_int('cooldown_seconds', 600),
    'max_length', public.setting_int('max_length', 500));
end $$;

create or replace function public.freeze_edition(p_actor uuid, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e public.editions; v_n int; v_chapters int; v_hash text; v_pending int; v_votes int; v_reports int; v_appeals int;
begin
  if public.mod_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select * into e from public.editions where status = 'open' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_open_edition'); end if;
  update public.sequence_state set last_seq = last_seq where id = 1;   -- blocks concurrent publishing until we commit

  select count(*) into v_n from public.verses where edition_id = e.id and status = 'published';
  if v_n < e.target_verses and not p_force then
    return jsonb_build_object('ok', false, 'error', 'target_not_reached', 'published', v_n, 'target', e.target_verses); end if;

  select count(*) into v_pending from public.verses where status = 'pending';
  select count(*) into v_votes   from public.challenges where status = 'voting';
  select count(*) into v_reports from public.reports where status = 'open';
  select count(*) into v_appeals from public.appeals where status = 'open';
  if v_pending + v_votes + v_reports + v_appeals > 0 then
    return jsonb_build_object('ok', false, 'error', 'outstanding',
      'held_verses', v_pending, 'open_votes', v_votes, 'open_reports', v_reports, 'open_appeals', v_appeals); end if;

  insert into public.edition_verses (edition_id, seq, book_slug, book_title, chapter_no, verse_no, body, published_at)
    select e.id, v.seq, b.slug, b.title, v.chapter_no, v.verse_no, v.body, v.published_at
    from public.verses v join public.books b on b.id = v.book_id
    where v.edition_id = e.id and v.status = 'published';

  select public.hash_text(string_agg(book_slug || ' ' || chapter_no || ':' || verse_no || ' ' || body, E'\n' order by seq)),
         count(distinct (book_slug, chapter_no))
    into v_hash, v_chapters from public.edition_verses where edition_id = e.id;

  update public.editions set status = 'frozen', frozen_at = now(), frozen_by = p_actor,
    verse_count = v_n, chapter_count = v_chapters, content_hash = v_hash,
    manifest = jsonb_build_object('forced', p_force, 'frozen_verses', v_n)
    where id = e.id;
  perform public.log_audit(p_actor, 'edition_frozen', 'edition', e.id,
    jsonb_build_object('number', e.number, 'verses', v_n, 'chapters', v_chapters, 'hash', v_hash, 'forced', p_force));
  return jsonb_build_object('ok', true, 'number', e.number, 'verses', v_n, 'chapters', v_chapters, 'hash', v_hash);
end $$;

create or replace function public.start_next_edition(p_actor uuid, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_num int; v_id uuid;
begin
  if public.mod_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if exists (select 1 from public.editions where status = 'open') then
    return jsonb_build_object('ok', false, 'error', 'edition_already_open'); end if;
  select coalesce(max(number), 0) + 1 into v_num from public.editions;
  insert into public.editions (number, name, target_verses, target_chapters)
    values (v_num, coalesce(nullif(btrim(p_name), ''), 'Edition ' || v_num),
            public.setting_int('edition_target_verses', 1000), public.setting_int('edition_target_chapters', 50))
    returning id into v_id;
  perform public.log_audit(p_actor, 'edition_started', 'edition', v_id, jsonb_build_object('number', v_num));
  return jsonb_build_object('ok', true, 'number', v_num);
end $$;

-- Public, frozen editions only: the exact text, in order, for the digital edition and the print export.
create or replace function public.edition_manifest(p_number int)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'edition', jsonb_build_object('number', e.number, 'name', e.name, 'frozen_at', e.frozen_at,
      'content_hash', e.content_hash, 'verse_count', e.verse_count, 'chapter_count', e.chapter_count),
    'verses', coalesce((
      select jsonb_agg(jsonb_build_object('seq', ev.seq, 'book_slug', ev.book_slug, 'book_title', ev.book_title,
        'book_subtitle', b.subtitle, 'chapter', ev.chapter_no, 'verse', ev.verse_no, 'body', ev.body) order by ev.seq)
      from public.edition_verses ev left join public.books b on b.slug = ev.book_slug
      where ev.edition_id = e.id), '[]'::jsonb))
  from public.editions e where e.number = p_number and e.status = 'frozen'
$$;

create or replace function public.mod_feature(p_actor uuid, p_verse uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.mod_role(p_actor) is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  update public.verses set featured = p_on where id = p_verse and status = 'published';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform public.log_audit(p_actor, case when p_on then 'verse_featured' else 'verse_unfeatured' end, 'verse', p_verse, '{}');
  return jsonb_build_object('ok', true);
end $$;

-- Retention: suspicious-activity records older than N days are deleted. Schedule weekly
-- (pg_cron: select cron.schedule('purge-abuse', '0 4 * * 0', $$select public.purge_abuse_data(90)$$);) or run by hand.
create or replace function public.purge_abuse_data(p_days int default 90)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.suspicious_events where created_at < now() - make_interval(days => greatest(p_days, 7));
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.book_progress(), public.book_toc(), public.search_verses(text, int, int),
  public.recent_decisions(int), public.edition_manifest(int) to anon, authenticated;
