-- 資料暫存區：在 Supabase「SQL Editor」貼上整段執行一次即可（重複執行不會出錯）
-- 檔案存在 Storage 的 temp-files（私有），這張表記錄原始檔名、大小、上傳者
-- 每天 18:00 由網頁自動刪除「18:00 之前上傳」的全部檔案

create table if not exists temp_files (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),   -- 上傳時間（自動清除依這個判斷）
  file_name    text not null,                        -- 原始檔名（可以是中文）
  storage_path text not null unique,                 -- Storage 內的路徑（亂數英數字）
  size         bigint,
  mime         text,
  uploaded_by  text                                  -- 上傳者顯示名稱
);
create index if not exists idx_temp_files_created on temp_files(created_at);

-- Storage：私有、單檔最大 50 MB、只接受圖片與 Office/PDF/CSV/TXT（伺服器端也會擋其他類型）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('temp-files', 'temp-files', false, 52428800, array[
  'image/jpeg', 'image/png', 'image/gif', 'image/bmp', 'image/webp', 'image/heic', 'image/heif', 'image/tiff',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text', 'application/rtf',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv', 'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.presentation',
  'application/pdf', 'text/plain'
])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "temp files authenticated all" on storage.objects;
create policy "temp files authenticated all" on storage.objects
  for all to authenticated
  using (bucket_id = 'temp-files')
  with check (bucket_id = 'temp-files');

-- 只有登入的人可以讀寫；未登入（anon）完全沒有權限
alter table temp_files enable row level security;
drop policy if exists "auth full access" on temp_files;
create policy "auth full access" on temp_files for all to authenticated using (true) with check (true);
grant select, insert, update, delete on temp_files to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on temp_files from anon;

notify pgrst, 'reload schema';
