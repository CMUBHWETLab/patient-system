-- =============================================================
-- 患者管理系統 資料庫結構
-- 使用方式：Supabase 後台 → SQL Editor → 貼上全部內容 → Run
-- （可重複執行，不會清掉已有資料）
-- =============================================================

-- ---------- 患者（病歷資料） ----------
create table if not exists patients (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  chart_no   text unique,                -- 病歷號碼
  name       text not null,
  gender     text,                       -- 男 / 女
  age        integer,
  phone      text,
  address    text,
  note       text,
  last_visit date                        -- 最近一次看診日期（匯入名單時自動更新）
);

-- ---------- 看診名單（每天每個時段一份） ----------
create table if not exists visits (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visit_date date not null default current_date,
  session    text not null check (session in ('上午', '下午', '晚上')),
  clinic_no  integer,                    -- 診號
  chart_no   text,                       -- 病歷號碼
  name       text,
  gender     text,
  age        integer,
  flags      text,                       -- 病歷號後的註記符號，例如 ★α
  highlight  boolean not null default false,  -- 黃色標示（原 PDF 灰底會自動標示，也可手動切換）
  status     text not null default '預約' check (status in ('預約', '已報到', '已看診', '未報到')),
  room       text,                       -- 診間
  doctor     text,
  department text,
  note       text,
  tags       text[] not null default '{}'  -- 註記（只拿藥、要換錶…），只屬於這次看診，由使用者標記
);
-- 舊版資料表補上註記欄位
alter table visits add column if not exists tags text[] not null default '{}';

create index if not exists idx_visits_date on visits(visit_date, session);
create index if not exists idx_visits_chart on visits(chart_no);

-- ---------- 匯入掛號名單 ----------
-- 用新名單取代「同一天、同一時段、同一診間」的舊名單。
-- 已經改過的狀態（已報到 / 已看診）、備註和註記會依病歷號保留，重新上傳更新版名單不會被洗掉。
-- 新的一天 / 新的時段上傳時，註記一律是空白。
-- 同時把患者資料寫進 patients（依病歷號新增或更新）。
create or replace function import_visits(p_date date, p_session text, p_meta jsonb, p_rows jsonb)
returns integer
language plpgsql
security invoker
as $$
declare
  v_old   jsonb;
  v_count integer;
  v_room  text := coalesce(p_meta->>'room', '');
begin
  select coalesce(jsonb_object_agg(chart_no, jsonb_build_object('status', status, 'note', note, 'tags', to_jsonb(tags), 'highlight', highlight)), '{}'::jsonb)
    into v_old
    from visits
   where visit_date = p_date and session = p_session and coalesce(room, '') = v_room
     and chart_no is not null and chart_no <> '';

  delete from visits
   where visit_date = p_date and session = p_session and coalesce(room, '') = v_room;

  insert into visits (visit_date, session, clinic_no, chart_no, name, gender, age, flags, highlight,
                      status, room, doctor, department, note, tags)
  select p_date, p_session,
         nullif(r->>'clinic_no', '')::int,
         nullif(r->>'chart_no', ''),
         r->>'name',
         nullif(r->>'gender', ''),
         nullif(r->>'age', '')::int,
         r->>'flags',
         coalesce((r->>'highlight')::boolean, false)
           or coalesce((v_old -> (r->>'chart_no') ->> 'highlight')::boolean, false),
         case
           when r->>'status' = '未報到' then '未報到'
           else coalesce(v_old -> (r->>'chart_no') ->> 'status', '預約')
         end,
         nullif(v_room, ''),
         p_meta->>'doctor',
         p_meta->>'department',
         v_old -> (r->>'chart_no') ->> 'note',
         coalesce(
           array(select jsonb_array_elements_text(v_old -> (r->>'chart_no') -> 'tags')),
           '{}'::text[]
         )
    from jsonb_array_elements(p_rows) r;
  get diagnostics v_count = row_count;

  insert into patients (chart_no, name, gender, age, last_visit)
  select distinct on (r->>'chart_no')
         r->>'chart_no', r->>'name', nullif(r->>'gender', ''), nullif(r->>'age', '')::int, p_date
    from jsonb_array_elements(p_rows) r
   where coalesce(r->>'chart_no', '') <> '' and coalesce(r->>'name', '') <> ''
  on conflict (chart_no) do update set
    name       = excluded.name,
    gender     = coalesce(excluded.gender, patients.gender),
    age        = coalesce(excluded.age, patients.age),
    last_visit = greatest(patients.last_visit, excluded.last_visit);

  return v_count;
end $$;

-- ---------- 受試者名單（LLD / AD / MOHWB） ----------
create table if not exists subjects (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  group_name   text not null check (group_name in ('LLD', 'AD', 'MOHWB')),
  subject_code text,                        -- 受試者編號，例如 LLD001
  name         text not null,
  age          integer,
  tags         text[] not null default '{}',
  highlight    boolean not null default false,  -- 黃色標示
  note         text
);
alter table subjects add column if not exists highlight boolean not null default false;
alter table subjects add column if not exists report_urls text[] not null default '{}';  -- 檢查報告連結（例如 Google 雲端硬碟），可以有多份
create index if not exists idx_subjects_group on subjects(group_name);
create index if not exists idx_subjects_name on subjects(name);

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
  select coalesce(jsonb_object_agg(subject_code, jsonb_build_object('note', note, 'tags', to_jsonb(tags), 'highlight', highlight, 'report_urls', to_jsonb(report_urls))), '{}'::jsonb)
    into v_old
    from subjects
   where group_name = p_group and subject_code is not null;

  delete from subjects where group_name = p_group;

  insert into subjects (group_name, subject_code, name, age, note, tags, highlight, report_urls)
  select p_group,
         nullif(r->>'subject_code', ''),
         r->>'name',
         nullif(r->>'age', '')::int,
         v_old -> (r->>'subject_code') ->> 'note',
         coalesce(array(select jsonb_array_elements_text(v_old -> (r->>'subject_code') -> 'tags')), '{}'::text[]),
         coalesce((v_old -> (r->>'subject_code') ->> 'highlight')::boolean, false),
         coalesce(array(select jsonb_array_elements_text(v_old -> (r->>'subject_code') -> 'report_urls')), '{}'::text[])
    from jsonb_array_elements(p_rows) r;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------- 原始掛號名單 PDF（每天每個時段、診間一份） ----------
-- 檔案本身存在 Storage 的 schedules 儲存空間，這張表記錄原始檔名與路徑
create table if not exists schedule_files (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  visit_date   date not null,
  session      text not null check (session in ('上午', '下午', '晚上')),
  room         text,
  file_name    text not null,            -- 原始檔名，例如 1.pdf
  storage_path text not null unique      -- Storage 內的路徑，例如 2026-11-19/am_121.pdf
);
create index if not exists idx_schedule_files_date on schedule_files(visit_date);

-- Storage：私有儲存空間（不公開），只有登入的人可以上傳、下載
insert into storage.buckets (id, name, public)
values ('schedules', 'schedules', false)
on conflict (id) do nothing;

drop policy if exists "schedules authenticated all" on storage.objects;
create policy "schedules authenticated all" on storage.objects
  for all to authenticated
  using (bucket_id = 'schedules')
  with check (bucket_id = 'schedules');

-- ---------- 腕動儀儀表板資料（每個工作表一組，例如 LLD、MOHWB） ----------
-- 存統計需要的欄位（編號、量測日期、指標值、配戴率）與去掉姓名欄的原始內容（rows[].raw、raw_columns），不存姓名
-- storage_path 是舊版存原始 Excel 用的，新版不再存原始檔
create table if not exists watch_datasets (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  uploaded_at  timestamptz not null default now(),
  name         text not null unique,     -- 組別（工作表名稱）
  file_name    text,                     -- 原始檔名
  slot         integer not null default 0, -- 顏色順序
  rows         jsonb not null default '[]'::jsonb,
  found        jsonb not null default '[]'::jsonb,
  storage_path text                      -- 原始 Excel 在 Storage 的路徑
);
alter table watch_datasets add column if not exists raw_columns jsonb;  -- 原始表頭（不含姓名欄），下載原始資料用

insert into storage.buckets (id, name, public)
values ('watch-files', 'watch-files', false)
on conflict (id) do nothing;

drop policy if exists "watch files authenticated all" on storage.objects;
create policy "watch files authenticated all" on storage.objects
  for all to authenticated
  using (bucket_id = 'watch-files')
  with check (bucket_id = 'watch-files');

-- ---------- 患者藥物（受試者編號、姓名、性別、年齡、多種用藥；不存身分證） ----------
create table if not exists patient_meds (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  subject_code text not null unique,      -- 受試者編號，例如 LLD001
  name         text,
  gender       text,                      -- 男 / 女
  age          integer,
  meds         text[] not null default '{}' -- 每一種藥一個元素，例如 'zopiclone 7.5mg 1# hs'
);

-- ---------- 本院用藥外觀選擇（每種「成分＋劑量」記住醫院實際使用的廠牌，全系統共用） ----------
create table if not exists drug_choices (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  med_key    text not null unique,   -- 成分|劑量，例如 benzbromarone|100mg
  license    text not null,          -- 食藥署許可證字號
  name_zh    text,
  image_id   text                    -- 食藥署外觀照片 ID
);

-- ---------- 權限 (Row Level Security) ----------
-- 只有「已登入」的使用者可以讀寫；未登入的人（只拿到 anon key）什麼都看不到
alter table patients enable row level security;
alter table visits   enable row level security;
alter table subjects enable row level security;
alter table schedule_files enable row level security;
alter table watch_datasets enable row level security;
alter table patient_meds enable row level security;
alter table drug_choices enable row level security;

drop policy if exists "auth full access" on patients;
drop policy if exists "auth full access" on visits;
drop policy if exists "auth full access" on subjects;
drop policy if exists "auth full access" on schedule_files;
drop policy if exists "auth full access" on watch_datasets;
drop policy if exists "auth full access" on patient_meds;
drop policy if exists "auth full access" on drug_choices;
create policy "auth full access" on patients for all to authenticated using (true) with check (true);
create policy "auth full access" on visits   for all to authenticated using (true) with check (true);
create policy "auth full access" on subjects for all to authenticated using (true) with check (true);
create policy "auth full access" on schedule_files for all to authenticated using (true) with check (true);
create policy "auth full access" on watch_datasets for all to authenticated using (true) with check (true);
create policy "auth full access" on patient_meds for all to authenticated using (true) with check (true);
create policy "auth full access" on drug_choices for all to authenticated using (true) with check (true);

revoke execute on function import_visits(date, text, jsonb, jsonb) from anon, public;
grant  execute on function import_visits(date, text, jsonb, jsonb) to authenticated;
revoke execute on function import_subjects(text, jsonb) from anon, public;
grant  execute on function import_subjects(text, jsonb) to authenticated;

-- ---------- 資料表權限（新版 Supabase 專案預設不會自動授權，要明確給「已登入」角色） ----------
-- 未登入（anon）不給任何權限；已登入（authenticated）可讀寫，實際能看到哪些資料仍由上面的 RLS 規則控制
grant usage on schema public to authenticated;
grant select, insert, update, delete on patients, visits, subjects, schedule_files, watch_datasets, patient_meds, drug_choices to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on patients, visits, subjects, schedule_files, watch_datasets, patient_meds, drug_choices from anon;

-- ---------- 暫存放置區（內容同 supabase/temp_files.sql） ----------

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
