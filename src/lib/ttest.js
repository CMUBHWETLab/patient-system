// t 檢定（Welch 獨立樣本、成對）與 t 分布計算。不依賴任何套件。

/** ln Γ(x)，Lanczos 近似 */
function logGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]
  let y = x
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  let ser = 1.000000000190015
  for (const ci of c) ser += ci / ++y
  return -tmp + Math.log((2.5066282746310005 * ser) / x)
}

/** 不完全 Beta 函數的連分數展開 */
function betacf(a, b, x) {
  const MAXIT = 300
  const EPS = 3e-14
  const FPMIN = 1e-300
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < FPMIN) d = FPMIN
  d = 1 / d
  let h = d
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c
    if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c
    if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < EPS) break
  }
  return h
}

/** 正規化不完全 Beta 函數 I_x(a, b) */
function ibeta(x, a, b) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b
}

/** 雙尾 p 值：P(|T| ≥ |t|)，T ~ t(df) */
export function pTwoSided(t, df) {
  if (!Number.isFinite(t) || !(df > 0)) return null
  return ibeta(df / (df + t * t), df / 2, 0.5)
}

/** 雙尾臨界值：P(|T| ≥ c) = alpha（二分搜尋） */
export function tCritical(df, alpha = 0.05) {
  let lo = 0
  let hi = 1000
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    if (pTwoSided(mid, df) > alpha) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

const clean = (xs) => xs.filter((v) => v != null && Number.isFinite(v))
const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length
const variance = (xs, m = mean(xs)) => xs.reduce((s, v) => s + (v - m) ** 2, 0) / (xs.length - 1)

/**
 * Welch 獨立樣本 t 檢定（不假設兩組變異數相等）。
 * 回傳 { n1, n2, m1, m2, sd1, sd2, diff(=m1-m2), ciLow, ciHigh, t, df, p, d(Cohen's d) }；樣本不足回傳 null
 */
export function welchTTest(a, b) {
  const x = clean(a)
  const y = clean(b)
  if (x.length < 2 || y.length < 2) return null
  const m1 = mean(x)
  const m2 = mean(y)
  const v1 = variance(x, m1)
  const v2 = variance(y, m2)
  const se2 = v1 / x.length + v2 / y.length
  const se = Math.sqrt(se2)
  const diff = m1 - m2
  if (se === 0) return null
  const t = diff / se
  const df = se2 ** 2 / ((v1 / x.length) ** 2 / (x.length - 1) + (v2 / y.length) ** 2 / (y.length - 1))
  const crit = tCritical(df)
  return {
    n1: x.length, n2: y.length, m1, m2, sd1: Math.sqrt(v1), sd2: Math.sqrt(v2),
    diff, ciLow: diff - crit * se, ciHigh: diff + crit * se,
    t, df, p: pTwoSided(t, df),
    d: diff / Math.sqrt((v1 + v2) / 2)
  }
}

/**
 * 成對 t 檢定。pairs: [[第1次, 第2次], ...]，差異 = 第2次 − 第1次。
 * 回傳 { n, m1, m2, sd1, sd2, diff, sdDiff, ciLow, ciHigh, t, df, p, dz }；不足 2 對回傳 null
 */
export function pairedTTest(pairs) {
  const ok = pairs.filter(([u, v]) => u != null && v != null && Number.isFinite(u) && Number.isFinite(v))
  const n = ok.length
  if (n < 2) return null
  const diffs = ok.map(([u, v]) => v - u)
  const md = mean(diffs)
  const sdd = Math.sqrt(variance(diffs, md))
  if (sdd === 0) return null
  const se = sdd / Math.sqrt(n)
  const t = md / se
  const df = n - 1
  const crit = tCritical(df)
  const first = ok.map((p) => p[0])
  const second = ok.map((p) => p[1])
  return {
    n,
    m1: mean(first), m2: mean(second),
    sd1: Math.sqrt(variance(first)), sd2: Math.sqrt(variance(second)),
    diff: md, sdDiff: sdd, ciLow: md - crit * se, ciHigh: md + crit * se,
    t, df, p: pTwoSided(t, df),
    dz: md / sdd
  }
}

/** p 值顯示：<.001 或三位小數 */
export function fmtP(p) {
  if (p == null) return '—'
  return p < 0.001 ? '<.001' : p.toFixed(3)
}
