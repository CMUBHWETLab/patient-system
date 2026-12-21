-- 門診患者備註（姓名、性別、年齡、註記）；永久保留，不會被每週一、四的自動清除刪掉
-- 在 Supabase「SQL Editor」貼上整段執行一次即可（重複執行不會出錯）

create table if not exists outpatient_notes (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text not null,
  gender     text,
  age        integer,
  note       text                      -- 註記（自由輸入，可換行）
);

-- 只有登入的人可以讀寫；未登入（anon）完全沒有權限
alter table outpatient_notes enable row level security;
drop policy if exists "auth full access" on outpatient_notes;
create policy "auth full access" on outpatient_notes for all to authenticated using (true) with check (true);
grant select, insert, update, delete on outpatient_notes to authenticated;
revoke all on outpatient_notes from anon;

notify pgrst, 'reload schema';
