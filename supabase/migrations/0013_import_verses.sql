-- Admin import of verses from JSON (preview or commit). Requires 0005, 0006.
-- Imported text goes through the SAME rules as live writing: normalization, duplicate and rejected-text checks,
-- filtered terms, near-duplicate review, edition target, and the atomic sequencer that assigns permanent references.

alter table public.verses add column if not exists import_batch_id uuid;
alter table public.verses add column if not exists original_created_at timestamptz;

create table public.import_batches (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  actor_label text not null,
  created_at  timestamptz not null default now(),
  total       int not null,
  published   int not null,
  held        int not null,
  skipped     int not null,
  summary     jsonb not null default '{}'
);
alter table public.import_batches enable row level security;
revoke all on public.import_batches from anon, authenticated;
grant all on public.import_batches to service_role;

create or replace function public.mod_import_verses(p_actor uuid, p_items jsonb, p_commit boolean default false, p_apply_filters boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_n int; i int; it jsonb;
  v_body text; v_norm text; v_fold text; v_hash text; v_alias text; v_orig timestamptz;
  v_max int := public.setting_int('max_length', 500);
  v_near numeric := public.setting_int('near_duplicate_pct', 85) / 100.0;
  ed public.editions; v_room int; seen text[] := '{}';
  v_status text; v_reason text; v_term text; v_action text; v_flag text;
  v_row public.verses; v_results jsonb := '[]'; v_pub int := 0; v_held int := 0; v_skip int := 0;
  v_reasons jsonb := '{}'; v_full boolean := false; v_batch uuid := gen_random_uuid(); v_label text;
begin
  if public.mod_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  v_n := jsonb_array_length(p_items);
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  if v_n > 2000 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;

  select * into ed from public.editions where status = 'open';
  if not found then return jsonb_build_object('ok', false, 'error', 'edition_closed'); end if;
  v_room := ed.target_verses - (select count(*) from public.verses where edition_id = ed.id and status = 'published');

  -- serialize with live writers for the whole batch so the imported run stays contiguous and in file order
  if p_commit then perform 1 from public.sequence_state where id = 1 for update; end if;

  for i in 0 .. v_n - 1 loop
    it := p_items -> i;
    v_status := null; v_reason := null; v_flag := null; v_term := null; v_action := null; v_row := null;
    v_body := case when jsonb_typeof(it) = 'string' then it #>> '{}' else it ->> 'body' end;
    v_norm := public.normalize_verse_text(v_body);
    v_alias := coalesce(nullif(left(btrim(regexp_replace(coalesce(case when jsonb_typeof(it) = 'object' then it ->> 'author' end, ''), '[[:cntrl:]]', '', 'g')), 40), ''), 'Imported');
    v_orig := null;
    begin v_orig := (case when jsonb_typeof(it) = 'object' then it ->> 'created_at' end)::timestamptz;
    exception when others then v_orig := null; end;

    if char_length(v_norm) = 0 then v_status := 'skipped'; v_reason := 'empty';
    elsif char_length(v_norm) > v_max then v_status := 'skipped'; v_reason := 'too_long';
    else
      v_fold := public.fold_verse_text(v_norm);
      v_hash := public.hash_text(v_fold);
      if v_hash = any (seen) then v_status := 'skipped'; v_reason := 'duplicate_in_file';
      elsif exists (select 1 from public.rejected_texts where body_hash = v_hash) then v_status := 'skipped'; v_reason := 'previously_rejected';
      elsif exists (select 1 from public.verses where body_hash = v_hash and status in ('pending', 'published')) then v_status := 'skipped'; v_reason := 'duplicate';
      else
        if p_apply_filters then
          select term, action into v_term, v_action from public.check_filters(v_norm) limit 1;
          if v_action is null and exists (select 1 from public.rejected_texts r where extensions.similarity(r.body_normalized, v_fold) >= v_near) then
            v_action := 'review'; v_flag := 'near_duplicate_of_rejected';
          end if;
        end if;
        if v_action = 'block' then v_status := 'skipped'; v_reason := 'filtered: ' || v_term;
        elsif v_action = 'review' then v_status := 'held'; v_flag := coalesce(v_flag, 'filter_review'); seen := seen || v_hash;
        elsif v_full or v_room <= 0 then v_status := 'skipped'; v_reason := 'edition_full'; v_full := true;
        else v_status := 'publish'; v_room := v_room - 1; seen := seen || v_hash;
        end if;
      end if;
    end if;

    if p_commit and v_status in ('publish', 'held') then
      begin
        if v_status = 'held' then
          insert into public.verses (body, body_normalized, body_hash, status, author_alias, flag_reason, import_batch_id, original_created_at)
          values (v_norm, v_fold, v_hash, 'pending', v_alias, v_flag, v_batch, v_orig) returning * into v_row;
        else
          v_row := public.internal_publish_verse(v_norm, null, v_alias, null, false);
          update public.verses set import_batch_id = v_batch, original_created_at = v_orig where id = v_row.id;
        end if;
      exception
        when unique_violation then v_status := 'skipped'; v_reason := 'duplicate'; v_row := null;
        when others then
          if sqlerrm in ('edition_full', 'edition_closed') then v_status := 'skipped'; v_reason := sqlerrm; v_full := true; v_row := null;
          else raise; end if;
      end;
    end if;

    if v_status = 'publish' then v_pub := v_pub + 1;
    elsif v_status = 'held' then v_held := v_held + 1;
    else v_skip := v_skip + 1; v_reasons := jsonb_set(v_reasons, array[split_part(v_reason, ':', 1)], to_jsonb(coalesce((v_reasons ->> split_part(v_reason, ':', 1))::int, 0) + 1));
    end if;

    if i < 300 then
      v_results := v_results || jsonb_build_object('i', i + 1,
        'status', case when v_status = 'publish' then (case when p_commit then 'published' else 'would_publish' end)
                       when v_status = 'held' then (case when p_commit then 'held' else 'would_hold' end) else 'skipped' end,
        'reason', v_reason, 'preview', left(v_norm, 90),
        'reference', case when v_row.id is not null and v_row.status = 'published' then public.verse_json(v_row) ->> 'reference' end);
    end if;
  end loop;

  if p_commit then
    select coalesce((select email from auth.users where id = p_actor), p_actor::text) into v_label;
    insert into public.import_batches (id, actor_id, actor_label, total, published, held, skipped, summary)
      values (v_batch, p_actor, v_label, v_n, v_pub, v_held, v_skip, jsonb_build_object('skipped_by_reason', v_reasons, 'apply_filters', p_apply_filters));
    perform public.log_audit(p_actor, 'verses_imported', 'import', v_batch,
      jsonb_build_object('total', v_n, 'published', v_pub, 'held', v_held, 'skipped', v_skip, 'skipped_by_reason', v_reasons, 'apply_filters', p_apply_filters));
  end if;

  return jsonb_build_object('ok', true, 'commit', p_commit, 'batch', case when p_commit then v_batch end,
    'total', v_n, 'published', v_pub, 'held', v_held, 'skipped', v_skip, 'skipped_by_reason', v_reasons,
    'edition_room_after', v_room, 'shown', least(v_n, 300), 'results', v_results);
end $$;

revoke execute on function public.mod_import_verses(uuid, jsonb, boolean, boolean) from public, anon, authenticated;
grant execute on function public.mod_import_verses(uuid, jsonb, boolean, boolean) to service_role;
