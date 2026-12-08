// 多重用藥分析：藥物分類（沿用「多重用藥統計分析報告」的編碼）與無母數統計
// 不依賴 Vue，瀏覽器與 Node 都能用
import DICT from './drugDict.json'

/** 藥物類別：中文名稱與顏色（與報告的 med-pill 配色一致） */
export const CLASS_INFO = {
  BZD_Z: { label: 'BZD / Z-drugs 鎮靜安眠藥', short: 'BZD/Z', bg: '#fef2f2', border: '#fecaca', color: '#991b1b', bar: '#dc2626' },
  Antidepressant: { label: '抗憂鬱劑', short: '抗憂鬱', bg: '#eef2ff', border: '#c7d2fe', color: '#3730a3', bar: '#4f46e5' },
  Antipsychotic: { label: '抗精神病藥', short: '抗精神病', bg: '#fae8ff', border: '#f0abfc', color: '#86198f', bar: '#a21caf' },
  Neuro_Cognition: { label: '認知 / 腦循環藥', short: '認知/腦循環', bg: '#ecfeff', border: '#a5f3fc', color: '#155e75', bar: '#0891b2' },
  Parkinson_AED: { label: '巴金森 / 抗癲癇藥', short: '巴金森/抗癲癇', bg: '#f5f3ff', border: '#ddd6fe', color: '#5b21b6', bar: '#7c3aed' },
  Cardiovascular: { label: '心血管用藥', short: '心血管', bg: '#fff7ed', border: '#fed7aa', color: '#9a3412', bar: '#ea580c' },
  Antidiabetic: { label: '降血糖藥', short: '降血糖', bg: '#fefce8', border: '#fde047', color: '#854d0e', bar: '#ca8a04' },
  Lipid: { label: '降血脂藥', short: '降血脂', bg: '#f0fdf4', border: '#bbf7d0', color: '#166534', bar: '#16a34a' },
  GI: { label: '腸胃道用藥', short: '腸胃道', bg: '#f0fdfa', border: '#99f6e4', color: '#115e59', bar: '#0d9488' },
  Analgesic_MSK: { label: '止痛 / 肌肉鬆弛劑', short: '止痛/肌鬆', bg: '#fff1f2', border: '#fecdd3', color: '#9f1239', bar: '#e11d48' },
  Respiratory_ENT: { label: '呼吸道 / 耳鼻喉用藥', short: '呼吸道', bg: '#f1f5f9', border: '#cbd5e1', color: '#334155', bar: '#64748b' },
  Urological: { label: '泌尿道用藥', short: '泌尿道', bg: '#fdf4ff', border: '#f5d0fe', color: '#701a75', bar: '#c026d3' },
  Gout: { label: '痛風用藥', short: '痛風', bg: '#fffbeb', border: '#fde68a', color: '#92400e', bar: '#d97706' },
  Supplement_Other: { label: '保健 / 其他', short: '保健/其他', bg: '#f8fafc', border: '#e2e8f0', color: '#475569', bar: '#94a3b8' },
  Unclassified: { label: '未分類（不在藥物字典中）', short: '未分類', bg: '#ffffff', border: '#cbd5e1', color: '#64748b', bar: '#cbd5e1' }
}
/** 類別顯示順序（精神神經 → 慢性病 → 其他） */
export const CLASS_ORDER = ['BZD_Z', 'Antidepressant', 'Antipsychotic', 'Neuro_Cognition', 'Parkinson_AED', 'Cardiovascular', 'Antidiabetic', 'Lipid',
  'GI', 'Analgesic_MSK', 'Respiratory_ENT', 'Urological', 'Gout', 'Supplement_Other']

const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim()
const firstWord = (t) => norm(t).split(/[^a-z-]+/).find((w) => w.length >= 3) || ''

/** 單一處方 → { raw, drug（標準藥名）, cls, pim, frid, known } */
export function classifyMed(raw) {
  const drug = DICT.raws[norm(raw)] || DICT.words[firstWord(raw)]
  const info = drug ? DICT.drugs[drug] : null
  if (!info) return { raw, drug: firstWord(raw) || norm(raw), cls: 'Unclassified', pim: false, frid: false, known: false }
  return { raw, drug, cls: info[0], pim: !!info[1], frid: !!info[2], known: true }
}

/** 多重用藥分級（依處方品項數） */
export const POLY3 = [
  { key: 'non', label: '無多重用藥（0–4）', short: '0–4', color: '#94a3b8' },
  { key: 'mod', label: '中度多重用藥（5–9）', short: '5–9', color: '#f59e0b' },
  { key: 'hyper', label: '高度多重用藥（≥10）', short: '≥10', color: '#be123c' }
]
export const poly3Of = (n) => (n >= 10 ? 'hyper' : n >= 5 ? 'mod' : 'non')

/** 受試者用藥概況 */
export function profileOf(rec, group) {
  const meds = (rec.meds || []).map(classifyMed)
  const uniq = new Map()
  for (const m of meds) if (!uniq.has(m.drug)) uniq.set(m.drug, m)
  const u = [...uniq.values()]
  const count = (cls) => u.filter((m) => m.cls === cls).length
  const classes = new Set(u.map((m) => m.cls))
  return {
    id: rec.subject_code,
    name: rec.name,
    group,
    meds,
    n_raw: meds.length,
    n_uniq: u.length,
    has_within_dup: meds.length > u.length,
    n_pim: u.filter((m) => m.pim).length,
    n_frid: u.filter((m) => m.frid).length,
    classes,
    dup_bzd: count('BZD_Z') >= 2,
    dup_adep: count('Antidepressant') >= 2,
    cm: classes.has('Cardiovascular') || classes.has('Antidiabetic') || classes.has('Lipid'),
    poly3: poly3Of(meds.length)
  }
}

// ======================= 統計 =======================

function logGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]
  let y = x
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  let ser = 1.000000000190015
  for (const ci of c) ser += ci / ++y
  return -tmp + Math.log((2.5066282746310005 * ser) / x)
}
const logChoose = (n, k) => logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1)

/** 正規化上不完全 Gamma Q(a, x) */
function gammaQ(a, x) {
  if (x <= 0) return 1
  const gln = logGamma(a)
  if (x < a + 1) {
    let sum = 1 / a, del = sum, ap = a
    for (let n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 3e-14) break }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - gln)
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 3e-14) break
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h
}
/** 卡方分布右尾機率 */
export const chiSquareP = (x, df) => gammaQ(df / 2, x / 2)

/** 標準常態右尾 */
function normalSf(z) {
  // Abramowitz–Stegun 7.1.26 的高精度版本（erfc）
  const t = 1 / (1 + 0.5 * Math.abs(z) / Math.SQRT2)
  const y = t * Math.exp(-((z / Math.SQRT2) ** 2) - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return z >= 0 ? y / 2 : 1 - y / 2
}

/** 等級（同值取平均）＋同值校正項 Σ(t³−t) */
function rankAll(values) {
  const idx = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
  const r = new Array(values.length)
  let ties = 0
  for (let i = 0; i < idx.length;) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    const t = j - i + 1
    ties += t ** 3 - t
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1
    i = j + 1
  }
  return { r, ties }
}

/** Kruskal–Wallis（含同值校正）：groups = [[數值…], …] → { H, df, p } */
export function kruskalWallis(groups) {
  const gs = groups.filter((g) => g.length)
  if (gs.length < 2) return null
  const all = gs.flat()
  const N = all.length
  const { r, ties } = rankAll(all)
  let H = 0, off = 0
  for (const g of gs) {
    const R = r.slice(off, off + g.length).reduce((s, v) => s + v, 0)
    H += (R * R) / g.length
    off += g.length
  }
  H = (12 / (N * (N + 1))) * H - 3 * (N + 1)
  const C = 1 - ties / (N ** 3 - N)
  if (C > 0) H /= C
  const df = gs.length - 1
  return { H, df, p: chiSquareP(H, df) }
}

/** Mann–Whitney U（常態近似、同值與連續性校正）→ 雙尾 p */
export function mannWhitney(a, b) {
  if (!a.length || !b.length) return null
  const { r, ties } = rankAll([...a, ...b])
  const n1 = a.length, n2 = b.length, N = n1 + n2
  const R1 = r.slice(0, n1).reduce((s, v) => s + v, 0)
  const U = R1 - (n1 * (n1 + 1)) / 2
  const mu = (n1 * n2) / 2
  const sigma = Math.sqrt(((n1 * n2) / 12) * (N + 1 - ties / (N * (N - 1))))
  if (!sigma) return { U, p: 1 }
  const z = (Math.abs(U - mu) - 0.5) / sigma
  return { U, z, p: Math.min(1, 2 * normalSf(Math.max(0, z))) }
}

/** Holm 校正 */
export function holm(ps) {
  const order = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0])
  const out = new Array(ps.length)
  let prev = 0
  order.forEach(([p, i], k) => {
    const adj = Math.min(1, Math.max(prev, p * (ps.length - k)))
    out[i] = adj
    prev = adj
  })
  return out
}

/** Benjamini–Hochberg（FDR）校正 */
export function bh(ps) {
  const m = ps.length
  const order = ps.map((p, i) => [p, i]).sort((x, y) => y[0] - x[0])
  const out = new Array(m)
  let prev = 1
  order.forEach(([p, i], k) => {
    const adj = Math.min(prev, (p * m) / (m - k))
    out[i] = adj
    prev = adj
  })
  return out
}

/**
 * Fisher 精確檢定（2 × k，Freeman–Halton 推廣）。
 * yes[j] = 第 j 組「有」的人數，n[j] = 第 j 組總人數 → 雙尾 p
 */
export function fisherExact2xK(yes, n) {
  const k = n.length
  const N = n.reduce((s, v) => s + v, 0)
  const R = yes.reduce((s, v) => s + v, 0)
  if (!N || R === 0 || R === N) return 1
  const base = logChoose(N, R)
  const logP = (xs) => xs.reduce((s, x, j) => s + logChoose(n[j], x), 0) - base
  const obs = logP(yes)
  let p = 0
  const xs = new Array(k)
  const capAfter = n.map((_, j) => n.slice(j + 1).reduce((s, v) => s + v, 0))
  const walk = (j, left) => {
    if (j === k - 1) {
      if (left > n[j]) return
      xs[j] = left
      const lp = logP(xs)
      if (lp <= obs + 1e-7) p += Math.exp(lp)
      return
    }
    for (let x = Math.max(0, left - capAfter[j]); x <= Math.min(n[j], left); x++) { xs[j] = x; walk(j + 1, left - x) }
  }
  walk(0, R)
  return Math.min(1, p)
}

/** 卡方獨立性檢定（r × c）→ { chi2, df, p } */
export function chiSquareTest(table) {
  const rows = table.map((r) => r.reduce((s, v) => s + v, 0))
  const cols = table[0].map((_, j) => table.reduce((s, r) => s + r[j], 0))
  const N = rows.reduce((s, v) => s + v, 0)
  let chi2 = 0
  table.forEach((r, i) => r.forEach((o, j) => { const e = (rows[i] * cols[j]) / N; if (e > 0) chi2 += (o - e) ** 2 / e }))
  const df = (rows.filter(Boolean).length - 1) * (cols.filter(Boolean).length - 1)
  return { chi2, df, p: df > 0 ? chiSquareP(chi2, df) : 1 }
}

export const quantile = (sorted, q) => {
  if (!sorted.length) return null
  const pos = (sorted.length - 1) * q
  const b = Math.floor(pos)
  return sorted[b + 1] !== undefined ? sorted[b] + (pos - b) * (sorted[b + 1] - sorted[b]) : sorted[b]
}
