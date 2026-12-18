import { supabase, isDemo, SUPABASE_KEY, SUPABASE_URL } from '@/lib/supabase'
import { extOf, mimeOf } from '@/lib/tempFiles'
import * as demo from './demo'

async function run(query) {
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return data
}

const BUCKET = 'schedules'
const WATCH_BUCKET = 'watch-files'
const TEMP_BUCKET = 'temp-files'

/** 用 XHR 上傳到 Storage（supabase-js 沒有上傳進度），onProgress(0~1) */
async function uploadWithProgress(bucket, path, file, contentType, onProgress) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('登入已過期，請重新登入')
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', SUPABASE_KEY)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let msg = `HTTP ${xhr.status}`
      try { msg = JSON.parse(xhr.responseText).message || msg } catch { /* ignore */ }
      reject(new Error(msg))
    }
    xhr.onerror = () => reject(new Error('網路連線失敗'))
    xhr.send(file)
  })
}

/** 刪除已經沒有任何資料組使用的原始 Excel */
async function removeUnusedWatchFiles(paths) {
  const candidates = [...new Set(paths.filter(Boolean))]
  if (!candidates.length) return
  const still = await run(supabase.from('watch_datasets').select('storage_path').in('storage_path', candidates))
  const unused = candidates.filter((p) => !still.some((s) => s.storage_path === p))
  if (unused.length) await supabase.storage.from(WATCH_BUCKET).remove(unused)
}
const SESSION_CODE = { 上午: 'am', 下午: 'pm', 晚上: 'night' }
/** Storage 路徑只用英數字：2026-11-19/am_121.pdf */
export const schedulePath = (date, session, room) =>
  `${date}/${SESSION_CODE[session] || 'x'}_${String(room || '').replace(/[^A-Za-z0-9_-]/g, '') || 'x'}.pdf`

const remote = {
  list: (table) => run(supabase.from(table).select('*').order('id', { ascending: false })),
  create: (table, row) => run(supabase.from(table).insert(row).select().single()),
  update: (table, id, row) => run(supabase.from(table).update(row).eq('id', id).select().single()),
  remove: (table, id) => run(supabase.from(table).delete().eq('id', id)),

  /** 刪除符合條件的全部資料；match 是 { 欄位: 值 }，空物件 = 整張表 */
  removeWhere: (table, match = {}) => {
    let q = supabase.from(table).delete().gt('id', 0) // Supabase 規定 delete 一定要有條件
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v)
    return run(q)
  },

  /** 某一天的看診名單（所有時段） */
  listVisits: (date) =>
    run(supabase.from('visits').select('*').eq('visit_date', date).order('clinic_no', { ascending: true, nullsFirst: false })),

  /** 某位患者的看診紀錄 */
  listVisitsByChart: (chartNo) =>
    run(supabase.from('visits').select('*').eq('chart_no', chartNo).order('visit_date', { ascending: false })),

  /** 匯入 PDF 名單：取代同日同時段同診間的名單，並更新患者資料 */
  importVisits: (date, session, meta, rows) =>
    run(supabase.rpc('import_visits', { p_date: date, p_session: session, p_meta: meta, p_rows: rows })),

  /** 儲存原始掛號名單 PDF（同日同時段同診間會覆蓋） */
  async saveScheduleFile({ visit_date, session, room }, file) {
    const storage_path = schedulePath(visit_date, session, room)
    const { error } = await supabase.storage.from(BUCKET).upload(storage_path, file, { upsert: true, contentType: 'application/pdf' })
    if (error) throw new Error(error.message)
    return run(
      supabase.from('schedule_files')
        // created_at 也要更新：自動清除是依「上傳時間」判斷
        .upsert({ visit_date, session, room: room || null, file_name: file.name, storage_path, created_at: new Date().toISOString() }, { onConflict: 'storage_path' })
        .select().single()
    )
  },

  /** 目前有名單的日期（由小到大） */
  async listVisitDates() {
    const rows = await run(supabase.from('visits').select('visit_date'))
    return [...new Set(rows.map((r) => r.visit_date))].sort()
  },

  /** 自動清除：刪除在 iso 時間點之前上傳的名單與原始 PDF，回傳刪除筆數 */
  /** 自動清除：看診日期 ≤ date（'YYYY-MM-DD'）的名單與原始掛號名單；提前上傳、還沒到看診日的會保留 */
  async purgeVisitsThrough(date) {
    const files = await run(supabase.from('schedule_files').select('id, storage_path').lte('visit_date', date))
    if (files.length) {
      const { error } = await supabase.storage.from(BUCKET).remove(files.map((f) => f.storage_path))
      if (error) throw new Error(error.message)
      await run(supabase.from('schedule_files').delete().in('id', files.map((f) => f.id)))
    }
    const visits = await run(supabase.from('visits').delete().lte('visit_date', date).select('id'))
    return visits.length + files.length
  },

  /** 某一天的原始 PDF 清單 */
  listScheduleFiles: (date) =>
    run(supabase.from('schedule_files').select('*').eq('visit_date', date).order('session').order('room')),

  /** 下載原始 PDF，回傳 Blob */
  async downloadScheduleFile(rec) {
    const { data, error } = await supabase.storage.from(BUCKET).download(rec.storage_path)
    if (error) throw new Error(error.message)
    return data
  },

  /** 刪除某日某時段的原始 PDF（檔案與紀錄） */
  async removeScheduleFiles(date, session) {
    const recs = await run(supabase.from('schedule_files').select('id, storage_path').eq('visit_date', date).eq('session', session))
    if (!recs.length) return
    const { error } = await supabase.storage.from(BUCKET).remove(recs.map((r) => r.storage_path))
    if (error) throw new Error(error.message)
    await run(supabase.from('schedule_files').delete().in('id', recs.map((r) => r.id)))
  },

  /** 患者藥物：依受試者編號新增或更新（records 已由畫面合併好舊資料） */
  upsertMeds: (records) =>
    run(supabase.from('patient_meds').upsert(records.map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: 'subject_code' })),

  /** 本系統用藥外觀選擇：依 med_key（成分|劑量）新增或更新 */
  saveDrugChoice: (rec) =>
    run(supabase.from('drug_choices').upsert({ ...rec, updated_at: new Date().toISOString() }, { onConflict: 'med_key' }).select().single()),

  // ---------- 腕動儀儀表板（多台電腦共用） ----------

  /** 全部資料組：[{ name, file_name, uploaded_at, slot, rows, found, storage_path }] */
  listWatchDatasets: () => run(supabase.from('watch_datasets').select('*').order('slot')),

  /**
   * 儲存 Excel 解析出的資料組（同名會更新）。不保存原始檔（原始 Excel 含姓名）；
   * 舊版存過的原始檔會一併刪除。records: [{ name, slot, rows, found }]
   */
  async saveWatchDatasets(records) {
    const names = records.map((r) => r.name)
    const old = await run(supabase.from('watch_datasets').select('storage_path').in('name', names))
    const now = new Date().toISOString()
    await run(supabase.from('watch_datasets').upsert(
      records.map((r) => ({ name: r.name, slot: r.slot, rows: r.rows, found: r.found, file_name: null, uploaded_at: now, storage_path: null })),
      { onConflict: 'name' }
    ))
    await removeUnusedWatchFiles(old.map((o) => o.storage_path))
  },

  async removeWatchDataset(name) {
    const old = await run(supabase.from('watch_datasets').delete().eq('name', name).select('storage_path'))
    await removeUnusedWatchFiles(old.map((o) => o.storage_path))
  },

  async clearWatchDatasets() {
    const old = await run(supabase.from('watch_datasets').delete().gt('id', 0).select('storage_path'))
    await removeUnusedWatchFiles(old.map((o) => o.storage_path))
  },

  // ---------- 暫存放置區（Storage 的 temp-files；每天 18:00 全部清除） ----------

  // ---------- 系統設定（app_settings：key → value） ----------

  /** 讀取設定；沒有設定過回傳 null */
  async getSetting(key) {
    const rows = await run(supabase.from('app_settings').select('value').eq('key', key))
    return rows[0]?.value ?? null
  },

  /** 儲存設定；value 空白 = 刪除這個設定 */
  async setSetting(key, value) {
    try {
      if (value) await run(supabase.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' }))
      else await run(supabase.from('app_settings').delete().eq('key', key))
    } catch (e) {
      if (/app_settings/.test(e.message)) throw new Error('資料庫還沒有「系統設定」資料表，請先在 Supabase 執行 supabase/app_settings.sql')
      throw e
    }
  },

  listTempFiles: () => run(supabase.from('temp_files').select('*').order('created_at', { ascending: false })),

  /** 上傳一個檔案；Storage 路徑用亂數（中文檔名不能當路徑），原始檔名存在資料表 */
  async uploadTempFile(file, { fileName, uploadedBy, onProgress } = {}) {
    const name = fileName || file.name
    const storage_path = `${crypto.randomUUID()}.${extOf(name) || 'bin'}`
    await uploadWithProgress(TEMP_BUCKET, storage_path, file, mimeOf(name), onProgress)
    try {
      return await run(supabase.from('temp_files').insert({ file_name: name, storage_path, size: file.size, mime: mimeOf(name), uploaded_by: uploadedBy || null }).select().single())
    } catch (e) {
      await supabase.storage.from(TEMP_BUCKET).remove([storage_path])
      throw e
    }
  },

  /** 預覽用的暫時網址：{ id: url } */
  async tempFileUrls(recs) {
    if (!recs.length) return {}
    const { data, error } = await supabase.storage.from(TEMP_BUCKET).createSignedUrls(recs.map((r) => r.storage_path), 3600)
    if (error) throw new Error(error.message)
    return Object.fromEntries(recs.map((r, i) => [r.id, data[i]?.signedUrl]).filter(([, u]) => u))
  },

  /** 下載（用原始檔名） */
  async downloadTempFile(rec) {
    const { data, error } = await supabase.storage.from(TEMP_BUCKET).createSignedUrl(rec.storage_path, 300, { download: rec.file_name })
    if (error) throw new Error(error.message)
    const a = document.createElement('a')
    a.href = data.signedUrl
    a.download = rec.file_name
    document.body.appendChild(a)
    a.click()
    a.remove()
  },

  async removeTempFiles(recs) {
    if (!recs.length) return
    const { error } = await supabase.storage.from(TEMP_BUCKET).remove(recs.map((r) => r.storage_path))
    if (error) throw new Error(error.message)
    await run(supabase.from('temp_files').delete().in('id', recs.map((r) => r.id)))
  },

  /** 自動清除：刪除在 iso 之前上傳的暫存檔，回傳刪除數 */
  async purgeTempBefore(iso) {
    const recs = await run(supabase.from('temp_files').select('id, storage_path').lt('created_at', iso))
    await remote.removeTempFiles(recs)
    return recs.length
  },

  /** 匯入受試者 Excel 的一個組別：取代該組名單，註記和備註依編號保留 */
  importSubjects: (group, rows) => run(supabase.rpc('import_subjects', { p_group: group, p_rows: rows }))
}

/** 統一的資料存取介面：畫面只呼叫 api.xxx，不需要知道後端是 Supabase 還是示範資料 */
export const api = isDemo ? demo : remote
