-- 受試者名單「報告」欄位：在 Supabase「SQL Editor」貼上整段執行一次即可（重複執行不會出錯）
alter table subjects add column if not exists report_url text;  -- 檢查報告連結（例如 Google 雲端硬碟）

-- 匯入 Excel：用新名單取代該組別的名單；註記、黃色標示、備註和報告連結依受試者編號保留
create or replace function import_subjects(p_group text, p_rows jsonb)
returns integer
language plpgsql
security invoker
as $$
declare
  v_old   jsonb;
  v_count integer;
begin
  select coalesce(jsonb_object_agg(subject_code, jsonb_build_object('note', note, 'tags', to_jsonb(tags), 'highlight', highlight, 'report_url', report_url)), '{}'::jsonb)
    into v_old
    from subjects
   where group_name = p_group and subject_code is not null;

  delete from subjects where group_name = p_group;

  insert into subjects (group_name, subject_code, name, age, note, tags, highlight, report_url)
  select p_group,
         nullif(r->>'subject_code', ''),
         r->>'name',
         nullif(r->>'age', '')::int,
         v_old -> (r->>'subject_code') ->> 'note',
         coalesce(array(select jsonb_array_elements_text(v_old -> (r->>'subject_code') -> 'tags')), '{}'::text[]),
         coalesce((v_old -> (r->>'subject_code') ->> 'highlight')::boolean, false),
         v_old -> (r->>'subject_code') ->> 'report_url'
    from jsonb_array_elements(p_rows) r;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function import_subjects(text, jsonb) from anon, public;
grant  execute on function import_subjects(text, jsonb) to authenticated;
notify pgrst, 'reload schema';
