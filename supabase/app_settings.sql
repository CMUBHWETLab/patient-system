-- 系統設定（例如受試者名單的「下載原始表單」Google 雲端連結）
-- 在 Supabase「SQL Editor」貼上整段執行一次即可（重複執行不會出錯）

create table if not exists app_settings (
  key        text primary key,          -- 設定名稱，例如 subject_form_url
  value      text,                      -- 設定值
  updated_at timestamptz not null default now()
);

-- 只有登入的人可以讀寫；未登入（anon）完全沒有權限
alter table app_settings enable row level security;
drop policy if exists "auth full access" on app_settings;
create policy "auth full access" on app_settings for all to authenticated using (true) with check (true);
grant select, insert, update, delete on app_settings to authenticated;
revoke all on app_settings from anon;

notify pgrst, 'reload schema';
