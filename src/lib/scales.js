// 受試者量表（PSQI、NPI-Q、HAMD）：解析 Excel、變項定義、依時間點配對、資料檢查
// 只保存編號、評估時間點、距 baseline 的天數與量表分數；不保存日期、備註等文字欄（app_settings: scale_data）
// 不依賴 Vue，瀏覽器與 Node 都能用
import { bh, mannWhitney, wilcoxonSigned } from './nonparam.js'

/** 標準評估時間點：AD 評 2 次（baseline、T1-E），LLD 評 3 次（baseline、T1-4W、T1-E） */
export const TIMES = ['baseline', 'T1-4W', 'T1-E']
export const TIME_LABEL = { baseline: 'Baseline', 'T1-4W': 'T1-4W', 'T1-E': 'T1-E' }
export const GROUP_COLOR = { AD: '#be123c', LLD: '#4f46e5', MOHWB: '#0d9488' }
export const TIME_COLOR = { baseline: '#64748b', 'T1-4W': '#0891b2', 'T1-E': '#4f46e5' }

/** Excel 的 Time 欄 → 標準時間點；補測、換腕動儀等其他標記回傳 null（保留但不納入分析） */
export function stdTime(s) {
  const t = String(s ?? '').trim().toLowerCase().replace(/[\s_]+/g, '')
  if (/^(baseline|base|bl|t0)$/.test(t)) return 'baseline'
  if (/^(t1-?4w|4w)$/.test(t)) return 'T1-4W'
  if (/^(t1-?e|end)$/.test(t)) return 'T1-E'
  return null
}

export const SCALES = {
  psqi: { id: 'psqi', name: 'PSQI', full: '匹茲堡睡眠品質量表（PSQI）', re: /PSQI/i },
  npiq: { id: 'npiq', name: 'NPI-Q', full: '神經精神量表問卷版（NPI-Q）', re: /NPI/i },
  hamd: { id: 'hamd', name: 'HAMD', full: '漢氏憂鬱量表（HAMD）', re: /HAM/i }
}

/** 欄名正規化：小寫、只留英數（'Use of sleep medication' → 'useofsleepmedication'、'moto_burden' → 'motoburden'） */
export const canon = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const pick = (cv, k) => (cv && Number.isFinite(cv[k]) ? cv[k] : null)
const sumOf = (cv, keys) => {
  const v = keys.map((k) => pick(cv, k))
  return v.every((x) => x != null) ? v.reduce((s, x) => s + x, 0) : null
}

// ---------------- PSQI ----------------
const PSQI_COMP = [
  ['sleepquality', '主觀睡眠品質', 'Sleep quality', '自覺睡眠品質越差', '自覺睡眠品質越好'],
  ['sleeplatency', '入睡時間', 'Sleep latency', '越難入睡、入睡所需時間越長', '越容易入睡'],
  ['sleepduration', '睡眠時數', 'Sleep duration', '睡眠時數越短', '睡眠時數越足夠'],
  ['sleepefficiency', '睡眠效率', 'Sleep efficiency', '躺在床上卻沒睡著的時間越多', '在床上的時間多半都在睡覺'],
  ['sleepdisturbance', '睡眠干擾', 'Sleep disturbance', '夜間越常被干擾而醒來', '夜間較少被干擾'],
  ['useofsleepmedication', '安眠藥使用', 'Use of sleep medication', '越常使用安眠藥', '較少使用安眠藥'],
  ['daytimedysfunction', '日間功能障礙', 'Daytime dysfunction', '白天越疲倦、越提不起勁', '白天精神與活力越好']
]
export const PSQI_TOTAL = { key: 'psqiscore', label: 'PSQI 總分', en: 'PSQI global', max: 21, hi: '睡眠品質越差', lo: '睡眠品質越好', get: (cv) => pick(cv, 'psqiscore') }
export const PSQI_VARS = [
  PSQI_TOTAL,
  ...PSQI_COMP.map(([key, label, en, hi, lo]) => ({ key, label, en, max: 3, hi, lo, get: (cv) => pick(cv, key) }))
]
/** PSQI > 5 = 睡眠品質不良（Buysse et al., 1989） */
export const PSQI_CUT = 5

// ---------------- NPI-Q ----------------
const NPI_DOMAINS = [
  ['delusion', '妄想'], ['hallucination', '幻覺'], ['agitation', '激動／攻擊'], ['depression', '憂鬱／情緒低落'],
  ['anxiety', '焦慮'], ['euphoria', '欣快'], ['apathy', '冷漠'], ['disinhibition', '去抑制'],
  ['irritability', '易怒'], ['motor', '異常動作行為'], ['night', '夜間行為'], ['appetite', '食慾／飲食改變']
]
const sevKey = (d) => `${d}severity`
const burKeys = (d) => [`${d}burden`, ...(d === 'motor' ? ['motoburden'] : [])]
const burOf = (cv, d) => burKeys(d).map((k) => pick(cv, k)).find((v) => v != null) ?? null
/** 症狀有無：嚴重度 > 0（或 Excel 的有無欄為 1） */
const presOf = (cv, d, i) => {
  const s = pick(cv, sevKey(d))
  if (s != null) return s > 0 ? 1 : 0
  const p = pick(cv, `${i + 1}${d}`)
  return p == null ? null : p > 0 ? 1 : 0
}
export const NPI_DOMAIN_VARS = NPI_DOMAINS.map(([d, label], i) => ({
  key: d, label, en: d, max: 3, hi: `${label}症狀越嚴重`, lo: `${label}症狀越輕微`,
  get: (cv) => pick(cv, sevKey(d)), burden: (cv) => burOf(cv, d), present: (cv) => presOf(cv, d, i)
}))
export const NPI_SEV = { key: 'severitytotal', label: 'NPI-Q 嚴重度總分', en: 'Severity total', max: 36, hi: '精神行為症狀越嚴重', lo: '精神行為症狀越輕微', get: (cv) => pick(cv, 'severitytotal') }
export const NPI_BUR = { key: 'burdentotal', label: 'NPI-Q 照顧者負擔總分', en: 'Caregiver distress total', max: 60, hi: '照顧者的困擾越大', lo: '照顧者的困擾越小', get: (cv) => pick(cv, 'burdentotal') }
/** NPI 次症候群（European Alzheimer's Disease Consortium；Aalten et al., 2007），以各領域嚴重度加總 */
const NPI_SUB = [
  ['hyper', '過動', 'Hyperactivity', ['agitation', 'euphoria', 'disinhibition', 'irritability', 'motor'], '激動、易怒、去抑制等過動症狀越多'],
  ['psych', '精神病性', 'Psychosis', ['delusion', 'hallucination', 'night'], '妄想、幻覺與夜間行為問題越多'],
  ['affect', '情感', 'Affective', ['depression', 'anxiety'], '憂鬱與焦慮越明顯'],
  ['apathy', '冷漠', 'Apathy', ['apathy', 'appetite'], '冷漠與食慾改變越明顯']
]
export const NPI_SUB_VARS = NPI_SUB.map(([key, label, en, ds, hi]) => ({
  key: `sub_${key}`, label: `${label}次症候群`, en, max: ds.length * 3, hi, lo: `${label}症狀越少`, items: ds,
  get: (cv) => sumOf(cv, ds.map(sevKey))
}))

// ---------------- HAMD ----------------
const HAMD_ITEMS = [
  '憂鬱情緒', '罪惡感', '自殺意念', '入睡困難', '睡眠中斷', '早醒', '工作與活動', '精神運動遲滯', '精神運動激動', '精神性焦慮', '身體性焦慮',
  '腸胃症狀', '一般身體症狀', '性功能症狀', '慮病', '體重減輕', '病識感', '日夜變化', '失自我／失現實感', '妄想症狀', '強迫症狀'
]
/** HAMD 欄名 '12. Somatic Symptoms-Gastrointestinal' → 第 12 題 */
const itemNo = (c) => Number(String(c).match(/^(\d+)[a-z]/)?.[1] || 0)
export const HAMD_ITEM_VARS = HAMD_ITEMS.map((label, i) => ({
  key: `item${i + 1}`, no: i + 1, label: `${i + 1}. ${label}`, short: label, hi: `${label}越明顯`, lo: `${label}越輕微`,
  get: (cv) => (cv ? cv.__items?.[i + 1] ?? null : null)
}))
export const HAMD_TOTAL = { key: 'total', label: 'HAMD 總分', en: 'HAMD total', hi: '憂鬱症狀越嚴重', lo: '憂鬱症狀越輕微', get: (cv) => pick(cv, 'total') }
/** HAMD-21 六因素（ECDEU；Guy, 1976） */
const HAMD_FACTORS = [
  ['anx', '焦慮／身體化', 'Anxiety/somatization', [10, 11, 12, 13, 15, 17], '焦慮與身體不適越多'],
  ['wt', '體重', 'Weight', [16], '體重減輕越明顯'],
  ['cog', '認知障礙', 'Cognitive disturbance', [2, 3, 9, 19, 20, 21], '罪惡感、自殺意念等認知症狀越多'],
  ['diu', '日夜變化', 'Diurnal variation', [18], '症狀的日夜變化越明顯'],
  ['ret', '遲滯', 'Retardation', [1, 7, 8, 14], '情緒低落、活動減少與遲滯越明顯'],
  ['slp', '睡眠障礙', 'Sleep disturbance', [4, 5, 6], '失眠越嚴重']
]
export const HAMD_FACTOR_VARS = HAMD_FACTORS.map(([key, label, en, items, hi]) => ({
  key: `f_${key}`, label, en, items, hi, lo: `${label}症狀越少`,
  get: (cv) => {
    const v = items.map((n) => cv?.__items?.[n])
    return v.every((x) => Number.isFinite(x)) ? v.reduce((s, x) => s + x, 0) : null
  }
}))
/** HAMD 嚴重度分級（Zimmerman et al., 2013） */
export const HAMD_LEVELS = [
  { key: 'none', label: '無憂鬱（0–7）', color: '#10b981', test: (v) => v <= 7 },
  { key: 'mild', label: '輕度（8–16）', color: '#f59e0b', test: (v) => v >= 8 && v <= 16 },
  { key: 'mod', label: '中度（17–23）', color: '#ea580c', test: (v) => v >= 17 && v <= 23 },
  { key: 'sev', label: '重度（≥ 24）', color: '#be123c', test: (v) => v >= 24 }
]

// ---------------- 解析 Excel ----------------
const ID_RE = /^[A-Z]{2,}\d{2,}[A-Z]?$/
function num(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v).replace(/,/g, '').trim()
  return /^[-+]?\d*\.?\d+$/.test(s) ? Number(s) : null
}
/** 日期 → 1970 起的天數（Excel 序號或 20240115、2024/01/15 等文字）；只用來算距 baseline 幾天，不保存日期 */
function dayOf(v) {
  if (typeof v === 'number' && v > 20000 && v < 80000) return Math.round(v - 25569)
  const m = String(v ?? '').trim().match(/^(\d{4})[-/.]?(\d{1,2})[-/.]?(\d{1,2})/)
  if (!m) return null
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3])
  return Number.isFinite(t) ? Math.round(t / 86400000) : null
}
const NOTE_COL = /備註|note|remark|comment|姓名|name|性別|sex|gender|生日|birth|身分證|電話|phone|地址/i

/**
 * 解析量表 Excel：每個工作表名稱需含 PSQI／NPI／HAMD（前綴 AD-、LLD- 代表組別），第一列為欄名，需有 ID（或 No.）與 Time 欄。
 * 編號只寫在每位受試者的第一列也可以（往下沿用）。
 * 回傳 { sheets: [{ name, scale, group, cols: [欄名], rows: [{ id, time, day, v: { 欄名: 分數 } }] }] }
 */
export function parseScaleWorkbook(XLSX, wb) {
  const sheets = []
  for (const name of wb.SheetNames) {
    const scale = Object.values(SCALES).find((s) => s.re.test(name))
    if (!scale) continue
    const a = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true })
    const hi = a.slice(0, 6).findIndex((r) => (r || []).some((c) => /^time$/i.test(String(c ?? '').trim())))
    if (hi < 0) continue
    const head = a[hi].map((c) => (c == null ? '' : String(c).trim()))
    const idCol = head.findIndex((h) => /^(no\.?|id|編號|受試者編號)$/i.test(h))
    const tCol = head.findIndex((h) => /^time$/i.test(h))
    const dCol = head.findIndex((h) => /^(date|日期)$/i.test(h))
    const ddCol = head.findIndex((h) => /^距\s*baseline|^days?$/i.test(h)) // 本系統下載的檔案：直接是距 baseline 天數
    if (idCol < 0) continue
    const body = a.slice(hi + 1)
    const skip = new Set([idCol, tCol, dCol, ddCol])
    const cols = head.map((h, j) => ({ h, j })).filter(({ h, j }) => h && !skip.has(j) && !NOTE_COL.test(h) && body.some((r) => num(r?.[j]) != null))
    let cur = null
    const tmp = []
    for (const r of body) {
      if (!r) continue
      const idv = String(r[idCol] ?? '').trim().toUpperCase().replace(/\s+/g, '')
      if (ID_RE.test(idv)) cur = idv
      const time = String(r[tCol] ?? '').trim()
      if (!cur || !time) continue
      const v = {}
      cols.forEach(({ h, j }) => { const x = num(r[j]); if (x != null) v[h] = x })
      tmp.push({ id: cur, time, d: dCol >= 0 ? dayOf(r[dCol]) : null, dd: ddCol >= 0 ? num(r[ddCol]) : null, v })
    }
    // 距 baseline 的天數（以該受試者的 baseline 日期為 0；沒有 baseline 日期就用最早的日期）
    const base = {}
    for (const r of tmp) if (r.d != null && base[r.id] == null && stdTime(r.time) === 'baseline') base[r.id] = r.d
    for (const r of tmp) if (r.d != null && (base[r.id] == null || (!tmp.some((x) => x.id === r.id && x.d != null && stdTime(x.time) === 'baseline') && r.d < base[r.id]))) base[r.id] = r.d
    const rows = tmp.map(({ id, time, d, dd, v }) => ({ id, time, day: d != null && base[id] != null ? d - base[id] : dd, v }))
    const group = (name.match(/^(AD|LLD|MOHWB)/i)?.[1] || rows[0]?.id.match(/^[A-Z]+/)?.[0] || '').toUpperCase()
    sheets.push({ name, scale: scale.id, group, cols: cols.map((c) => c.h), rows })
  }
  if (!sheets.length) throw new Error('找不到量表工作表：工作表名稱需含 PSQI、NPI 或 HAMD，且第一列需有 ID（或 No.）與 Time 欄')
  return { sheets }
}

/** PSQI 第 1、3 題（上床、起床時間）在 Excel 是時間格式（一天的比例） */
export const isTimeCol = (sheet, col) => sheet?.scale === 'psqi' && /^[13]$/.test(String(col).trim())

/** 產生可再上傳的量表 Excel（每列都寫編號；只有編號、時間點、距 baseline 天數與分數） */
export function buildScaleWorkbook(XLSX, data) {
  const wb = XLSX.utils.book_new()
  for (const s of data.sheets) {
    const aoa = [['ID', 'Time', '距 baseline 天數', ...s.cols], ...s.rows.map((r) => [r.id, r.time, r.day ?? '', ...s.cols.map((c) => r.v[c] ?? '')])]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    s.cols.forEach((c, j) => {
      if (!isTimeCol(s, c)) return
      for (let i = 1; i < aoa.length; i++) {
        const cell = ws[XLSX.utils.encode_cell({ r: i, c: j + 3 })]
        if (cell && typeof cell.v === 'number' && cell.v < 1) cell.z = 'hh:mm'
      }
    })
    ws['!cols'] = aoa[0].map((h, i) => ({ wch: i < 3 ? 12 : Math.min(28, Math.max(8, String(h).length + 2)) }))
    ws['!freeze'] = { xSplit: 2, ySplit: 1 }
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31))
  }
  return wb
}

// ---------------- 整理成分析用的資料 ----------------
/** 一筆紀錄 → 正規化欄名的數值物件（HAMD 另外整理題號 __items） */
export function cvOf(row) {
  const cv = { __items: {} }
  for (const [k, x] of Object.entries(row.v)) {
    const c = canon(k)
    cv[c] = x
    const n = itemNo(c)
    if (n) cv.__items[n] = x
  }
  return cv
}

/**
 * 每位受試者在各標準時間點的分數（同一時間點有多筆時取第一筆「有總分」的紀錄）
 * total: (cv) => 總分；只有有總分的紀錄算「有評估」
 * 回傳 { subjects: [{ id, t: { baseline: cv, … }, day: { … } }], extra: { 非標準標記: 筆數 }, dup: [編號], empty: 筆數 }
 */
export function seriesOf(sheet, total) {
  const by = new Map()
  const extra = {}
  const dup = new Set()
  let empty = 0
  for (const r of sheet?.rows || []) {
    const t = stdTime(r.time)
    if (!by.has(r.id)) by.set(r.id, { id: r.id, t: {}, day: {} })
    const s = by.get(r.id)
    if (!t) { extra[r.time] = (extra[r.time] || 0) + 1; continue }
    const cv = cvOf(r)
    if (total(cv) == null) { empty++; continue }
    if (s.t[t]) { dup.add(r.id); continue }
    s.t[t] = cv
    s.day[t] = r.day
  }
  const subjects = [...by.values()].filter((s) => Object.keys(s.t).length).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
  return { subjects, extra, dup: [...dup], empty, noData: [...by.values()].filter((s) => !Object.keys(s.t).length).map((s) => s.id) }
}

/** 數值摘要 */
export function describe(vals) {
  const v = vals.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b)
  const n = v.length
  if (!n) return { n: 0 }
  const q = (p) => { const pos = (n - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos); return v[lo] + (v[hi] - v[lo]) * (pos - lo) }
  const mean = v.reduce((s, x) => s + x, 0) / n
  const sd = n > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : null
  return { n, mean, sd, se: sd != null ? sd / Math.sqrt(n) : null, median: q(0.5), q1: q(0.25), q3: q(0.75), min: v[0], max: v[n - 1] }
}

// 固定種子的亂數（bootstrap 每次結果相同）
function rng(seed = 20240101) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pctl = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]
const B = 2000
const mwR = (a, b) => { const t = mannWhitney(a, b); return t ? (2 * t.U) / (a.length * b.length) - 1 : null }

/** 兩組比較（獨立樣本）：Mann–Whitney U、rank-biserial r（> 0 代表 a 較高）與 percentile bootstrap 95% CI */
export function compareIndep(vars, aCvs, bCvs) {
  const out = vars.map((v) => {
    const a = aCvs.map(v.get).filter((x) => x != null)
    const b = bCvs.map(v.get).filter((x) => x != null)
    const t = a.length >= 3 && b.length >= 3 ? mannWhitney(a, b) : null
    const r = t ? (2 * t.U) / (a.length * b.length) - 1 : null
    let lo = null, hi = null
    if (t) {
      const rnd = rng()
      const bs = []
      for (let i = 0; i < B; i++) {
        const ra = a.map(() => a[Math.floor(rnd() * a.length)])
        const rb = b.map(() => b[Math.floor(rnd() * b.length)])
        const x = mwR(ra, rb)
        if (x != null) bs.push(x)
      }
      bs.sort((x, y) => x - y)
      lo = pctl(bs, 0.025); hi = pctl(bs, 0.975)
    }
    return { key: v.key, label: v.label, v, a: describe(a), b: describe(b), U: t?.U ?? null, p: t?.p ?? null, r, lo, hi, q: null }
  })
  addQ(out)
  return out
}

/** 前後測比較（配對）：Wilcoxon 符號等級、配對 rank-biserial r（> 0 代表第 2 次較高）＋ bootstrap 95% CI、平均變化 */
export function comparePaired(vars, pairsCv) {
  const out = vars.map((v) => {
    const pr = pairsCv.map(([x, y, id]) => [v.get(x), v.get(y), id]).filter(([x, y]) => x != null && y != null)
    const t = pr.length >= 3 ? wilcoxonSigned(pr) : null
    let lo = null, hi = null
    if (t && t.nz) {
      const rnd = rng()
      const bs = []
      for (let i = 0; i < B; i++) {
        const w = wilcoxonSigned(pr.map(() => pr[Math.floor(rnd() * pr.length)]))
        if (w && w.nz) bs.push(w.r)
      }
      bs.sort((x, y) => x - y)
      if (bs.length) { lo = pctl(bs, 0.025); hi = pctl(bs, 0.975) }
    } else if (t) { lo = 0; hi = 0 }
    const d = describe(pr.map(([x, y]) => y - x))
    return {
      key: v.key, label: v.label, v, n: pr.length, pairs: pr.map(([first, second, id]) => ({ id, first, second })),
      a: describe(pr.map((p) => p[0])), b: describe(pr.map((p) => p[1])), diff: d,
      up: pr.filter(([x, y]) => y > x).length, down: pr.filter(([x, y]) => y < x).length,
      V: t?.V ?? null, p: t?.p ?? null, r: t?.r ?? null, lo, hi, q: null
    }
  })
  addQ(out)
  return out
}

function addQ(out) {
  const idx = out.map((r, i) => (r.p != null ? i : -1)).filter((i) => i >= 0)
  const qs = bh(idx.map((i) => out[i].p))
  idx.forEach((i, k) => { out[i].q = qs[k] })
}

/** 資料檢查：總分與分項加總不一致的紀錄 */
export function checkTotals(sheet) {
  if (!sheet) return []
  const out = []
  for (const r of sheet.rows) {
    const cv = cvOf(r)
    if (sheet.scale === 'psqi') {
      const t = pick(cv, 'psqiscore'), s = sumOf(cv, PSQI_COMP.map((c) => c[0]))
      if (t != null && s != null && t !== s) out.push({ id: r.id, time: r.time, what: 'PSQI 總分', excel: t, calc: s })
    } else if (sheet.scale === 'npiq') {
      const t = pick(cv, 'severitytotal'), s = sumOf(cv, NPI_DOMAINS.map(([d]) => sevKey(d)))
      if (t != null && s != null && t !== s) out.push({ id: r.id, time: r.time, what: '嚴重度總分', excel: t, calc: s })
      const tb = pick(cv, 'burdentotal')
      const bs = NPI_DOMAINS.map(([d]) => burOf(cv, d))
      const sb = bs.every((x) => x != null) ? bs.reduce((a, b) => a + b, 0) : null
      if (tb != null && sb != null && tb !== sb) out.push({ id: r.id, time: r.time, what: '負擔總分', excel: tb, calc: sb })
    } else if (sheet.scale === 'hamd') {
      const t = pick(cv, 'total')
      const items = Array.from({ length: 21 }, (_, i) => cv.__items[i + 1])
      if (t == null || !items.every(Number.isFinite)) continue
      const s21 = items.reduce((a, b) => a + b, 0), s17 = items.slice(0, 17).reduce((a, b) => a + b, 0)
      if (t !== s21 && t !== s17) out.push({ id: r.id, time: r.time, what: 'HAMD 總分', excel: t, calc: s21, calc17: s17 })
    }
  }
  return out
}

/** HAMD 總分是 21 題或前 17 題的加總（依多數紀錄判斷） */
export function hamdItemsInTotal(sheet) {
  let n21 = 0, n17 = 0
  for (const r of sheet?.rows || []) {
    const cv = cvOf(r)
    const t = pick(cv, 'total')
    const items = Array.from({ length: 21 }, (_, i) => cv.__items[i + 1])
    if (t == null || !items.every(Number.isFinite)) continue
    if (t === items.reduce((a, b) => a + b, 0)) n21++
    if (t === items.slice(0, 17).reduce((a, b) => a + b, 0)) n17++
  }
  return n17 > n21 ? 17 : 21
}
