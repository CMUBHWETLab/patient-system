// 跨頁共用：依受試者編號把腕動儀、量表、用藥、深耕（ICOPE／APOE／抽血）資料串在一起
// 只用編號與數值；不讀取、不保存姓名
import { api } from '@/api'
import { METRICS, bestPerSubject, subjectKey, visitOf } from './watchStats.js'
import * as S from './scales.js'
import { CLASS_ORDER, CLASS_INFO, profileOf } from './polypharmacy.js'
import { groupOfCode } from './meds.js'
import { DOMAIN } from './watchMeaning.js'

/** 首頁設定的配戴率門檻（localStorage） */
export function wearMinSetting() {
  const t = String(localStorage.getItem('watch-wear-min') ?? '').trim()
  const n = Number(t)
  return t && Number.isFinite(n) && n > 0 && n <= 100 ? n : null
}

/** 載入指定來源（缺的來源回傳空值，不中斷）：want = ['watch', 'scale', 'cohort', 'meds'] */
export async function loadLinked(want) {
  const out = { watch: [], scale: null, cohort: null, meds: [] }
  const tasks = []
  if (want.includes('watch')) tasks.push(api.listWatchDatasets().then((v) => { out.watch = v || [] }).catch(() => {}))
  if (want.includes('scale')) tasks.push(api.getSetting('scale_data').then((v) => { out.scale = v ? JSON.parse(v) : null }).catch(() => {}))
  if (want.includes('cohort')) tasks.push(api.getSetting('cohort_data').then((v) => { out.cohort = v ? JSON.parse(v) : null }).catch(() => {}))
  if (want.includes('meds')) tasks.push(api.list('patient_meds').then((v) => { out.meds = v || [] }).catch(() => {}))
  await Promise.all(tasks)
  return out
}

/** 腕動儀：第 visit 次量測、每人取最好的一次 → Map(key → { ds, age, values }) */
export function watchByKey(datasets, visit = 1, wearMin = null) {
  const m = new Map()
  for (const ds of datasets || []) {
    const rows = (ds.rows || []).filter((r) => (r.visit ?? visitOf(r.code)) === visit && (wearMin == null || r.wear == null || r.wear >= wearMin))
    for (const r of bestPerSubject(rows)) {
      const k = subjectKey(r.code)
      if (!m.has(k)) m.set(k, { ds: ds.name, age: r.age ?? null, values: r.values || {} })
    }
  }
  return m
}
/** 有資料的腕動儀指標 */
export const watchVarsOf = (map) => METRICS.filter((x) => [...map.values()].some((w) => w.values[x.key] != null))

/** 量表：各量表的 baseline 那一筆 → Map(key → { psqi, npi, hamd }（各為 cv 或 undefined）) */
export function scaleBaselineByKey(scaleData) {
  const m = new Map()
  for (const sh of scaleData?.sheets || []) {
    const kind = sh.scale === 'psqi' ? 'psqi' : sh.scale === 'npiq' ? 'npi' : sh.scale === 'hamd' ? 'hamd' : null
    if (!kind) continue
    const total = kind === 'psqi' ? S.PSQI_TOTAL.get : kind === 'npi' ? S.NPI_SEV.get : S.HAMD_TOTAL.get
    for (const s of S.seriesOf(sh, total).subjects) {
      if (!s.t.baseline) continue
      const k = subjectKey(s.id)
      const o = m.get(k) || {}
      if (!o[kind]) o[kind] = s.t.baseline
      m.set(k, o)
    }
  }
  return m
}

/** 量表的完整時間序列（給 Spaghetti plot）：[{ id, key, group, kind, ser }]（每張工作表一筆） */
export function scaleSeriesList(scaleData) {
  const out = []
  for (const sh of scaleData?.sheets || []) {
    const kind = sh.scale === 'psqi' ? 'psqi' : sh.scale === 'npiq' ? 'npi' : sh.scale === 'hamd' ? 'hamd' : null
    if (!kind) continue
    const v = kind === 'psqi' ? S.PSQI_TOTAL : kind === 'npi' ? S.NPI_SEV : S.HAMD_TOTAL
    out.push({ group: sh.group, kind, v, name: sh.name, ser: S.seriesOf(sh, v.get) })
  }
  return out
}

/** 用藥：Map(key → profile（含 classes：Set）) */
export function medsByKey(records) {
  const m = new Map()
  for (const r of records || []) {
    const p = profileOf(r, groupOfCode(r.subject_code))
    m.set(subjectKey(r.subject_code), p)
  }
  return m
}
/** 用藥組成的 0/1 欄（藥理類別）：給 Jaccard 距離 */
export const MED_CLASSES = CLASS_ORDER
export const medClassGetters = () => MED_CLASSES.map((c) => (p) => (p ? (p.classes.has(c) ? 1 : 0) : null))
export const medClassLabel = (c) => CLASS_INFO[c]?.short || c

/** 深耕：某時間點 → Map(key → subject（含 bm）) */
export function cohortByKey(cohort, tp = 'P1') {
  const m = new Map()
  for (const s of cohort?.timepoints?.[tp] || []) m.set(subjectKey(s.id), s)
  return m
}

/** 編號字串的組別前綴（LLD／AD／MOHWB） */
export const groupOfKey = (k) => (String(k).match(/^(LLD|AD|MOHWB)/) || [])[1] || '其他'

// ---------- Mantel 的「面向」（節點）建構 ----------
// 受試者物件的共同欄位：w（腕動儀數值）、sc（{ psqi, npi, hamd } baseline cv）、med（用藥 profile）、bm（抽血數值）

const enough = (subs, f) => subs.filter(f).length >= 8

/** 量表、用藥、抽血面向；markers：深耕的生物標記清單（[{ key, label }]），抽血先取 log10（該項全部為正值時） */
export function clinicalSets(subs, { scales = ['psqi', 'npi', 'hamd'], meds = true, burden = false, markers = null } = {}) {
  const out = []
  if (scales.includes('psqi') && enough(subs, (s) => s.sc?.psqi)) out.push({ key: 'psqi', label: 'PSQI 分項（7 項）', color: '#4f46e5', get: S.PSQI_VARS.slice(1).map((v) => (s) => (s.sc?.psqi ? v.get(s.sc.psqi) : null)) })
  if (scales.includes('npi') && enough(subs, (s) => s.sc?.npi)) out.push({ key: 'npi', label: 'NPI-Q 次症候群（4 項）', color: '#a21caf', get: S.NPI_SUB_VARS.map((v) => (s) => (s.sc?.npi ? v.get(s.sc.npi) : null)) })
  if (scales.includes('hamd') && enough(subs, (s) => s.sc?.hamd)) out.push({ key: 'hamd', label: 'HAMD 六因素', color: '#be123c', get: S.HAMD_FACTOR_VARS.map((v) => (s) => (s.sc?.hamd ? v.get(s.sc.hamd) : null)) })
  if (meds && enough(subs, (s) => s.med)) out.push({ key: 'med', label: `用藥組成（${MED_CLASSES.length} 類）`, color: '#d97706', dist: 'jaccard', get: medClassGetters().map((g) => (s) => g(s.med)) })
  if (burden && enough(subs, (s) => s.med)) out.push({ key: 'burden', label: '用藥負荷（3 項）', color: '#92400e', get: [(s) => s.med?.n_uniq ?? null, (s) => s.med?.n_pim ?? null, (s) => s.med?.n_frid ?? null] })
  if (markers?.length && enough(subs, (s) => s.bm && Object.keys(s.bm).length)) {
    const lg = Object.fromEntries(markers.map((m) => { const v = subs.map((s) => s.bm?.[m.key]).filter((x) => x != null); return [m.key, v.length > 0 && v.every((x) => x > 0)] }))
    out.push({ key: 'bm', label: `血液生物標記（${markers.length} 項）`, color: '#0d9488', get: markers.map((m) => (s) => { const v = s.bm?.[m.key]; return v == null ? null : lg[m.key] ? Math.log10(v) : v }) })
  }
  return out
}

/** 腕動儀四大面向 */
export function watchDomainSets(subs) {
  const DOMS = [['sleep', '睡眠', '#4f46e5'], ['rhythm', '晝夜節律', '#0891b2'], ['activity', '身體活動', '#16a34a'], ['light', '光照', '#d97706']]
  return DOMS.map(([key, name, color]) => {
    const vars = METRICS.filter((m) => DOMAIN[m.key] === key && subs.some((s) => s.w?.[m.key] != null))
    return { key, label: `${name}（${vars.length} 項）`, color, get: vars.map((m) => (s) => s.w?.[m.key] ?? null), n: vars.length }
  }).filter((d) => d.n && enough(subs, (s) => s.w))
}
