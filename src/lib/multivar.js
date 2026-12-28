// 學術圖表用的計算：核密度（KDE）、z 分數、PCA、線性迴歸 95% CI、ROC／AUC、信賴橢圓
// 不依賴 Vue，瀏覽器與 Node 都能用
import { tCritical } from './ttest.js'

const finite = (v) => v != null && Number.isFinite(v)
export const clean = (vals) => vals.filter(finite)

export function quantile(sorted, q) {
  if (!sorted.length) return null
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}
export const median = (vals) => quantile(clean(vals).sort((a, b) => a - b), 0.5)
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length
const sd = (v) => {
  if (v.length < 2) return 0
  const m = mean(v)
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1))
}

/** Silverman 頻寬（樣本少或全部相同時給保底值） */
export function bandwidth(vals) {
  const v = clean(vals).sort((a, b) => a - b)
  const n = v.length
  if (n < 2) return 1
  const iqr = quantile(v, 0.75) - quantile(v, 0.25)
  const s = Math.min(sd(v), iqr / 1.34 || sd(v))
  const bw = 0.9 * (s || Math.abs(v[0]) * 0.1 || 1) * n ** -0.2
  return bw || 1
}

/** 高斯核密度：回傳 grid 上每點的密度 */
export function kde(vals, grid, bw = bandwidth(vals)) {
  const v = clean(vals)
  if (!v.length) return grid.map(() => 0)
  const k = 1 / (v.length * bw * Math.sqrt(2 * Math.PI))
  return grid.map((x) => k * v.reduce((s, xi) => s + Math.exp(-0.5 * ((x - xi) / bw) ** 2), 0))
}
export const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))

/** 以合併樣本的平均與 SD 標準化 */
export function zParams(vals) {
  const v = clean(vals)
  return { m: v.length ? mean(v) : 0, s: sd(v) || 1 }
}

/** 對稱矩陣特徵分解（Jacobi）：回傳依特徵值由大到小排序的 { values, vectors（每個為一列） } */
export function eigSym(A) {
  const n = A.length
  const a = A.map((r) => [...r])
  const V = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2
    if (off < 1e-12) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q])
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1))
        const c = 1 / Math.sqrt(t * t + 1), s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k][p], akq = a[k][q]
          a[k][p] = c * akp - s * akq
          a[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k], aqk = a[q][k]
          a[p][k] = c * apk - s * aqk
          a[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p], vkq = V[k][q]
          V[k][p] = c * vkp - s * vkq
          V[k][q] = s * vkp + c * vkq
        }
      }
    }
  }
  const idx = a.map((_, i) => i).sort((i, j) => a[j][j] - a[i][i])
  return { values: idx.map((i) => a[i][i]), vectors: idx.map((i) => V.map((r) => r[i])) }
}

/**
 * PCA（標準化後的相關矩陣）。只用所有變數都有值的人（complete cases）。
 * rows: [{ id, group, values: { key: v } }]，keys: 變數
 * 回傳 { n, keys, explained: [PC1%, PC2%], loadings: [[l1, l2]…], scores: [{ id, group, x, y }] }
 */
export function pca(rows, keys) {
  const cc = rows.filter((r) => keys.every((k) => finite(r.values[k])))
  const n = cc.length
  if (n < 4 || keys.length < 3) return null
  const zp = keys.map((k) => zParams(cc.map((r) => r.values[k])))
  const Z = cc.map((r) => keys.map((k, j) => (r.values[k] - zp[j].m) / zp[j].s))
  const p = keys.length
  const C = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (__, j) => Z.reduce((s, z) => s + z[i] * z[j], 0) / (n - 1)))
  const { values, vectors } = eigSym(C)
  const total = values.reduce((s, v) => s + Math.max(0, v), 0) || 1
  // 方向固定：讓每個主成分「絕對值最大的負荷量」為正，結果才不會每次翻轉
  const vec = vectors.slice(0, 2).map((v) => {
    const big = v.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0)
    return big < 0 ? v.map((x) => -x) : v
  })
  return {
    n,
    keys,
    explained: values.slice(0, 2).map((v) => (Math.max(0, v) / total) * 100),
    loadings: keys.map((_, j) => [vec[0][j] * Math.sqrt(Math.max(0, values[0])), vec[1][j] * Math.sqrt(Math.max(0, values[1]))]),
    scores: cc.map((r, i) => ({ id: r.id, group: r.group, x: Z[i].reduce((s, z, j) => s + z * vec[0][j], 0), y: Z[i].reduce((s, z, j) => s + z * vec[1][j], 0) }))
  }
}

/** 2D 資料的信賴橢圓（預設 68% ≈ 1 SD）：回傳 SVG 用的 { cx, cy, rx, ry, angle（度） } */
export function ellipse(pts, chi2 = 2.279) {
  if (pts.length < 3) return null
  const mx = mean(pts.map((p) => p.x)), my = mean(pts.map((p) => p.y))
  let sxx = 0, syy = 0, sxy = 0
  for (const p of pts) { sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; sxy += (p.x - mx) * (p.y - my) }
  const k = pts.length - 1
  sxx /= k; syy /= k; sxy /= k
  const tr = sxx + syy, det = sxx * syy - sxy * sxy
  const l1 = tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  const l2 = tr / 2 - Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  const angle = (Math.atan2(l1 - sxx, sxy || 1e-12) * 180) / Math.PI
  return { cx: mx, cy: my, rx: Math.sqrt(Math.max(0, l1) * chi2), ry: Math.sqrt(Math.max(0, l2) * chi2), angle: sxy === 0 && sxx >= syy ? 0 : angle }
}

/** 簡單線性迴歸＋平均值的 95% CI 帶：回傳 { slope, intercept, band: [{ x, y, lo, hi }] } */
export function olsBand(xs, ys, grid) {
  const pts = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => finite(x) && finite(y))
  const n = pts.length
  if (n < 4) return null
  const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]))
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0)
  if (!sxx) return null
  const slope = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx
  const intercept = my - slope * mx
  const se = Math.sqrt(pts.reduce((s, p) => s + (p[1] - intercept - slope * p[0]) ** 2, 0) / (n - 2))
  const t = tCritical(n - 2)
  return {
    slope, intercept,
    band: grid.map((x) => {
      const y = intercept + slope * x
      const h = t * se * Math.sqrt(1 / n + (x - mx) ** 2 / sxx)
      return { x, y, lo: y - h, hi: y + h }
    })
  }
}

/**
 * ROC：pos／neg 為兩組數值；數值越高越像 pos。
 * 回傳 { auc, lo, hi（Hanley–McNeil 95% CI）, pts: [{ fpr, tpr, cut }], best（Youden 最佳切點） }
 */
export function roc(pos, neg) {
  const P = clean(pos), N = clean(neg)
  if (P.length < 2 || N.length < 2) return null
  const cuts = [...new Set([...P, ...N])].sort((a, b) => b - a)
  const pts = [{ fpr: 0, tpr: 0, cut: Infinity }]
  for (const c of cuts) pts.push({ fpr: N.filter((v) => v >= c).length / N.length, tpr: P.filter((v) => v >= c).length / P.length, cut: c })
  let auc = 0
  for (const p of P) for (const q of N) auc += p > q ? 1 : p === q ? 0.5 : 0
  auc /= P.length * N.length
  const q1 = auc / (2 - auc), q2 = (2 * auc * auc) / (1 + auc)
  const se = Math.sqrt((auc * (1 - auc) + (P.length - 1) * (q1 - auc * auc) + (N.length - 1) * (q2 - auc * auc)) / (P.length * N.length))
  const best = pts.reduce((b, p) => (p.tpr - p.fpr > b.tpr - b.fpr ? p : b), pts[0])
  return { auc, lo: Math.max(0, auc - 1.96 * se), hi: Math.min(1, auc + 1.96 * se), pts, best, nPos: P.length, nNeg: N.length }
}

/** 漂亮的刻度 */
export function niceTicks(lo, hi, count = 5) {
  const span = hi - lo || 1
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)
  const out = []
  for (let t = Math.ceil(lo / step) * step; t <= hi + step * 1e-9; t += step) out.push(Number(t.toPrecision(12)))
  // 小數位數 = 間距的小數位數（0.25 → 2 位、0.5 → 1 位、5 → 0 位）
  const digits = (String(Number(step.toPrecision(6))).split('.')[1] || '').length
  return { ticks: out, digits }
}
