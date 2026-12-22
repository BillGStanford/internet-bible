-- Phase 2 (part 1). Must be its own migration: a new enum value cannot be used in the
-- same transaction that adds it. If you paste migrations into the SQL editor, run each file separately.
alter type public.verse_status add value if not exists 'rejected';
