// 無母數檢定共用工具（Mann–Whitney U、BH 校正、等級）；不依賴藥物字典，其他頁面可單獨載入


/** 標準常態右尾 */
export function normalSf(z) {
  // Abramowitz–Stegun 7.1.26 的高精度版本（erfc）
  const t = 1 / (1 + 0.5 * Math.abs(z) / Math.SQRT2)
  const y = t * Math.exp(-((z / Math.SQRT2) ** 2) - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return z >= 0 ? y / 2 : 1 - y / 2
}

/** 等級（同值取平均）＋同值校正項 Σ(t³−t) */
export function rankAll(values) {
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

/** log Γ(x)（Lanczos 近似） */
export function logGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]
  let y = x
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  let ser = 1.000000000190015
  for (const ci of c) ser += ci / ++y
  return -tmp + Math.log((2.5066282746310005 * ser) / x)
}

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

