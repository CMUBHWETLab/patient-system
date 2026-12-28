// 受試者分析（深耕格式 Excel）：讀取 ICOPE、APOE、血液生物標記 → 統計分析
// 只保留編號與數值，不讀取、不保存姓名等可識別個資；原始檔案不保存
import { spearman } from './corr.js'
import { bh, mannWhitney } from './nonparam.js'

/** ICOPE 六大領域（Excel 欄名 → 中文） */
export const ICOPE_DOMAINS = [
  ['Cognition', '認知'],
  ['Mobility', '行動'],
  ['Nutrition', '營養'],
  ['Vision', '視力'],
  ['Hearing', '聽力'],
  ['Emotion', '情緒']
]

/** 生物標記的白話意義（hi＝數值越高代表什麼）；key 為欄名去掉符號的小寫 */
const BM_INFO = {
  ptau217: { label: 'pTau217', hi: '阿茲海默症相關的 tau 病理越可能存在', lo: 'tau 病理越不明顯' },
  ptau181: { label: 'pTau181', hi: '阿茲海默症相關的 tau 磷酸化越多', lo: 'tau 磷酸化越少' },
  totaltau: { label: 'Total tau', hi: '神經元受損越多', lo: '神經元受損越少' },
  ab140: { label: 'Aβ40', hi: '類澱粉蛋白 Aβ40 越多', lo: '類澱粉蛋白 Aβ40 越少' },
  ab142: { label: 'Aβ42', hi: '血中 Aβ42 越多', lo: '血中 Aβ42 越少（偏低通常代表腦內類澱粉沉積較多）' },
  ab4240ratio: { label: 'Aβ42/40', hi: '類澱粉沉積風險越低', lo: '類澱粉沉積風險越高' },
  nfl: { label: 'NfL', hi: '神經軸突受損越多', lo: '神經軸突受損越少' },
  gfap: { label: 'GFAP', hi: '星狀膠細胞活化（神經發炎）越明顯', lo: '神經發炎越不明顯' },
  fgf21: { label: 'FGF-21', hi: '代謝／粒線體壓力越大', lo: '代謝壓力越小' },
  klk6: { label: 'KLK-6', hi: '神經退化相關的蛋白酶活性越高', lo: '神經退化相關的蛋白酶活性越低' },
  ncam1: { label: 'NCAM-1', hi: '突觸重塑相關的神經黏附分子越多', lo: '突觸重塑相關的神經黏附分子越少' },
  nrgn: { label: 'NRGN', hi: '突觸受損的訊號越多', lo: '突觸受損的訊號越少' },
  tdp43: { label: 'TDP-43', hi: 'TDP-43 蛋白病變相關訊號越多', lo: 'TDP-43 蛋白病變相關訊號越少' }
}

const normKey = (s) => String(s ?? '').replace(/\(.*?\)/g, '').replace(/β/g, 'b').toLowerCase().replace(/[^a-z0-9]/g, '')
export const bmInfo = (key) => BM_INFO[key] || null

/** 由其中一個生物標記衍生出來的比值（相關係數本來就高，挑重點相關時略過） */
const DERIVED = { ab4240ratio: ['ab140', 'ab142'] }
export const isTrivialPair = (a, b) => (DERIVED[a] || []).includes(b) || (DERIVED[b] || []).includes(a)

const ID_RE = /^[A-Za-z]+[-_ ]?\d+[A-Za-z]?$/
const SKIP_COL = /^(id|time|blood_?status|apoe.*|name|姓名|性別|sex|gender|age|年齡|birth.*|生日|.*身分證.*)$/i

function num(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v).replace(/,/g, '').trim()
  if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null
  return Number(s)
}

/** APOE 基因型 → 標準寫法 ε3/ε4；讀不到回傳 null */
export function normGenotype(v) {
  const d = String(v ?? '').match(/[234]/g)
  if (!d || d.length !== 2) return null
  const [a, b] = d.map(Number).sort()
  return `ε${a}/ε${b}`
}
/** ε4 carrier 優先（ε2/ε4 算 ε4 carrier）、其次 ε2 carrier、ε3/ε3 */
export function apoeGroup(g) {
  if (!g) return null
  if (g.includes('4')) return 'ε4 carrier'
  if (g.includes('2')) return 'ε2 carrier'
  return 'ε3/ε3'
}
export const APOE_GROUPS = ['ε2 carrier', 'ε3/ε3', 'ε4 carrier']

const rows = (XLSX, ws) => XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true })
const findCol = (head, re) => head.findIndex((h) => re.test(String(h ?? '').trim()))

/**
 * 解析深耕格式 Excel（工作表名稱含 ICOPE／APOE／Biomarker，可有 P1、P2… 前綴代表時間點）
 * 回傳 { markers: [{ key, label, unit }], timepoints: { P1: [subject] } }
 * subject = { id, icope: { Cognition: 0/1… } | null, nPos, genotype, blood, bm: { key: 數值 } }
 */
export async function readCohortExcel(file) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer())
  const tps = {}
  const markers = []
  const subj = (tp, id) => {
    const m = (tps[tp] ||= new Map())
    if (!m.has(id)) m.set(id, { id, icope: null, nPos: null, genotype: null, blood: null, bm: {} })
    return m.get(id)
  }
  let found = 0
  for (const name of wb.SheetNames) {
    const kind = /icope/i.test(name) ? 'icope' : /apoe/i.test(name) ? 'apoe' : /bio ?marker|blood|血液/i.test(name) ? 'bm' : null
    if (!kind) continue
    found++
    const tp = (name.match(/^(P|T|V)\d+/i)?.[0] || 'P1').toUpperCase()
    const a = rows(XLSX, wb.Sheets[name])
    const head = a[0] || []
    const idCol = Math.max(0, findCol(head, /^id$/i))
    const body = a.slice(1).filter((r) => ID_RE.test(String(r[idCol] ?? '').trim()))
    const idOf = (r) => String(r[idCol]).trim().toUpperCase().replace(/[-_ ]/g, '')
    if (kind === 'icope') {
      const cols = ICOPE_DOMAINS.map(([en]) => findCol(head, new RegExp(`^${en}`, 'i')))
      const cntCol = findCol(head, /number of positive|positive domains/i)
      for (const r of body) {
        const s = subj(tp, idOf(r))
        s.icope = {}
        ICOPE_DOMAINS.forEach(([en], i) => { s.icope[en] = cols[i] >= 0 ? num(r[cols[i]]) : null })
        const vals = Object.values(s.icope).filter((v) => v != null)
        s.nPos = vals.length ? vals.filter((v) => v > 0).length : cntCol >= 0 ? num(r[cntCol]) : null
      }
    } else {
      const gCol = findCol(head, /^apoe_?genotype/i)
      const bCol = findCol(head, /^blood_?status/i)
      // 生物標記欄：不是 ID／時間／APOE／個資，且至少有一個數值
      const bmCols = kind === 'bm'
        ? head.map((h, i) => [h, i]).filter(([h, i]) => h != null && String(h).trim() && !SKIP_COL.test(String(h).trim()) && body.some((r) => num(r[i]) != null))
        : []
      for (const [h] of bmCols) {
        const key = normKey(h)
        if (!markers.some((m) => m.key === key)) {
          const unit = String(h).match(/\(([^)]*)\)/)?.[1]?.replace(/ml$/i, 'mL') || ''
          markers.push({ key, label: BM_INFO[key]?.label || String(h).replace(/\(.*?\)/g, '').replace(/_/g, ' ').trim(), unit })
        }
      }
      for (const r of body) {
        const s = subj(tp, idOf(r))
        if (gCol >= 0 && normGenotype(r[gCol])) s.genotype = normGenotype(r[gCol])
        if (bCol >= 0 && r[bCol] != null && s.blood == null) s.blood = String(r[bCol]).trim()
        for (const [h, i] of bmCols) {
          const v = num(r[i])
          if (v != null) s.bm[normKey(h)] = v
        }
      }
    }
  }
  if (!found) throw new Error('找不到 ICOPE／APOE／Biomarker 工作表，請確認是深耕格式的 Excel')
  const timepoints = {}
  for (const [tp, m] of Object.entries(tps)) {
    timepoints[tp] = [...m.values()].sort((x, y) => x.id.localeCompare(y.id, 'en', { numeric: true }))
  }
  if (!Object.values(timepoints).some((l) => l.length)) throw new Error('沒有讀到任何受試者資料（第一欄需為受試者編號，例如 MOHWB01）')
  return { markers, timepoints }
}

// ---------------- 統計 ----------------
function quantile(sorted, q) {
  if (!sorted.length) return null
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}
export function describe(vals) {
  const v = vals.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b)
  const n = v.length
  if (!n) return { n: 0 }
  const mean = v.reduce((s, x) => s + x, 0) / n
  const sd = n > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : null
  return { n, mean, sd, median: quantile(v, 0.5), q1: quantile(v, 0.25), q3: quantile(v, 0.75), min: v[0], max: v[n - 1] }
}

/** 兩組比較（每個生物標記一個 Mann–Whitney U；同一組比較內 BH 校正）。a 為「關注組」，r_rb > 0 代表 a 較高 */
export function compareGroups(markers, a, b) {
  const out = markers.map((m) => {
    const va = a.map((s) => s.bm[m.key]).filter((v) => v != null)
    const vb = b.map((s) => s.bm[m.key]).filter((v) => v != null)
    const da = describe(va), db = describe(vb)
    const t = va.length >= 3 && vb.length >= 3 ? mannWhitney(va, vb) : null
    return { key: m.key, label: m.label, unit: m.unit, a: da, b: db, U: t?.U ?? null, p: t?.p ?? null, r: t ? (2 * t.U) / (va.length * vb.length) - 1 : null, q: null }
  })
  const idx = out.map((r, i) => (r.p != null ? i : -1)).filter((i) => i >= 0)
  const qs = bh(idx.map((i) => out[i].p))
  idx.forEach((i, k) => { out[i].q = qs[k] })
  return out
}

/** Spearman 相關矩陣＋全部配對的 BH 校正 */
export function corrMatrix(markers, list) {
  const cols = markers.map((m) => list.map((s) => s.bm[m.key] ?? null))
  const cells = markers.map(() => markers.map(() => null))
  const pairs = []
  for (let i = 0; i < markers.length; i++) {
    for (let j = i + 1; j < markers.length; j++) {
      const r = spearman(cols[i], cols[j])
      if (!r) continue
      cells[i][j] = cells[j][i] = r
      pairs.push({ a: markers[i], b: markers[j], ...r, q: null })
    }
  }
  const qs = bh(pairs.map((p) => p.p))
  pairs.forEach((p, k) => { p.q = qs[k] })
  return { labels: markers.map((m) => m.label), cells, pairs }
}

/** 數值顯示位數（依中位數大小） */
export function digitsFor(v) {
  const a = Math.abs(v ?? 0)
  return a < 0.01 ? 4 : a < 0.1 ? 3 : a < 10 ? 2 : a < 1000 ? 1 : 0
}
export function fmtNum(v, d) {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
}
