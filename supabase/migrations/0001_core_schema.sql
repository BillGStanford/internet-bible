-- The Internet Bible, phase 1: core schema.
-- Design notes
--   * The database is the source of truth. All writes go through SECURITY DEFINER
--     functions called by server route handlers with the service-role key.
--   * Identifiers are kept separate on purpose:
--       verses.id      permanent verse ID (uuid, never reused)
--       book/chapter/verse_no   the public reference (assigned once, never renumbered)
--       verses.seq     publication sequence (global, unique, gap-free among published inserts)
--       verses.page_no physical page position assigned at publication
--       verses.status  moderation state
--   * A removed verse keeps its row and reference. The reading edition OMITS it and
--     keeps the numbering gap (e.g. 1:1, 1:2, 1:4). References never shift.

create table public.site_settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

insert into public.site_settings (key, value) values
  ('verses_per_chapter',    '20'),
  ('verses_per_page',       '10'),
  ('cooldown_seconds',      '600'),
  ('max_length',            '500'),
  ('edition_target_verses', '1000'),
  ('edition_target_chapters','50');

create table public.books (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null,
  subtitle     text,
  sort_order   int  not null unique,
  max_chapters int  not null default 50 check (max_chapters > 0),
  created_at   timestamptz not null default now()
);

-- Single-row counter. Updating it takes a row lock, which serializes allocation
-- of publication positions across all concurrent transactions.
create table public.sequence_state (
  id       smallint primary key default 1 check (id = 1),
  last_seq bigint not null default 0
);
insert into public.sequence_state (id, last_seq) values (1, 0);

-- Anonymous participants. token_hash is an HMAC of a random id (see lib/anon.ts);
-- the raw token never reaches the database. No IP addresses are stored.
create table public.participants (
  id               uuid primary key default gen_random_uuid(),
  token_hash       text not null unique,
  alias            text not null,
  last_success_at  timestamptz,
  next_eligible_at timestamptz,
  verse_count      int not null default 0,
  created_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now()
);

create type public.verse_status as enum ('pending', 'published', 'hidden', 'removed');

create table public.verses (
  id              uuid primary key default gen_random_uuid(),
  seq             bigint unique,
  book_id         uuid references public.books(id),
  chapter_no      int,
  verse_no        int,
  page_no         int,
  body            text not null check (char_length(body) between 1 and 2000),
  body_normalized text not null,
  body_hash       text not null,
  status          public.verse_status not null,
  participant_id  uuid references public.participants(id),
  author_alias    text,
  idempotency_key text,
  is_demo         boolean not null default false,
  created_at      timestamptz not null default now(),
  published_at    timestamptz,
  constraint verses_pending_or_referenced check (
    status = 'pending'
    or (seq is not null and book_id is not null and chapter_no is not null
        and verse_no is not null and page_no is not null)
  ),
  constraint verses_unique_reference unique (book_id, chapter_no, verse_no),
  search_vector   tsvector generated always as (to_tsvector('english', body)) stored
);

create index verses_page_idx          on public.verses (page_no) where status = 'published';
create index verses_book_seq_idx      on public.verses (book_id, seq desc);
create index verses_status_idx        on public.verses (status);
create index verses_search_idx        on public.verses using gin (search_vector);
-- One live copy of any given text. Also closes the race between two identical
-- simultaneous submissions.
create unique index verses_unique_live_body on public.verses (body_hash)
  where status in ('pending', 'published');
-- Idempotent retries: same participant + same key = same verse.
create unique index verses_idempotency_idx on public.verses (participant_id, idempotency_key)
  where idempotency_key is not null;

create table public.filtered_terms (
  id             uuid primary key default gen_random_uuid(),
  term           text not null check (char_length(term) between 1 and 100),
  match_type     text not null default 'word' check (match_type in ('word', 'phrase', 'substring')),
  case_sensitive boolean not null default false,
  action         text not null default 'block' check (action in ('block', 'review')),
  note           text,
  created_at     timestamptz not null default now()
);

-- Texts the community removed. Used to reject exact re-submissions.
-- Never exposed publicly (no RLS policy).
create table public.rejected_texts (
  body_hash       text primary key,
  body_normalized text not null,
  verse_id        uuid references public.verses(id),
  rejected_at     timestamptz not null default now()
);
