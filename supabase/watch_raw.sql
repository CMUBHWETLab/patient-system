-- 腕動儀儀表板：「下載原始資料」需要的欄位
-- 存上傳 Excel 的表頭（已去掉姓名欄）；每列的原始內容存在 rows[].raw。不保存姓名。
-- 在 Supabase → SQL Editor 執行一次即可（可以重複執行）。

alter table watch_datasets add column if not exists raw_columns jsonb;

notify pgrst, 'reload schema';
