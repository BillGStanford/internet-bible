-- Verse up/down votes and GIF reactions. Requires 0005 (ensure_participant, log_audit) and 0006.
-- Writes happen only through the SECURITY DEFINER functions below, called by server routes.

create table public.verse_votes (
  verse_id       uuid not null references public.verses(id) on delete cascade,
  participant_id uuid not null references public.participants(id),
  value          smallint not null check (value in (-1, 1)),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (verse_id, participant_id)
);
create index verse_votes_participant_time on public.verse_votes (participant_id, updated_at desc);

create table public.verse_reactions (
  id             uuid primary key default gen_random_uuid(),
  verse_id       uuid not null references public.verses(id) on delete cascade,
  participant_id uuid not null references public.participants(id),
  provider       text not null check (provider in ('giphy', 'tenor')),
  gif_id         text not null check (gif_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  -- only the two GIF providers' https hosts can ever be stored, whatever a client sends
  gif_url        text not null check (char_length(gif_url) <= 500     and gif_url     ~ '^https://([a-z0-9-]+\.)*(giphy|tenor)\.com/'),
  preview_url    text not null check (char_length(preview_url) <= 500 and preview_url ~ '^https://([a-z0-9-]+\.)*(giphy|tenor)\.com/'),
  width          int check (width between 1 and 4000),
  height         int check (height between 1 and 4000),
  title          text check (char_length(title) <= 200),
  status         text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at     timestamptz not null default now(),
  unique (verse_id, participant_id, provider, gif_id)
);
create index verse_reactions_verse_idx on public.verse_reactions (verse_id, status, created_at desc);
create index verse_reactions_participant_time on public.verse_reactions (participant_id, created_at desc);

alter table public.verse_votes     enable row level security;
alter table public.verse_reactions enable row level security;
revoke all on public.verse_votes, public.verse_reactions from anon, authenticated;

create or replace function public.vote_verse(p_token_hash text, p_verse uuid, p_value int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_part public.participants; v_verse public.verses; v_n int;
  v_limit int := public.setting_int('verse_votes_per_minute', 30);
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then return jsonb_build_object('ok', false, 'error', 'invalid_token'); end if;
  if p_value not in (-1, 0, 1) then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  v_part := public.ensure_participant(p_token_hash);
  select * into v_verse from public.verses where id = p_verse and status = 'published';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_verse.participant_id = v_part.id then return jsonb_build_object('ok', false, 'error', 'own_verse'); end if;

  select count(*) into v_n from public.verse_votes where participant_id = v_part.id and updated_at > now() - interval '1 minute';
  if v_n >= v_limit then
    insert into public.suspicious_events (kind, participant_id, details) values ('verse_vote_burst', v_part.id, jsonb_build_object('votes_last_minute', v_n));
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  if p_value = 0 then
    delete from public.verse_votes where verse_id = p_verse and participant_id = v_part.id;
  else
    insert into public.verse_votes (verse_id, participant_id, value) values (p_verse, v_part.id, p_value)
    on conflict (verse_id, participant_id) do update set value = excluded.value, updated_at = now();
  end if;
  return jsonb_build_object('ok', true, 'my_vote', p_value,
    'up',   (select count(*) from public.verse_votes where verse_id = p_verse and value = 1),
    'down', (select count(*) from public.verse_votes where verse_id = p_verse and value = -1));
end $$;

create or replace function public.add_reaction(
  p_token_hash text, p_verse uuid, p_provider text, p_gif_id text, p_gif_url text, p_preview_url text,
  p_width int, p_height int, p_title text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_part public.participants; v_n int; v_id uuid;
  v_per_verse int := public.setting_int('gifs_per_verse', 3);
  v_per_hour  int := public.setting_int('gifs_per_hour', 10);
begin
  if p_token_hash is null or char_length(p_token_hash) < 32 then return jsonb_build_object('ok', false, 'error', 'invalid_token'); end if;
  v_part := public.ensure_participant(p_token_hash);
  if not exists (select 1 from public.verses where id = p_verse and status = 'published') then
    return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select count(*) into v_n from public.verse_reactions where participant_id = v_part.id and created_at > now() - interval '1 hour';
  if v_n >= v_per_hour then
    insert into public.suspicious_events (kind, participant_id, details) values ('gif_burst', v_part.id, jsonb_build_object('gifs_last_hour', v_n));
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  select count(*) into v_n from public.verse_reactions where participant_id = v_part.id and verse_id = p_verse;
  if v_n >= v_per_verse then return jsonb_build_object('ok', false, 'error', 'too_many_on_verse'); end if;

  begin
    insert into public.verse_reactions (verse_id, participant_id, provider, gif_id, gif_url, preview_url, width, height, title)
    values (p_verse, v_part.id, p_provider, p_gif_id, p_gif_url, p_preview_url, p_width, p_height, left(p_title, 200))
    on conflict (verse_id, participant_id, provider, gif_id) do nothing returning id into v_id;
  exception when check_violation then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'already_sent'); end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.remove_reaction(p_token_hash text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  delete from public.verse_reactions r using public.participants p
   where r.id = p_id and p.id = r.participant_id and p.token_hash = p_token_hash;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Everything the verse panel shows: counts, the reader's own vote, and visible GIF reactions.
create or replace function public.verse_panel(p_token_hash text, p_verse uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_pid uuid;
begin
  select id into v_pid from public.participants where token_hash = p_token_hash;
  if not exists (select 1 from public.verses where id = p_verse and status = 'published') then return null; end if;
  return jsonb_build_object(
    'up',   (select count(*) from public.verse_votes where verse_id = p_verse and value = 1),
    'down', (select count(*) from public.verse_votes where verse_id = p_verse and value = -1),
    'my_vote', coalesce((select value from public.verse_votes where verse_id = p_verse and participant_id = v_pid), 0),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'gif_url', r.gif_url, 'preview_url', r.preview_url,
        'width', r.width, 'height', r.height, 'title', r.title, 'mine', r.participant_id = v_pid, 'created_at', r.created_at)
        order by r.created_at desc)
      from (select * from public.verse_reactions where verse_id = p_verse and status = 'visible'
            order by created_at desc limit 40) r), '[]'::jsonb));
end $$;

-- Tiny public summary for the citation markers: { verseId: {u, d, g} } for published verses with any activity.
create or replace function public.read_verse_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((
    select jsonb_object_agg(x.id::text, jsonb_build_object('u', coalesce(x.u, 0), 'd', coalesce(x.d, 0), 'g', coalesce(x.g, 0)))
    from (select coalesce(v.verse_id, g.verse_id) as id, v.u, v.d, g.g
          from (select verse_id, count(*) filter (where value = 1) as u, count(*) filter (where value = -1) as d
                from public.verse_votes group by verse_id) v
          full join (select verse_id, count(*) as g from public.verse_reactions where status = 'visible' group by verse_id) g
            on g.verse_id = v.verse_id) x
    where exists (select 1 from public.verses pv where pv.id = x.id and pv.status = 'published')), '{}'::jsonb);
end $$;

create or replace function public.mod_hide_reaction(p_actor uuid, p_id uuid, p_hide boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.mod_role(p_actor) is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  update public.verse_reactions set status = case when p_hide then 'hidden' else 'visible' end where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform public.log_audit(p_actor, case when p_hide then 'gif_hidden' else 'gif_unhidden' end, 'reaction', p_id, '{}');
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function
  public.vote_verse(text, uuid, int), public.add_reaction(text, uuid, text, text, text, text, int, int, text),
  public.remove_reaction(text, uuid), public.verse_panel(text, uuid), public.mod_hide_reaction(uuid, uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.vote_verse(text, uuid, int), public.add_reaction(text, uuid, text, text, text, text, int, int, text),
  public.remove_reaction(text, uuid), public.verse_panel(text, uuid), public.mod_hide_reaction(uuid, uuid, boolean)
to service_role;
grant execute on function public.read_verse_stats() to anon, authenticated, service_role;
grant all on public.verse_votes, public.verse_reactions to service_role;
