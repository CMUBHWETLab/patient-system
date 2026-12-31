// Mantel 檢定：兩組變項各自算出受試者兩兩之間的距離矩陣，再看兩個距離矩陣的相關（Mantel r）
// 距離：各變項先標準化（z 分數）後的歐氏距離；r：兩矩陣上三角的 Pearson 相關；
// p：固定種子的 999 次置換（打亂其中一個矩陣的受試者順序），單尾 (#{r* ≥ r} + 1) / (999 + 1)，同 vegan::mantel、linkET 的預設

/** 固定種子的亂數（每次結果相同） */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** rows：每位受試者一列數值（都不可為 null）→ 攤平的 n×n 歐氏距離矩陣（各欄先 z 分數；標準差為 0 的欄不計） */
export function distMatrix(rows) {
  const n = rows.length
  const k = rows[0]?.length || 0
  const z = rows.map((r) => r.slice())
  for (let j = 0; j < k; j++) {
    const col = rows.map((r) => r[j])
    const m = col.reduce((s, x) => s + x, 0) / n
    const sd = Math.sqrt(col.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1))
    for (let i = 0; i < n; i++) z[i][j] = sd > 0 ? (rows[i][j] - m) / sd : 0
  }
  const d = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let s = 0
      for (let c = 0; c < k; c++) s += (z[i][c] - z[j][c]) ** 2
      d[i * n + j] = d[j * n + i] = Math.sqrt(s)
    }
  }
  return d
}

/** rows：每位受試者一列 0/1（有／沒有）→ Jaccard 距離 1 − |A∩B| / |A∪B|（兩人都全為 0 時距離 0）；用於用藥組成等有無資料 */
export function jaccardMatrix(rows) {
  const n = rows.length
  const d = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let inter = 0, uni = 0
      for (let c = 0; c < rows[i].length; c++) { const a = rows[i][c] > 0, b = rows[j][c] > 0; if (a && b) inter++; if (a || b) uni++ }
      d[i * n + j] = d[j * n + i] = uni ? 1 - inter / uni : 0
    }
  }
  return d
}

/** 兩個 n×n 距離矩陣的 Mantel r 與置換 p */
export function mantel(dA, dB, n, perms = 999, seed = 20240101) {
  const m = (n * (n - 1)) / 2
  const a = new Float64Array(m)
  let idx = 0
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) a[idx++] = dA[i * n + j]
  let ma = 0
  for (let t = 0; t < m; t++) ma += a[t]
  ma /= m
  let sa = 0
  for (let t = 0; t < m; t++) { a[t] -= ma; sa += a[t] * a[t] }
  // B 的平均與平方和不受置換影響，只需算一次
  let mb = 0
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) mb += dB[i * n + j]
  mb /= m
  let sb = 0
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) sb += (dB[i * n + j] - mb) ** 2
  if (!(sa > 0) || !(sb > 0)) return null
  const den = Math.sqrt(sa * sb)
  const corr = (perm) => {
    let s = 0, t = 0
    for (let i = 0; i < n; i++) {
      const pi = perm[i] * n
      for (let j = i + 1; j < n; j++) s += a[t++] * dB[pi + perm[j]]
    }
    return s / den
  }
  const id = Array.from({ length: n }, (_, i) => i)
  const r = corr(id)
  const rand = rng(seed)
  const perm = id.slice()
  let ge = 0
  for (let k = 0; k < perms; k++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]] }
    if (corr(perm) >= r - 1e-12) ge++
  }
  return { r, p: (ge + 1) / (perms + 1), n }
}

/**
 * 每個「變項組」× 每個單一變項做 Mantel 檢定（只用該組變項與該變項都有值的受試者，n < 8 不計）
 * subjects：任意物件；sets：[{ key, label, get: [s => 數值, ...], dist?: 'jaccard' }]（jaccard：get 回傳 0/1）；targets：[{ key, label, get: s => 數值 }]
 * set.filter(s)（選填）：只用符合的受試者（例如只用某一組）
 * 回傳 [{ set, target, r, p, n }]
 */
export function mantelLinks(subjects, sets, targets, perms = 999) {
  const out = []
  for (const st of sets) {
    for (const tg of targets) {
      const rows = []
      const ys = []
      for (const s of subjects) {
        if (st.filter && !st.filter(s)) continue
        const x = st.get.map((g) => g(s))
        const y = tg.get(s)
        if (y == null || !Number.isFinite(y) || x.some((v) => v == null || !Number.isFinite(v))) continue
        rows.push(x)
        ys.push([y])
      }
      if (rows.length < 8) { out.push({ set: st, target: tg, r: null, p: null, n: rows.length }); continue }
      const res = mantel(st.dist === 'jaccard' ? jaccardMatrix(rows) : distMatrix(rows), distMatrix(ys), rows.length, perms)
      out.push({ set: st, target: tg, r: res?.r ?? null, p: res?.p ?? null, n: rows.length })
    }
  }
  return out
}
