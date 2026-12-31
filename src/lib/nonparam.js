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


const logChoose = (n, k) => logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1)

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

/**
 * Wilcoxon 符號等級檢定（配對；差異 = 第 2 次 − 第 1 次，差異為 0 者排除）。
 * 與 R wilcox.test(paired = TRUE) 相同：n < 50 且沒有同值、沒有 0 差異時用精確分布，否則用常態近似（同值與連續性校正）。
 * pairs: [[第1次, 第2次], …] → { n（有效配對）, nz（差異 ≠ 0）, V（正差異等級和）, p, r（配對 rank-biserial，> 0 代表第 2 次較高） }
 */
export function wilcoxonSigned(pairs) {
  const d = pairs.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b)).map(([a, b]) => Math.round((b - a) * 1e9) / 1e9)
  const nz = d.filter((v) => v !== 0)
  const n = nz.length
  if (!d.length) return null
  if (!n) return { n: d.length, nz: 0, V: 0, p: 1, r: 0 }
  const { r, ties } = rankAll(nz.map(Math.abs))
  const V = nz.reduce((s, v, i) => s + (v > 0 ? r[i] : 0), 0)
  const tot = (n * (n + 1)) / 2
  let p
  if (n < 50 && !ties && nz.length === d.length) {
    const cnt = new Array(tot + 1).fill(0)
    cnt[0] = 1
    for (let i = 1; i <= n; i++) for (let s = tot; s >= i; s--) cnt[s] += cnt[s - i]
    const all = 2 ** n
    let lo = 0
    for (let s = 0; s <= V; s++) lo += cnt[s]
    let hi = 0
    for (let s = V; s <= tot; s++) hi += cnt[s]
    p = Math.min(1, (2 * Math.min(lo, hi)) / all)
  } else {
    const mu = tot / 2
    const sigma = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - ties / 48)
    const diff = V - mu
    const z = sigma ? (diff - 0.5 * Math.sign(diff)) / sigma : 0
    p = Math.min(1, 2 * normalSf(Math.abs(z)))
  }
  return { n: d.length, nz: n, V, p, r: (V - (tot - V)) / tot }
}

/**
 * Friedman 檢定（重複量測、完整資料）。rows: [[時間1, 時間2, …], …]（每列一位受試者）
 * → { n, k, chi2, df, p, W（Kendall's W 效果量） }；同值校正與 R friedman.test 相同
 */
export function friedman(rows) {
  const n = rows.length
  const k = rows[0]?.length || 0
  if (n < 2 || k < 2) return null
  const R = new Array(k).fill(0)
  let T = 0
  for (const row of rows) {
    const { r, ties } = rankAll(row)
    r.forEach((v, j) => { R[j] += v })
    T += ties
  }
  const ss = R.reduce((s, v) => s + (v - (n * (k + 1)) / 2) ** 2, 0)
  const den = n * k * (k + 1) - T / (k - 1)
  if (den <= 0) return { n, k, chi2: 0, df: k - 1, p: 1, W: 0 }
  const chi2 = (12 * ss) / den
  return { n, k, chi2, df: k - 1, p: chiSquareP(chi2, k - 1), W: chi2 / (n * (k - 1)) }
}

/** McNemar 精確檢定（配對的二分變項）：b = 有→無、c = 無→有 的人數 → 雙尾 p（二項分布） */
export function mcnemarExact(b, c) {
  const m = b + c
  if (!m) return 1
  const k = Math.min(b, c)
  let cdf = 0
  for (let i = 0; i <= k; i++) cdf += Math.exp(logChoose(m, i) - m * Math.LN2)
  return Math.min(1, 2 * cdf)
}
