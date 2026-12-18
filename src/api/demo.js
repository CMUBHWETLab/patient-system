// 示範模式（沒有設定 Supabase 時）：用瀏覽器 localStorage 當資料庫，行為與 supabase/schema.sql 一致
// 一開始是空的，不放任何範例資料
import { clearFiles, deleteFile, getFile, putFile } from '@/lib/fileStore'

const KEY = 'lite-erp-demo-db-v5'

const TABLES = ['patients', 'visits', 'subjects', 'schedule_files', 'patient_meds', 'drug_choices', 'temp_files']
const emptyDb = () => ({
  ...Object.fromEntries(TABLES.map((t) => [t, []])),
  seq: Object.fromEntries(TABLES.map((t) => [t, 0])),
  cleaned: true
})

/**
 * 舊版會自動產生虛構的範例資料，這裡只把那些挑出來刪掉，使用者自己匯入 / 新增的資料保留。
 * （辨識方式：範例名單的醫師是「示範醫師」、範例患者的病歷號是 100100 起每次加 37、範例受試者的編號與姓名組合）
 */
const OLD_FAKE_CHARTS = new Set(Array.from({ length: 18 }, (_, i) => String(100100 + i * 37)))
const OLD_FAKE_SUBJECTS = new Set([
  'LLD001林美華', 'LLD002趙國華', 'LLD003孫秀蘭', 'LLD004張淑芬', 'LLD005馬志明',
  'AD001楊淑惠', 'AD002錢玉英', 'AD003洪秀英', 'AD004朱永福',
  'MOHWB01許文雄', 'MOHWB02林美華', 'MOHWB03何淑貞', 'MOHWB04高明輝'
])
function removeOldSamples(db) {
  db.visits = (db.visits || []).filter((v) => v.doctor !== '示範醫師')
  db.patients = (db.patients || []).filter((p) => !(OLD_FAKE_CHARTS.has(p.chart_no) && !db.visits.some((v) => v.chart_no === p.chart_no)))
  db.subjects = (db.subjects || []).filter((s) => !OLD_FAKE_SUBJECTS.has(`${s.subject_code}${s.name}`))
  db.seq = { patients: 0, visits: 0, subjects: 0, ...db.seq }
  db.cleaned = true
  return db
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const db = JSON.parse(raw)
      if (!db.cleaned) save(removeOldSamples(db))
      // 舊版存下來的資料沒有後來新增的資料表，補上空的
      for (const t of TABLES) { db[t] ||= []; db.seq ||= {}; db.seq[t] ??= 0 }
      return db
    }
  } catch { /* 讀取失敗就從空的開始 */ }
  const db = emptyDb()
  save(db)
  return db
}

function save(db) {
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* 無痕模式等情況忽略 */ }
}

const nextId = (db, table) => ++db.seq[table]
const clone = (v) => JSON.parse(JSON.stringify(v))
const delay = (v) => new Promise((r) => setTimeout(() => r(clone(v)), 100))

/** 與 SQL import_visits 相同的邏輯 */
function importInto(db, date, session, meta, rows) {
  const room = meta.room || ''
  const same = (v) => v.visit_date === date && v.session === session && (v.room || '') === room
  const old = {}
  db.visits.filter(same).forEach((v) => { if (v.chart_no) old[v.chart_no] = { status: v.status, note: v.note, tags: v.tags, highlight: v.highlight } })
  db.visits = db.visits.filter((v) => !same(v))

  for (const r of rows) {
    const prev = r.chart_no ? old[r.chart_no] : null
    db.visits.push({
      id: nextId(db, 'visits'),
      created_at: new Date().toISOString(),
      visit_date: date,
      session,
      clinic_no: r.clinic_no ?? null,
      chart_no: r.chart_no || null,
      name: r.name || '',
      gender: r.gender || null,
      age: r.age ?? null,
      flags: r.flags || '',
      highlight: !!r.highlight || !!prev?.highlight,
      status: r.status === '未報到' ? '未報到' : prev?.status || r.status || '預約',
      room: room || null,
      doctor: meta.doctor || null,
      department: meta.department || null,
      note: prev?.note || null,
      tags: prev?.tags || [] // 新上傳一律空白；同時段重傳保留已標的註記
    })
    if (r.chart_no && r.name) {
      const p = db.patients.find((x) => x.chart_no === r.chart_no)
      if (p) {
        Object.assign(p, { name: r.name, gender: r.gender || p.gender, age: r.age ?? p.age })
        if (!p.last_visit || p.last_visit < date) p.last_visit = date
      } else {
        db.patients.push({
          id: nextId(db, 'patients'), created_at: new Date().toISOString(),
          chart_no: r.chart_no, name: r.name, gender: r.gender || null, age: r.age ?? null,
          phone: '', address: '', note: '', last_visit: date
        })
      }
    }
  }
  return rows.length
}

/** 與 SQL import_subjects 相同的邏輯 */
function importSubjectsInto(db, group, rows) {
  const old = {}
  db.subjects.filter((s) => s.group_name === group && s.subject_code).forEach((s) => { old[s.subject_code] = s })
  db.subjects = db.subjects.filter((s) => s.group_name !== group)
  for (const r of rows) {
    const prev = r.subject_code ? old[r.subject_code] : null
    db.subjects.push({
      id: nextId(db, 'subjects'),
      created_at: new Date().toISOString(),
      group_name: group,
      subject_code: r.subject_code || null,
      name: r.name,
      age: r.age ?? null,
      note: prev?.note || null,
      tags: prev?.tags || [],
      highlight: !!prev?.highlight,
      report_urls: prev?.report_urls || []
    })
  }
  return rows.length
}

// ---------- 對外介面（與 api/index.js 的 remote 相同） ----------

export async function list(table) {
  const db = load()
  return delay([...db[table]].sort((a, b) => b.id - a.id))
}

export async function create(table, row) {
  const db = load()
  if (table === 'patients' && row.chart_no && db.patients.some((p) => p.chart_no === row.chart_no)) {
    throw new Error('病歷號碼已存在')
  }
  if (table === 'patient_meds' && db.patient_meds.some((p) => p.subject_code === row.subject_code)) {
    throw new Error('duplicate：受試者編號已存在')
  }
  const rec = { ...(table === 'visits' || table === 'subjects' ? { tags: [] } : {}), ...row, id: nextId(db, table), created_at: new Date().toISOString() }
  db[table].push(rec)
  save(db)
  return delay(rec)
}

export async function update(table, id, row) {
  const db = load()
  const rec = db[table].find((x) => x.id === id)
  if (!rec) throw new Error('找不到資料')
  if (table === 'patients' && row.chart_no && db.patients.some((p) => p.chart_no === row.chart_no && p.id !== id)) {
    throw new Error('病歷號碼已存在')
  }
  if (table === 'patient_meds' && row.subject_code && db.patient_meds.some((p) => p.subject_code === row.subject_code && p.id !== id)) {
    throw new Error('duplicate：受試者編號已存在')
  }
  Object.assign(rec, row)
  save(db)
  return delay(rec)
}

/** 本系統用藥外觀選擇：依 med_key 新增或更新 */
export async function saveDrugChoice(rec) {
  const db = load()
  const now = new Date().toISOString()
  let cur = db.drug_choices.find((c) => c.med_key === rec.med_key)
  if (cur) Object.assign(cur, rec, { updated_at: now })
  else db.drug_choices.push((cur = { ...rec, id: nextId(db, 'drug_choices'), created_at: now, updated_at: now }))
  save(db)
  return delay(cur)
}

/** 患者藥物：依受試者編號新增或更新 */
export async function upsertMeds(records) {
  const db = load()
  const now = new Date().toISOString()
  for (const r of records) {
    const cur = db.patient_meds.find((p) => p.subject_code === r.subject_code)
    if (cur) Object.assign(cur, r, { updated_at: now })
    else db.patient_meds.push({ ...r, id: nextId(db, 'patient_meds'), created_at: now, updated_at: now })
  }
  save(db)
  return delay(null)
}

export async function remove(table, id) {
  const db = load()
  db[table] = db[table].filter((x) => x.id !== id)
  save(db)
  return delay(null)
}

export async function removeWhere(table, match = {}) {
  const db = load()
  const hit = (r) => Object.entries(match).every(([k, v]) => r[k] === v)
  db[table] = db[table].filter((r) => !hit(r))
  save(db)
  return delay(null)
}

export async function listVisits(date) {
  const db = load()
  return delay(
    db.visits
      .filter((v) => v.visit_date === date)
      .sort((a, b) => (a.clinic_no ?? 9999) - (b.clinic_no ?? 9999))
  )
}

export async function listVisitsByChart(chartNo) {
  const db = load()
  return delay(
    db.visits.filter((v) => v.chart_no === chartNo).sort((a, b) => (a.visit_date < b.visit_date ? 1 : -1))
  )
}

export async function importVisits(date, session, meta, rows) {
  const db = load()
  const n = importInto(db, date, session, meta, rows)
  save(db)
  return delay(n)
}

export async function importSubjects(group, rows) {
  const db = load()
  const n = importSubjectsInto(db, group, rows)
  save(db)
  return delay(n)
}

// ---------- 原始掛號名單 PDF（檔案存在 IndexedDB） ----------

const fileKey = (date, session, room) => `${date}/${session}/${room || ''}`
const filesOf = (db) => (db.schedule_files ||= [])

export async function saveScheduleFile({ visit_date, session, room }, file) {
  const storage_path = fileKey(visit_date, session, room)
  await putFile(storage_path, file)
  const db = load()
  db.seq.schedule_files ??= 0
  const list = filesOf(db)
  let rec = list.find((f) => f.storage_path === storage_path)
  if (rec) Object.assign(rec, { file_name: file.name, created_at: new Date().toISOString() })
  else list.push((rec = { id: nextId(db, 'schedule_files'), created_at: new Date().toISOString(), visit_date, session, room: room || null, file_name: file.name, storage_path }))
  save(db)
  return delay(rec)
}

export async function listScheduleFiles(date) {
  const order = { 上午: 0, 下午: 1, 晚上: 2 }
  return delay(filesOf(load()).filter((f) => f.visit_date === date).sort((a, b) => order[a.session] - order[b.session]))
}

export async function downloadScheduleFile(rec) {
  const blob = await getFile(rec.storage_path)
  if (!blob) throw new Error('找不到檔案（可能已被清除）')
  return blob
}

export async function removeScheduleFiles(date, session) {
  const db = load()
  const hit = filesOf(db).filter((f) => f.visit_date === date && f.session === session)
  for (const f of hit) await deleteFile(f.storage_path)
  db.schedule_files = filesOf(db).filter((f) => !hit.includes(f))
  save(db)
}

export async function listVisitDates() {
  return delay([...new Set(load().visits.map((v) => v.visit_date))].sort())
}

/** 自動清除：刪除在 iso 時間點之前上傳的名單與原始 PDF，回傳刪除筆數 */
export async function purgeBefore(iso) {
  const db = load()
  const t = Date.parse(iso)
  const before = db.visits.length
  db.visits = db.visits.filter((v) => Date.parse(v.created_at) >= t)
  const files = filesOf(db).filter((f) => Date.parse(f.created_at) < t)
  for (const f of files) await deleteFile(f.storage_path).catch(() => {})
  db.schedule_files = filesOf(db).filter((f) => !files.includes(f))
  save(db)
  return before - db.visits.length + files.length
}

// ---------- 腕動儀儀表板（示範模式：沿用原本的 localStorage 鍵，已上傳的資料不會不見） ----------

const WATCH_KEY = 'watch-dashboard-v1'
function loadWatch() {
  try {
    return JSON.parse(localStorage.getItem(WATCH_KEY))?.datasets || []
  } catch {
    return []
  }
}
function saveWatch(list) {
  localStorage.setItem(WATCH_KEY, JSON.stringify({ datasets: list }))
}
/** 舊格式（file / uploadedAt）與新格式（file_name / uploaded_at）都接受 */
const normWatch = (d) => ({ ...d, file_name: d.file_name ?? d.file ?? null, uploaded_at: d.uploaded_at ?? d.uploadedAt ?? null })

export async function listWatchDatasets() {
  return delay(loadWatch().map(normWatch).sort((a, b) => a.slot - b.slot))
}

export async function saveWatchDatasets(records) {
  // 不保存原始 Excel（原始檔含姓名）；舊版存過的原始檔會一併刪除
  const list = loadWatch().map(normWatch)
  const now = new Date().toISOString()
  const oldPaths = []
  for (const r of records) {
    const rec = { name: r.name, slot: r.slot, rows: r.rows, found: r.found, file_name: null, uploaded_at: now, storage_path: null }
    const i = list.findIndex((d) => d.name === r.name)
    if (i >= 0) { oldPaths.push(list[i].storage_path); list[i] = rec } else list.push(rec)
  }
  saveWatch(list)
  for (const p of new Set(oldPaths)) if (p && !list.some((d) => d.storage_path === p)) await deleteFile(p).catch(() => {})
}

export async function removeWatchDataset(name) {
  const list = loadWatch().map(normWatch)
  const gone = list.find((d) => d.name === name)
  const rest = list.filter((d) => d.name !== name)
  saveWatch(rest)
  if (gone?.storage_path && !rest.some((d) => d.storage_path === gone.storage_path)) await deleteFile(gone.storage_path).catch(() => {})
}

export async function clearWatchDatasets() {
  const list = loadWatch().map(normWatch)
  saveWatch([])
  for (const p of new Set(list.map((d) => d.storage_path).filter(Boolean))) await deleteFile(p).catch(() => {})
}

/** 示範模式專用：清空所有資料（含存在 IndexedDB 的檔案） */
export function resetDemo() {
  save(emptyDb())
  try { localStorage.removeItem(WATCH_KEY) } catch { /* ignore */ }
  return clearFiles().catch(() => {})
}

// ---------- 系統設定（示範模式：存在這個瀏覽器） ----------

export async function getSetting(key) {
  return delay(load().settings?.[key] ?? null)
}

export async function setSetting(key, value) {
  const db = load()
  db.settings ||= {}
  if (value) db.settings[key] = value
  else delete db.settings[key]
  save(db)
  return delay(null)
}

// ---------- 暫存放置區（示範模式：檔案存在 IndexedDB） ----------

const tempOf = (db) => (db.temp_files ||= [])

export async function listTempFiles() {
  return delay([...tempOf(load())].sort((a, b) => b.created_at.localeCompare(a.created_at)))
}

export async function uploadTempFile(file, { fileName, uploadedBy, onProgress } = {}) {
  const name = fileName || file.name
  // 模擬上傳進度
  for (const p of [0.25, 0.5, 0.75]) { onProgress?.(p); await new Promise((r) => setTimeout(r, 80)) }
  const storage_path = `temp/${crypto.randomUUID()}`
  await putFile(storage_path, file)
  onProgress?.(1)
  const db = load()
  const rec = { id: nextId(db, 'temp_files'), created_at: new Date().toISOString(), file_name: name, storage_path, size: file.size, mime: file.type, uploaded_by: uploadedBy || null }
  tempOf(db).push(rec)
  save(db)
  return delay(rec)
}

const objectUrls = new Map()
export async function tempFileUrls(recs) {
  const out = {}
  for (const r of recs) {
    if (!objectUrls.has(r.storage_path)) {
      const blob = await getFile(r.storage_path)
      if (blob) objectUrls.set(r.storage_path, URL.createObjectURL(blob))
    }
    if (objectUrls.has(r.storage_path)) out[r.id] = objectUrls.get(r.storage_path)
  }
  return out
}

export async function downloadTempFile(rec) {
  const blob = await getFile(rec.storage_path)
  if (!blob) throw new Error('找不到檔案（可能已被清除）')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = rec.file_name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export async function removeTempFiles(recs) {
  const ids = new Set(recs.map((r) => r.id))
  for (const r of recs) {
    await deleteFile(r.storage_path).catch(() => {})
    if (objectUrls.has(r.storage_path)) { URL.revokeObjectURL(objectUrls.get(r.storage_path)); objectUrls.delete(r.storage_path) }
  }
  const db = load()
  db.temp_files = tempOf(db).filter((r) => !ids.has(r.id))
  save(db)
}

export async function purgeTempBefore(iso) {
  const t = Date.parse(iso)
  const old = tempOf(load()).filter((r) => Date.parse(r.created_at) < t)
  await removeTempFiles(old)
  return old.length
}
