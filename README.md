# 患者管理系統

Vue 3 + Element Plus + ECharts 前端，Supabase（PostgreSQL）後端，部署在 Cloudflare Pages。

功能：

- **首頁（腕動儀儀表板）**：上傳 GGIR 分析結果 Excel，每個工作表是一組（例如 LLD、MOHWB）
  - 描述性統計：N、平均 ± SD、中位數 [Q1–Q3]、最小–最大。可匯出 Word：「當前表格」（與畫面相同）或「論文格式」（三線表、M (SD)、Median (Q1–Q3; IQR)、縮寫說明，依 GGIR_Patient_Statistics 範本）。每位受試者只取一次量測（缺值最少的一次；一樣多時取量測天數較長的一次），完全沒有數值的量測不列入
  - t 檢定：組間比較（Welch 獨立樣本 t 檢定，含差異 95% CI、Cohen's d）、前後測比較（成對 t 檢定，第 1 次 vs 第 2 次，含 95% CI、dz）。計算結果已與 scipy 比對一致
  - 圖表（17 個指標排成一張）：組間比較箱形圖＋個人資料點、前後測配對圖（每人一條線＋平均）、時間趨勢（依量測開始日期的日／週／月平均）；最下方是平均折線圖（第 1、2 次量測的平均 ± SE / SD / 95% CI）
  - 下載 PNG 為 500 dpi（檔案內寫入 dpi，放進 Word／投稿系統尺寸正確）：可選全部指標一張、每個指標各一張，或單一指標
  - 編號尾碼 A＝第 2 次、B＝第 3 次量測；資料存在 Supabase（watch_datasets 資料表，不保存姓名），多台電腦共用：任一台上傳或更新，其他台重新整理即可看到；原始 Excel 存在 Storage 的 watch-files，可從「下載原始 Excel」下載；指標設定在 `src/lib/watchStats.js`
- **今日患者管理**：
  - 即時時鐘，依時間自動切換上午／下午（12:00、18:00 分界，可在 `src/lib/dates.js` 調整），跨日自動換成新的一天
  - 上傳「預約掛號名單」PDF，自動讀取看診日期、時段、診間、醫師、科別和名單（含性別、年齡、病歷號、灰底標示）
  - 名單上傳後會一直保留（換頁、重新整理都在），頁面會自動顯示有名單的日期；**每週一、週四 18:00 自動清除看診日期已到（當天含以前）的名單與原始掛號名單**，提前上傳、還沒到看診日的名單會保留（清除日與時間在 `src/lib/purge.js` 設定）。患者資料不會被清除
  - 原始 PDF 會一起保存，「下載原始 PDF」可下載當天各時段的原始檔（例如上午 1.pdf、下午 2.pdf）。接 Supabase 時存在 Storage 的 schedules 私有儲存空間，所有登入的人都能下載；示範模式存在瀏覽器 IndexedDB
  - 註記：只拿藥、要換錶、需問問卷、缺少CDR、有機會收納的個案。**只屬於這一次看診**，上傳新名單時一律空白，由使用者在表格點鉛筆圖示勾選（項目可在 `src/lib/tags.js` 修改）
  - 重新上傳同一時段的新版名單時，已改過的報到狀態、註記和備註會保留
  - 報到狀態：預約、已報到、已看診、未報到
- **患者管理**：患者基本資料、看診紀錄（含每次的註記；匯入名單時自動建立或更新患者）
- **受試者名單**：分 LLD / AD / MOHWB 三組（組別在 `src/lib/subjects.js` 設定）
  - 匯入 Excel：工作表名稱就是組別，欄位為「受試者編號、姓名、年齡」；匯入前會提示編號格式不符、重複、沒有姓名的列
  - 「下載 Excel」可下載目前名單（三組各一個工作表；含註記、黃色標示、備註），修改後可再匯入
  - 重新匯入會取代該組名單，已標的註記和備註依受試者編號保留
  - 今日患者名單上，姓名相同且年齡差 1 歲以內的人會標出受試者編號（例如 LLD039）

> **個資提醒**：患者姓名和病歷號屬於敏感個人資料。放上雲端（Supabase）前，請先確認符合院方的資訊安全規定和個人資料保護法。

---

## 1. 本機執行

需要先安裝 [Node.js LTS](https://nodejs.org/) 和 [Git](https://git-scm.com/)。

```powershell
npm install
npm run dev
```

打開終端機顯示的網址（通常是 http://localhost:5173）。

> 沒有 `.env` 時會進入**示範模式**：資料存在瀏覽器 localStorage，輸入任何帳密都能登入，適合先試用介面。

## 2. 接上 Supabase（正式資料庫）

1. 到 <https://supabase.com> 註冊並建立專案（Region 選 **Northeast Asia (Tokyo)** 或 **Southeast Asia (Singapore)**，台灣連線較快）。
2. 左側 **SQL Editor** → New query → 貼上 [`supabase/schema.sql`](supabase/schema.sql) 全部內容 → **Run**。
   接著同樣執行 [`supabase/app_settings.sql`](supabase/app_settings.sql)（系統設定）與 [`supabase/outpatient_notes.sql`](supabase/outpatient_notes.sql)（門診患者備註）。
3. **Authentication → Users → Add user**，建立登入帳號（勾選 Auto Confirm）。
   - 建議到 **Authentication → Sign In / Providers** 關閉 **Allow new users to sign up**，這樣只有你建立的帳號能登入。
4. **Project Settings → API**，複製 `Project URL` 和 `anon public` key。
5. 把 `.env.example` 複製成 `.env`，填入：

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```

6. 重新執行 `npm run dev`，用步驟 3 建立的帳號登入。

### 安全說明

- `anon key` 放在前端是正常做法。資料庫已啟用 **RLS**，沒有登入的人拿到 anon key 也讀不到任何資料。
- **絕對不要**把 `service_role` key 放進前端或 `.env`。
- `.env` 已列在 `.gitignore`，不會被上傳到 GitHub。

## 3. 部署到 Cloudflare Pages（免費、不用網域）

1. 在 GitHub 建立一個 **Private** repo，把專案推上去：

   ```powershell
   git init
   git add .
   git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/<repo>.git
   git push -u origin main
   ```

2. 到 <https://dash.cloudflare.com> → **Workers & Pages → Create → Pages → Connect to Git**，選剛剛的 repo。
3. 建置設定：
   - Framework preset：**Vue**（或 None）
   - Build command：`npm run build`
   - Build output directory：`dist`
   - **Environment variables**：加入 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`
4. 按 **Save and Deploy**，完成後會拿到 `https://<專案名>.pages.dev` 網址。

之後每次 `git push`，Cloudflare 都會自動重新部署。以後買了網域，也可以在 Pages 的 **Custom domains** 直接綁定。

## 專案結構

```
supabase/schema.sql       資料表（patients、visits）、import_visits 匯入函式、RLS 權限
src/
  api/index.js            資料存取介面（Supabase）
  api/demo.js             示範模式（localStorage，行為與資料庫一致，一開始是空的）
  lib/scheduleParser.js   掛號名單 PDF 解析（純 JS，可在 Node 測試）
  lib/readSchedulePdf.js  瀏覽器端讀取 PDF
  lib/tags.js             患者註記項目（只拿藥、要換錶…）
  lib/subjects.js         受試者組別、Excel 解析、姓名比對
  lib/readSubjectExcel.js 瀏覽器端讀取 Excel
  lib/dates.js            民國年轉換、時段判斷
  lib/supabase.js         Supabase 連線；沒設定時切到示範模式
  lib/auth.js             登入 / 登出
  layout/AppLayout.vue    側邊選單 + 頂部列（手機版會變成抽屜）
  components/GroupBoxChart.vue        組間比較箱形圖
  components/PairedChart.vue          前後測配對圖
  components/SmallMultiplesChart.vue  時間趨勢折線圖
  composables/useSmallMultiples.js    小圖排版與 PNG 下載
  lib/ttest.js            Welch / 成對 t 檢定
  lib/pngDpi.js           PNG 寫入 dpi（500 dpi 匯出）
  lib/exportDocx.js       描述性統計匯出 Word（當前表格／論文格式）
  lib/purge.js            自動清除（名單：週一、週四 18:00；資料暫存區：每天 18:00）
  lib/fileStore.js        示範模式的檔案儲存（IndexedDB）
  components/MeanLineChart.vue  平均折線圖（含誤差線）
  lib/watchStats.js       手錶指標定義、Excel 解析、描述統計
  views/                  Dashboard / TodayPatients / Patients / Login
```

## 之後可以擴充

- 角色權限（例如櫃台只能改報到狀態）：在 Supabase 建 `profiles` 表存角色，再改 RLS policy
- 多診間、多醫師同時段的名單篩選
