// 手錶（GGIR）分析結果：指標定義、Excel 解析、描述性統計
// 不依賴 Vue / Vite，瀏覽器與 Node 都能用

/**
 * 要呈現的指標。aliases 是 Excel 表頭可能的寫法（比對時忽略大小寫與空白）。
 * 要新增指標，在這裡加一行即可。
 */
export const METRICS = [
  { key: 'SPT', label: 'SPT', unit: '小時', digits: 2, aliases: ['SPT', 'SptDuration'] },
  { key: 'Sleep_in_SPT', label: 'Sleep in SPT', unit: '小時', digits: 2, aliases: ['Sleep_in_SPT', 'SleepinSPT', 'SleepDurationInSpt'] },
  { key: 'SE', label: 'SE', unit: '%', digits: 1, aliases: ['SE', 'SleepEfficiency'] },
  { key: 'WASO', label: 'WASO', unit: '小時', digits: 2, aliases: ['WASO'] },
  { key: 'SRI', label: 'SRI', unit: '', digits: 1, aliases: ['SRI', 'SleepRegularityIndex'] },
  { key: 'ENMO', label: 'ENMO', unit: 'mg', digits: 1, aliases: ['ENMO', 'ENMO_fullRecordingMean'] },
  { key: 'M5', label: 'M5', unit: 'mg', digits: 1, aliases: ['M5', 'M5VALUE'] },
  { key: 'L5', label: 'L5', unit: 'mg', digits: 1, aliases: ['L5', 'L5VALUE'] },
  { key: 'IS', label: 'IS', unit: '', digits: 3, aliases: ['IS', 'IS_interdailystability'] },
  { key: 'IV', label: 'IV', unit: '', digits: 3, aliases: ['IV', 'IV_intradailyvariability'] },
  { key: 'LUX_MEAN_1000', label: 'Mean >1000 lux', unit: '分鐘', digits: 1, aliases: ['Mean>1000lux(min)', 'Mean>1000lux', 'Mean>1000'] },
  { key: 'LUX_MEAN_2500', label: 'Mean >2500 lux', unit: '分鐘', digits: 1, aliases: ['Mean>2500lux(min)', 'Mean>2500lux', 'Mean>2500'] },
  { key: 'LUX_MAX_1000', label: 'Max >1000 lux', unit: '分鐘', digits: 1, aliases: ['Max>1000lux(min)', 'Max>1000lux', 'Max>1000'] },
  { key: 'LUX_MAX_2500', label: 'Max >2500 lux', unit: '分鐘', digits: 1, aliases: ['Max>2500lux(min)', 'Max>2500lux', 'Max>2500'] },
  { key: 'MVPA_E1M', label: 'MVPA_E1M', unit: '分鐘', digits: 1, aliases: ['MVPA_E1M'] },
  { key: 'MVPA_E5M', label: 'MVPA_E5M', unit: '分鐘', digits: 1, aliases: ['MVPA_E5M'] },
  { key: 'MVPA_E10M', label: 'MVPA_E10M', unit: '分鐘', digits: 1, aliases: ['MVPA_E10M'] }
]

const norm = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase()

/** 數字：接受 12.3、"12.3"、"29.6%"、"5.4 小時/夜"；空白、N/A 回傳 null */
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const m = String(v ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/)
  return m ? Number(m[0]) : null
}

const pad2 = (n) => String(n).padStart(2, '0')

/** 量測時間 → 開始日期 'YYYY-MM-DD'。接受 "2026/04/24 ~ 2026/05/20"、Excel 日期、Date */
export function parseStartDate(v) {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    // Excel 序號日期
    const d = new Date(Math.round((v - 25569) * 86400000))
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
  }
  const m = String(v ?? '').match(/(\d{2,4})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{1,2})/)
  if (!m) return null
  let y = Number(m[1])
  if (y < 1000) y += 1911 // 民國年
  return `${y}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`
}

/** 量測天數：「2026/04/24 ~ 2026/05/20」→ 27；算不出來回傳 null */
export function parseDays(v) {
  const parts = String(v ?? '').split('~')
  if (parts.length < 2) return null
  const a = parseStartDate(parts[0])
  const b = parseStartDate(parts[1])
  if (!a || !b) return null
  return Math.round((new Date(b) - new Date(a)) / 864e5) + 1
}

/** 編號尾碼：PBMLLD001 → 第 1 次、PBMLLD001A → 第 2 次、…B → 第 3 次 */
export function visitOf(code) {
  const m = String(code || '').trim().match(/\d([A-Za-z])$/)
  return m ? m[1].toUpperCase().charCodeAt(0) - 63 : 1 // A=2, B=3
}

/** 配戴率欄位可能的表頭寫法 */
const WEAR_ALIASES = ['配戴率(%)', '配戴率', '配戴率%', 'wear(%)', 'wear', 'wearrate', 'weartime(%)', 'wear_time_pct']

/** 配戴率（%）：0–100 的數字；N/A、空白、超出範圍回傳 null */
export function toWear(v) {
  const n = toNumber(v)
  return n == null || n < 0 || n > 100 ? null : n
}

/** 配戴率缺失的原因（依 Excel 配戴率欄位的原始內容） */
export function wearMissReason(r) {
  if (!('wearRaw' in r)) return 'Excel 的配戴率欄位沒有有效數值（N/A、空白或不是 0–100 的數字）'
  const raw = r.wearRaw
  if (raw === '') return 'Excel 的配戴率欄位是空白'
  if (/^n\/?a$/i.test(raw)) return 'Excel 的配戴率欄位填 N/A'
  const n = Number(raw.replace(/%$/, ''))
  if (Number.isFinite(n)) return `Excel 的配戴率是 ${raw}，不在 0–100 之間，視為無效`
  return `Excel 的配戴率欄位填「${raw}」，不是數字`
}

/**
 * 解析 Excel：每個工作表是一個資料集（例如 LLD、MOHWB）。
 * 只保留統計需要的欄位（編號、量測日期、指標值、配戴率），不保存姓名。
 * 回傳 { datasets: [{ name, rows, found: [metric keys], hasWear, missing: [...] }], skipped: [工作表名稱] }
 */
export function parseWatchWorkbook(XLSX, data) {
  const wb = XLSX.read(data, { cellDates: true })
  const datasets = []
  const skipped = []

  for (const sheet of wb.SheetNames) {
    const table = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '', raw: true })
    // 表頭：前 5 列中第一個含「編號」或任一指標名稱的列
    let headerRow = -1
    for (let i = 0; i < Math.min(5, table.length); i++) {
      const cells = table[i].map(norm)
      if (cells.some((c) => c === '編號' || c === 'id' || c === 'subject') || METRICS.some((m) => m.aliases.some((a) => cells.includes(norm(a))))) {
        headerRow = i
        break
      }
    }
    if (headerRow < 0) { skipped.push(sheet); continue }

    const header = table[headerRow].map(norm)
    const colOf = (aliases) => header.findIndex((h) => aliases.some((a) => h === norm(a)))
    const codeCol = colOf(['編號', 'ID', 'subject', 'filename'])
    const dateCol = colOf(['量測時間', '量測日期', 'calendar_date', 'date', 'start_time'])
    const noteCol = colOf(['備註', 'note'])
    const wearCol = colOf(WEAR_ALIASES)
    const metricCols = METRICS.map((m) => ({ key: m.key, col: colOf(m.aliases) })).filter((m) => m.col >= 0)
    if (!metricCols.length) { skipped.push(sheet); continue }

    const rows = []
    for (const r of table.slice(headerRow + 1)) {
      const code = codeCol >= 0 ? String(r[codeCol] ?? '').trim() : ''
      const values = {}
      let any = false
      for (const { key, col } of metricCols) {
        const v = toNumber(r[col])
        values[key] = v
        if (v != null) any = true
      }
      if (!code && !any) continue
      const wear = wearCol >= 0 ? toWear(r[wearCol]) : null
      rows.push({
        code,
        visit: visitOf(code),
        start: dateCol >= 0 ? parseStartDate(r[dateCol]) : null,
        days: dateCol >= 0 ? parseDays(r[dateCol]) : null,
        note: noteCol >= 0 ? String(r[noteCol] ?? '').trim() : '',
        wear,
        // 沒有可用的配戴率時，保留配戴率欄位的原始內容（例如 N/A、空白），用來說明缺失原因
        ...(wearCol >= 0 && wear == null ? { wearRaw: String(r[wearCol] ?? '').trim().slice(0, 30) } : {}),
        values
      })
    }
    const found = metricCols.map((m) => m.key)
    datasets.push({ name: sheet.trim(), rows, found, hasWear: wearCol >= 0, missing: METRICS.map((m) => m.key).filter((k) => !found.includes(k)) })
  }
  return { datasets, skipped }
}

// ---------- 每位受試者的量測 ----------

/** 受試者編號（去掉 A / B 尾碼）：PBMLLD001A → PBMLLD001 */
export const subjectOf = (code) => String(code || '').trim().replace(/(\d)[A-Za-z]$/, '$1')

/**
 * 跨資料來源比對受試者用的鍵：忽略 PBM 前綴、A/B 尾碼與編號前面的 0
 * PBMLLD001A → LLD1、AD034 → AD34、PBMAD34 → AD34、MOHWB02 → MOHWB2
 */
export function subjectKey(code) {
  const c = String(code || '').trim().toUpperCase().replace(/\s+/g, '')
  const m = c.match(/(LLD|MOHWB|AD)\D*?0*(\d+)[A-Z]?$/)
  return m ? m[1] + Number(m[2]) : c
}

/**
 * 每位受試者只取「最好的一次」量測：
 * 1. 有數值的指標最多（缺值最少）  2. 量測天數較長  3. 較早的一次
 * 完全沒有數值的量測不列入（例如退出、沒資料）。
 */
export function bestPerSubject(rows) {
  const filled = (r) => Object.values(r.values).filter((v) => v != null).length
  const by = new Map()
  for (const r of rows) {
    if (!filled(r)) continue
    const id = subjectOf(r.code) || `__row${by.size}`
    const cur = by.get(id)
    if (
      !cur ||
      filled(r) > filled(cur) ||
      (filled(r) === filled(cur) && (r.days ?? 0) > (cur.days ?? 0)) ||
      (filled(r) === filled(cur) && (r.days ?? 0) === (cur.days ?? 0) && r.visit < cur.visit)
    ) by.set(id, r)
  }
  return [...by.values()]
}

/**
 * 前後測配對：同一受試者的第 1 次與第 2 次量測，兩次在該指標都有數值才算一對。
 * 回傳 [{ id, first, second }]
 */
export function pairsOf(rows, key) {
  const by = new Map()
  for (const r of rows) {
    const id = subjectOf(r.code)
    if (!id) continue
    if (!by.has(id)) by.set(id, {})
    by.get(id)[r.visit] = r.values[key]
  }
  return [...by.entries()]
    .filter(([, v]) => v[1] != null && v[2] != null)
    .map(([id, v]) => ({ id, first: v[1], second: v[2] }))
}

// ---------- 描述性統計 ----------

function quantile(sorted, p) {
  if (!sorted.length) return null
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

/** n、平均、標準差（樣本）、中位數、Q1、Q3、最小、最大 */
export function describe(values) {
  const xs = values.filter((v) => v != null && Number.isFinite(v)).sort((a, b) => a - b)
  const n = xs.length
  if (!n) return { n: 0, mean: null, sd: null, median: null, q1: null, q3: null, min: null, max: null }
  const mean = xs.reduce((s, v) => s + v, 0) / n
  const sd = n > 1 ? Math.sqrt(xs.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : null
  return { n, mean, sd, median: quantile(xs, 0.5), q1: quantile(xs, 0.25), q3: quantile(xs, 0.75), min: xs[0], max: xs[n - 1] }
}

/** 'YYYY-MM-DD' → 該日 / 該週週一 / 該月 1 日 的時間戳（本地時區） */
export function bucketOf(iso, unit) {
  const [y, m, d] = iso.split('-').map(Number)
  if (unit === 'month') return new Date(y, m - 1, 1).getTime()
  const date = new Date(y, m - 1, d)
  if (unit === 'week') date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return date.getTime()
}

/** 依量測開始日期分組，回傳 [{ t, mean, sd, n }]，依時間排序；沒有日期的列略過 */
export function trendOf(rows, key, unit) {
  const groups = new Map()
  for (const r of rows) {
    const v = r.values[key]
    if (v == null || !r.start) continue
    const t = bucketOf(r.start, unit)
    if (!groups.has(t)) groups.set(t, [])
    groups.get(t).push(v)
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, vs]) => {
      const s = describe(vs)
      return { t, mean: s.mean, sd: s.sd, n: s.n }
    })
}
