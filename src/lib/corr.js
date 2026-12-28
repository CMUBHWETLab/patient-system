// Spearman 等級相關（含 p 值）。只用兩個變數都有值的人（pairwise complete）
import { pTwoSided } from './ttest.js'

/** 等級（同值取平均等級） */
function ranks(xs) {
  const idx = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
  const r = new Array(xs.length)
  for (let i = 0; i < idx.length;) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    const avg = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg
    i = j + 1
  }
  return r
}

function pearson(a, b) {
  const n = a.length
  const ma = a.reduce((s, v) => s + v, 0) / n
  const mb = b.reduce((s, v) => s + v, 0) / n
  let sab = 0, saa = 0, sbb = 0
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb)
    saa += (a[i] - ma) ** 2
    sbb += (b[i] - mb) ** 2
  }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : null
}

/** 回傳 { rho, p, n }；有效配對少於 4 回傳 null */
export function spearman(x, y) {
  const pairs = x.map((v, i) => [v, y[i]]).filter(([a, b]) => a != null && b != null && Number.isFinite(a) && Number.isFinite(b))
  const n = pairs.length
  if (n < 4) return null
  const rho = pearson(ranks(pairs.map((p) => p[0])), ranks(pairs.map((p) => p[1])))
  if (rho == null) return null
  const t = Math.abs(rho) >= 1 ? Infinity : rho * Math.sqrt((n - 2) / (1 - rho * rho))
  return { rho, n, p: Number.isFinite(t) ? pTwoSided(t, n - 2) : 0 }
}

/**
 * 偏 Spearman 相關：控制 z（例如年齡）後 x 與 y 的等級相關。
 * 只用三個變數都有值的人；t 檢定自由度 n − 3。回傳 { rho, p, n }；少於 6 人回傳 null
 */
export function partialSpearman(x, y, z) {
  const ok = (v) => v != null && Number.isFinite(v)
  const rows = x.map((v, i) => [v, y[i], z[i]]).filter((r) => r.every(ok))
  const n = rows.length
  if (n < 6) return null
  const [rx, ry, rz] = [0, 1, 2].map((k) => ranks(rows.map((r) => r[k])))
  const xy = pearson(rx, ry), xz = pearson(rx, rz), yz = pearson(ry, rz)
  if (xy == null || xz == null || yz == null || Math.abs(xz) >= 1 || Math.abs(yz) >= 1) return null
  const rho = Math.max(-1, Math.min(1, (xy - xz * yz) / Math.sqrt((1 - xz * xz) * (1 - yz * yz))))
  const df = n - 3
  const t = Math.abs(rho) >= 1 ? Infinity : rho * Math.sqrt(df / (1 - rho * rho))
  return { rho, n, p: Number.isFinite(t) ? pTwoSided(t, df) : 0 }
}
