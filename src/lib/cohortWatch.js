// 受試者指標分析 × 腕動儀：依受試者編號，把首頁的腕動儀資料對到深耕資料（ICOPE／APOE／血液生物標記）
// 只用編號、年齡與數值；不讀取、不保存姓名
import { METRICS, bestPerSubject, subjectKey, visitOf } from './watchStats.js'
import { partialSpearman, spearman } from './corr.js'
import { bh } from './nonparam.js'

/** 時間點 → 第幾次腕動儀量測：P1 → 1、P2 → 2（編號尾碼 A = 第 2 次） */
export const visitOfTp = (tp) => Number(String(tp).match(/\d+/)?.[0]) || 1

/**
 * 依編號對應。datasets：api.listWatchDatasets() 的資料組；subjects：該時間點的深耕受試者。
 * 同一人同一次有多筆量測時取最好的一次（bestPerSubject）；低於配戴率門檻的量測不列入。
 * 回傳 { linked: [{ ...深耕受試者, ds, age, watch: { 指標: 數值 } }], vars: 有資料的腕動儀指標, visit, sources: { 資料組: 人數 } }
 */
export function linkWatch(datasets, subjects, tp, wearMin = null) {
  const visit = visitOfTp(tp)
  const pool = new Map()
  for (const ds of datasets || []) {
    const rows = (ds.rows || []).filter((r) => (r.visit ?? visitOf(r.code)) === visit && (wearMin == null || r.wear == null || r.wear >= wearMin))
    for (const r of bestPerSubject(rows)) {
      const k = subjectKey(r.code)
      if (!pool.has(k)) pool.set(k, { ds: ds.name, age: r.age ?? null, values: r.values || {} })
    }
  }
  const linked = []
  const sources = {}
  for (const s of subjects || []) {
    const w = pool.get(subjectKey(s.id))
    if (!w) continue
    linked.push({ ...s, ds: w.ds, age: w.age, watch: w.values })
    sources[w.ds] = (sources[w.ds] || 0) + 1
  }
  const vars = METRICS.filter((m) => linked.some((s) => s.watch[m.key] != null)).map((m) => ({ key: m.key, label: m.label, unit: m.unit, digits: m.digits }))
  return { linked, vars, visit, sources }
}

/**
 * 腕動儀指標 × 血液生物標記的 Spearman 相關（只用兩項都有值的人），
 * 有年齡時另算扣除年齡的偏相關；兩者各自對全部配對做 BH-FDR 校正。
 * 回傳 { cells: [腕動儀][生物標記] → pair | null, pairs, hasAge, ageCorr: { 指標: { rho, p, n } } }
 */
export function crossCorr(wVars, markers, linked) {
  const ages = linked.map((s) => s.age ?? null)
  const hasAge = ages.filter((a) => a != null).length >= 8
  const cells = wVars.map((w) => markers.map((m) => {
    const x = linked.map((s) => s.watch[w.key] ?? null)
    const y = linked.map((s) => s.bm?.[m.key] ?? null)
    const r = spearman(x, y)
    if (!r) return null
    return { w, m, ...r, q: null, partial: hasAge ? partialSpearman(x, y, ages) : null, qPartial: null }
  }))
  const pairs = cells.flat().filter(Boolean)
  bh(pairs.map((p) => p.p)).forEach((q, i) => { pairs[i].q = q })
  const withP = pairs.filter((p) => p.partial)
  bh(withP.map((p) => p.partial.p)).forEach((q, i) => { withP[i].qPartial = q })
  const ageCorr = {}
  if (hasAge) {
    for (const v of [...wVars.map((w) => [w.key, (s) => s.watch[w.key]]), ...markers.map((m) => [m.key, (s) => s.bm?.[m.key]])]) {
      ageCorr[v[0]] = spearman(linked.map((s) => v[1](s) ?? null), ages)
    }
  }
  return { cells, pairs, hasAge, ageCorr }
}
