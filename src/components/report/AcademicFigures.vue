<template>
  <div class="card af">
    <div class="af-bar">
      <div class="seg-control">
        <button v-for="t in tabs" :key="t.id" class="seg-btn" :class="{ active: tab === t.id }" @click="tab = t.id">{{ t.label }}</button>
      </div>
      <div class="spacer" />
      <div v-if="groupings.length > 1" class="af-tool">
        <span class="af-lbl">分組</span>
        <el-select v-model="gid" size="small" style="width: 150px">
          <el-option v-for="g in groupings" :key="g.id" :label="g.label" :value="g.id" />
        </el-select>
      </div>
      <button class="png" @click="download">PNG</button>
    </div>

    <!-- 各圖的選項 -->
    <div class="af-opts">
      <template v-if="tab === 'violin'">
        <span class="af-lbl">指標</span>
        <el-select v-model="vKey" size="small" filterable style="width: 190px"><el-option v-for="v in vars" :key="v.key" :label="v.label" :value="v.key" /></el-select>
      </template>
      <template v-else-if="tab === 'scatter'">
        <span class="af-lbl">X</span>
        <el-select v-model="sx" size="small" filterable style="width: 170px"><el-option v-for="v in vars" :key="v.key" :label="v.label" :value="v.key" /></el-select>
        <span class="af-lbl">Y</span>
        <el-select v-model="sy" size="small" filterable style="width: 170px"><el-option v-for="v in vars" :key="v.key" :label="v.label" :value="v.key" /></el-select>
        <el-checkbox v-model="logScale" size="small" :disabled="!canLog">對數座標（log10）</el-checkbox>
      </template>
      <template v-else-if="tab === 'roc'">
        <span class="af-lbl">目標組</span>
        <el-select v-model="rocPos" size="small" style="width: 140px"><el-option v-for="g in grp.groups" :key="g.name" :label="g.name" :value="g.name" /></el-select>
        <span class="af-lbl">對照組</span>
        <el-select v-model="rocNeg" size="small" style="width: 140px"><el-option v-for="g in grp.groups" :key="g.name" :label="g.name" :value="g.name" :disabled="g.name === rocPos" /></el-select>
        <span class="af-lbl">指標（最多 4 個）</span>
        <el-select v-model="rocKeys" size="small" multiple :multiple-limit="4" collapse-tags collapse-tags-tooltip style="width: 240px">
          <el-option v-for="v in vars" :key="v.key" :label="v.label" :value="v.key" />
        </el-select>
      </template>
      <span v-else class="muted">{{ tab === 'pca' ? `只用所有指標都有值的人；指標先${!logKeys.size ? '' : logKeys.size === vars.length ? '取 log10 再' : `（${logKeys.size} 項取 log10）`}標準化` : tabs.find((t) => t.id === tab)?.hint }}</span>
    </div>

    <div class="af-fig">
      <ViolinPlot v-if="tab === 'violin'" ref="figRef" :groups="violinGroups" :label="varOf(vKey)?.label" :unit="varOf(vKey)?.unit" :digits="varOf(vKey)?.digits ?? 2" :p-text="violinTest ? pText(violinTest.p) : ''" :p-sig="violinTest?.p < 0.05" />
      <RidgePlot v-else-if="tab === 'ridge'" ref="figRef" :rows="vars" :groups="ridgeGroups" :x-title="zTitle" />
      <RadarChart v-else-if="tab === 'radar'" ref="figRef" :axes="vars" :series="radarSeries" />
      <template v-else-if="tab === 'pca'">
        <PcaBiplot v-if="pcaRes" ref="figRef" :res="pcaRes" :groups="grp.groups" :labels="labelMap" />
        <el-empty v-else description="所有指標都有值的人少於 4 位，無法做 PCA" />
      </template>
      <ScatterMarginal v-else-if="tab === 'scatter'" ref="figRef" :points="scatterPts" :groups="grp.groups" :x-label="axisLabel(sx)" :y-label="axisLabel(sy)"
        :stat="scatterText" :stat-sig="!paired && scatterStat?.p < 0.05" />
      <template v-else-if="tab === 'roc'">
        <RocCurve v-if="rocCurves.length" ref="figRef" :curves="rocCurves" :title="`${rocPos} vs ${rocNeg}`" />
        <el-empty v-else description="請選擇目標組、對照組與至少一個指標（兩組各需 ≥ 2 人）" />
      </template>
    </div>
    <FigCaption :text="caption" />
  </div>
</template>

<script setup>
// 進階學術圖表（小提琴圖、山脊圖、雷達圖、PCA 雙標圖、散佈圖＋邊際密度、ROC 曲線），首頁與受試者指標分析共用
// 每張圖都附「解釋意義」的圖說，可複製到論文／報告
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import ViolinPlot from './ViolinPlot.vue'
import RidgePlot from './RidgePlot.vue'
import RadarChart from './RadarChart.vue'
import PcaBiplot from './PcaBiplot.vue'
import ScatterMarginal from './ScatterMarginal.vue'
import RocCurve from './RocCurve.vue'
import FigCaption from './FigCaption.vue'
import { spearman } from '@/lib/corr'
import { friedman, kruskalWallis, mannWhitney, wilcoxonSigned } from '@/lib/nonparam'
import { median, pca, quantile, roc } from '@/lib/multivar'
import { svgToPng } from '@/lib/svgPng'
import { corrStrength, pText, rhoText } from '@/lib/watchMeaning'

const props = defineProps({
  /** 指標：[{ key, label, unit, digits, log }]（log: false＝不取 log10） */
  vars: { type: Array, required: true },
  /** 受試者：[{ id, values: { key: 數值 }, ...其他分組用欄位 }] */
  subjects: { type: Array, required: true },
  /** 分組方式：[{ id, label, groups: [{ name, color }], groupOf: (subject) => 組名 | null, roc: [目標組, 對照組] }] */
  groupings: { type: Array, required: true },
  /** 指標的白話意義：key → { hi, lo }（數值較高／較低代表什麼） */
  meaning: { type: Function, default: () => null },
  /** 不想解釋的「本來就相關」配對（例如比值與其分子） */
  trivialPair: { type: Function, default: () => false },
  /** 山脊圖、雷達圖、PCA 先取 log10（只對全部為正數的指標；適合偏態的血液生物標記） */
  logTransform: { type: Boolean, default: false },
  /** 重複量測：分組＝時間點，subjects 為「受試者 × 時間點」的紀錄，需帶 pid（受試者編號）；檢定改用 Wilcoxon 符號等級／Friedman，不顯示 ROC */
  paired: { type: Boolean, default: false },
  filePrefix: { type: String, default: '學術圖表' },
  dpi: { type: Number, default: 500 }
})

const TABS = [
  { id: 'violin', label: '小提琴圖', hint: '' },
  { id: 'ridge', label: '山脊圖', hint: '所有指標標準化成 z 分數後，各組分布疊在同一列比較' },
  { id: 'radar', label: '雷達圖', hint: '各組在所有指標的中位數 z 分數輪廓' },
  { id: 'pca', label: 'PCA 雙標圖', hint: '' },
  { id: 'scatter', label: '散佈圖＋邊際密度', hint: '' },
  { id: 'roc', label: 'ROC 曲線', hint: '' }
]
const tab = ref('violin')
const gid = ref(props.groupings[0]?.id)
watch(() => props.groupings, (l) => { if (!l.some((g) => g.id === gid.value)) gid.value = l[0]?.id })
const grp = computed(() => props.groupings.find((g) => g.id === gid.value) || props.groupings[0] || { groups: [], groupOf: () => null })
const tabs = computed(() => TABS.filter((t) => t.id !== 'roc' || (!props.paired && grp.value.groups.length >= 2)))

const varOf = (k) => props.vars.find((v) => v.key === k)
const labelMap = computed(() => Object.fromEntries(props.vars.map((v) => [v.key, v.label])))
const grouped = computed(() => props.subjects.map((s) => ({ ...s, group: grp.value.groupOf(s) })).filter((s) => s.group && grp.value.groups.some((g) => g.name === s.group)))
const valsOf = (gname, key) => grouped.value.filter((s) => s.group === gname).map((s) => s.values[key]).filter((v) => v != null && Number.isFinite(v))
const comp = (s) => s?.replace(/越/g, '較')
const hi = (k) => comp(props.meaning(k)?.hi)
const lo = (k) => comp(props.meaning(k)?.lo)
const fmtV = (k, v) => (v == null ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: varOf(k)?.digits ?? 2, maximumFractionDigits: varOf(k)?.digits ?? 2 }))
const zTxt = (z) => (z >= 0 ? '+' : '−') + Math.abs(z).toFixed(2)
// 中文句子裡的英數名稱前後加空格（例如「在 NRGN」、「ε2 carrier 最高」）
const L = (t) => (/^[A-Za-z0-9ε]/.test(t || '') ? ' ' + t : t || '')
const Rr = (t) => (/[A-Za-z0-9)]$/.test(t || '') ? t + ' ' : t || '')
const B = (t) => L(Rr(t))
const qTxt = (v) => (v == null ? '—' : v < 0.001 ? '< .001' : v.toFixed(3).replace(/^0/, ''))

function groupTest(arrs) {
  const a = arrs.filter((x) => x.length >= 2)
  if (a.length < 2) return null
  if (a.length === 2) {
    const r = mannWhitney(a[0], a[1])
    return r ? { name: 'Mann–Whitney U', p: r.p } : null
  }
  const r = kruskalWallis(a)
  return r ? { name: 'Kruskal–Wallis', p: r.p } : null
}

/** 各組比較：獨立樣本用 Mann–Whitney／Kruskal–Wallis；重複量測（paired）依 pid 配對，用 Wilcoxon 符號等級／Friedman（只用各時間點都有值的人） */
function testOf(valueOf) {
  const G = grp.value.groups.map((g) => g.name)
  const ok = (v) => v != null && Number.isFinite(v)
  if (!props.paired) return groupTest(G.map((g) => grouped.value.filter((s) => s.group === g).map(valueOf).filter(ok)))
  const by = new Map()
  grouped.value.forEach((s) => {
    const v = valueOf(s)
    if (!ok(v)) return
    if (!by.has(s.pid)) by.set(s.pid, {})
    by.get(s.pid)[s.group] = v
  })
  const ms = [...by.values()]
  const present = G.filter((g) => ms.some((m) => m[g] != null))
  if (present.length < 2) return null
  const rows = ms.filter((m) => present.every((g) => m[g] != null)).map((m) => present.map((g) => m[g]))
  if (rows.length < 3) return null
  if (present.length === 2) {
    const w = wilcoxonSigned(rows)
    return w ? { name: 'Wilcoxon 符號等級檢定', p: w.p, n: rows.length } : null
  }
  const f = friedman(rows)
  return f ? { name: 'Friedman 檢定', p: f.p, n: rows.length } : null
}
const pairedNote = (t) => (props.paired && t?.n ? `，配對 n = ${t.n}` : '')

// ---------- 小提琴圖 ----------
const vKey = ref(props.vars[0]?.key)
watch(() => props.vars, (l) => { if (!l.some((v) => v.key === vKey.value)) vKey.value = l[0]?.key }, { immediate: true })
const violinGroups = computed(() => grp.value.groups.map((g) => ({
  ...g, points: grouped.value.filter((s) => s.group === g.name && s.values[vKey.value] != null).map((s) => ({ id: s.id, v: s.values[vKey.value] }))
})))
const violinTest = computed(() => testOf((s) => s.values[vKey.value]))

// ---------- z 分數（全部受試者合併標準化） ----------
// 取 log10 的指標（logTransform 開啟、且全部為正數）
const logKeys = computed(() => new Set(props.logTransform ? props.vars.filter((v) => v.log !== false && grouped.value.every((s) => s.values[v.key] == null || s.values[v.key] > 0)).map((v) => v.key) : []))
// 說明文字：全部取 log10 →「取 log10 後」；只有部分 →「其中 N 項取 log10 後」
const logWord = computed(() => (!logKeys.value.size ? '' : logKeys.value.size === props.vars.length ? '取 log10 後' : `（其中 ${logKeys.value.size} 項取 log10）`))
const tv = (k, v) => (logKeys.value.has(k) ? Math.log10(v) : v)
// 穩健 z 分數：以全部受試者的中位數與 IQR／1.349 標準化（偏態資料用平均與 SD 會讓所有組的中位數都偏負）
const zp = computed(() => Object.fromEntries(props.vars.map((v) => {
  const x = grouped.value.map((s) => s.values[v.key]).filter((y) => y != null && Number.isFinite(y)).map((y) => tv(v.key, y)).sort((a, b) => a - b)
  if (!x.length) return [v.key, { m: 0, s: 1 }]
  const iqr = quantile(x, 0.75) - quantile(x, 0.25)
  const m = x.reduce((a, b) => a + b, 0) / x.length
  const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1))
  return [v.key, { m: quantile(x, 0.5), s: iqr / 1.349 || sd || 1 }]
})))
const zOf = (k, v) => (tv(k, v) - zp.value[k].m) / zp.value[k].s
const zTitle = computed(() => `穩健 z 分數（${logWord.value ? logWord.value.replace(/^（|）$/g, '') + '，' : ''}以全部受試者的中位數與 IQR 標準化；0 = 整體中位數）`)
const extremeN = computed(() => ridgeGroups.value.reduce((s, g) => s + Object.values(g.z).flat().filter((z) => Math.abs(z) > 3.5).length, 0))
const ridgeGroups = computed(() => grp.value.groups.map((g) => ({ ...g, z: Object.fromEntries(props.vars.map((v) => [v.key, valsOf(g.name, v.key).map((x) => zOf(v.key, x))])) })))
const medZ = computed(() => Object.fromEntries(grp.value.groups.map((g) => [g.name, Object.fromEntries(props.vars.map((v) => {
  const z = valsOf(g.name, v.key).map((x) => zOf(v.key, x))
  return [v.key, z.length ? median(z) : null]
}))])))
const radarSeries = computed(() => grp.value.groups.filter((g) => valsOf(g.name, props.vars[0]?.key).length || props.vars.some((v) => valsOf(g.name, v.key).length))
  .map((g) => ({ name: g.name, color: g.color, vals: props.vars.map((v) => medZ.value[g.name][v.key] ?? 0) })))

// ---------- PCA ----------
const pcaRes = computed(() => pca(grouped.value.map((s) => ({ ...s, values: Object.fromEntries(props.vars.map((v) => [v.key, s.values[v.key] == null ? null : tv(v.key, s.values[v.key])])) })), props.vars.map((v) => v.key)))

// ---------- 散佈圖 ----------
const sx = ref('')
const sy = ref('')
const logScale = ref(props.logTransform)
/** 預設：最強的「不同指標」相關 */
function strongestPair() {
  let best = null
  for (let i = 0; i < props.vars.length; i++) {
    for (let j = i + 1; j < props.vars.length; j++) {
      const a = props.vars[i].key, b = props.vars[j].key
      if (props.trivialPair(a, b)) continue
      const r = spearman(grouped.value.map((s) => s.values[a] ?? null), grouped.value.map((s) => s.values[b] ?? null))
      if (r && (!best || Math.abs(r.rho) > Math.abs(best.r.rho))) best = { a, b, r }
    }
  }
  return best
}
let varSig = ''
watch([() => props.vars, () => props.subjects], () => {
  const sig = props.vars.map((v) => v.key).join('|')
  const changed = sig !== varSig
  varSig = sig
  if (changed || !varOf(sx.value) || !varOf(sy.value)) {
    const b = strongestPair()
    sx.value = b?.a || props.vars[0]?.key
    sy.value = b?.b || props.vars[1]?.key
  }
}, { immediate: true })
// 可取對數的軸：全部為正數、且不是標示 log: false 的指標（例如腕動儀指標）
const canLogKey = (k) => varOf(k)?.log !== false && grouped.value.every((s) => s.values[k] == null || s.values[k] > 0)
const canLog = computed(() => [sx.value, sy.value].some(canLogKey))
watch(canLog, (v) => { logScale.value = v ? props.logTransform : false })
const logAxis = (k) => logScale.value && canLogKey(k)
const tf = (k, v) => (logAxis(k) ? Math.log10(v) : v)
const axisLabel = (k) => {
  const v = varOf(k)
  if (!v) return ''
  const base = v.unit ? `${v.label}（${v.unit}）` : v.label
  return logAxis(k) ? `log10 ${base}` : base
}
const scatterPts = computed(() => grouped.value.filter((s) => s.values[sx.value] != null && s.values[sy.value] != null).map((s) => ({
  id: s.id, group: s.group, x: tf(sx.value, s.values[sx.value]), y: tf(sy.value, s.values[sy.value]), rawX: fmtV(sx.value, s.values[sx.value]), rawY: fmtV(sy.value, s.values[sy.value])
})))
const scatterStat = computed(() => spearman(grouped.value.map((s) => s.values[sx.value] ?? null), grouped.value.map((s) => s.values[sy.value] ?? null)))
// 圖上的統計文字：配對時分組列出（同一人重複出現，不合併計算）
const scatterText = computed(() => {
  if (!props.paired) return scatterStat.value ? `Spearman ρ = ${rhoText(scatterStat.value.rho)}，${pText(scatterStat.value.p)}，n = ${scatterStat.value.n}` : ''
  return grp.value.groups.map((g) => {
    const sub = grouped.value.filter((x) => x.group === g.name)
    const r = spearman(sub.map((x) => x.values[sx.value] ?? null), sub.map((x) => x.values[sy.value] ?? null))
    return r ? `${g.name} ρ = ${rhoText(r.rho)}` : null
  }).filter(Boolean).join('｜')
})

// ---------- ROC ----------
const rocPos = ref('')
const rocNeg = ref('')
const rocKeys = ref([])
const ROC_COLORS = ['#4f46e5', '#dc2626', '#059669', '#d97706']
function rocOf(k, pos = rocPos.value, neg = rocNeg.value) {
  const P = valsOf(pos, k), N = valsOf(neg, k)
  let r = roc(P, N)
  if (!r) return null
  let dir = 'high'
  if (r.auc < 0.5) { r = roc(P.map((v) => -v), N.map((v) => -v)); dir = 'low' }
  return { ...r, dir, cut: dir === 'low' ? -r.best.cut : r.best.cut }
}
function resetRoc() {
  const g = grp.value
  const names = g.groups.map((x) => x.name)
  rocPos.value = g.roc?.[0] && names.includes(g.roc[0]) ? g.roc[0] : names[0] || ''
  rocNeg.value = g.roc?.[1] && names.includes(g.roc[1]) ? g.roc[1] : names.find((n) => n !== rocPos.value) || ''
}
watch(grp, resetRoc, { immediate: true })
watch([rocPos, rocNeg, () => props.vars, () => props.subjects], () => {
  if (rocNeg.value === rocPos.value) rocNeg.value = grp.value.groups.map((x) => x.name).find((n) => n !== rocPos.value) || ''
  const ranked = props.vars.map((v) => ({ k: v.key, r: rocOf(v.key) })).filter((x) => x.r).sort((a, b) => b.r.auc - a.r.auc)
  rocKeys.value = ranked.slice(0, 3).map((x) => x.k)
}, { immediate: true })
const rocCurves = computed(() => rocKeys.value.map((k, i) => {
  const r = rocOf(k)
  if (!r) return null
  const sign = r.dir === 'low' ? '≤' : '≥'
  return {
    key: k, label: varOf(k)?.label || k, color: ROC_COLORS[i % 4], pts: r.pts, best: r.best, r,
    aucText: `${r.auc.toFixed(2).replace(/^0/, '')} [${r.lo.toFixed(2).replace(/^0/, '')}–${r.hi.toFixed(2).replace(/^0/, '')}]`,
    cutText: `${varOf(k)?.label} ${sign} ${fmtV(k, r.cut)}${varOf(k)?.unit ? ' ' + varOf(k).unit : ''}`
  }
}).filter(Boolean))

// ---------- 圖說 ----------
const caption = computed(() => {
  const G = grp.value.groups
  const nTot = grouped.value.length
  if (!nTot) return ''
  if (tab.value === 'violin') {
    const k = vKey.value, v = varOf(k)
    if (!v) return ''
    const parts = G.map((g) => {
      const x = valsOf(g.name, k).sort((a, b) => a - b)
      return x.length ? { g: g.name, n: x.length, med: quantile(x, 0.5), q1: quantile(x, 0.25), q3: quantile(x, 0.75) } : null
    }).filter(Boolean)
    if (!parts.length) return ''
    const u = v.unit ? ` ${v.unit}` : ''
    let s = `${v.label} 的分布（小提琴圖）：` + parts.map((p) => `${p.g} 中位數 ${fmtV(k, p.med)}${u}（IQR ${fmtV(k, p.q1)}–${fmtV(k, p.q3)}，n = ${p.n}）`).join('、') + '。'
    const t = violinTest.value
    if (t && parts.length >= 2) {
      const top = [...parts].sort((a, b) => b.med - a.med)
      if (t.p < 0.05) s += `${Rr(top[0].g)}最高、${Rr(top[top.length - 1].g)}最低，組間差異達顯著（${t.name}，${pText(t.p)}${pairedNote(t)}）${hi(k) ? `，代表${B(top[0].g)}${hi(k)}` : ''}。`
      else s += `各組分布大致重疊，差異未達顯著（${t.name}，${pText(t.p)}${pairedNote(t)}）。`
    }
    return s + '小提琴外形為核密度估計（越寬代表該數值附近的人越多），內部黑色細盒為四分位距、白點為中位數，' + (props.paired ? '每個點為一位受試者在該時間點的分數；檢定只用各時間點都有資料的受試者（配對）。' : '每個點為一位受試者。')
  }
  if (tab.value === 'ridge') {
    const lines = G.map((g) => {
      const zs = props.vars.map((v) => ({ k: v.key, label: v.label, z: medZ.value[g.name][v.key] })).filter((x) => x.z != null)
      const up = zs.filter((x) => x.z >= 0.3).sort((a, b) => b.z - a.z).slice(0, 3)
      const dn = zs.filter((x) => x.z <= -0.3).sort((a, b) => a.z - b.z).slice(0, 3)
      if (!up.length && !dn.length) return `${Rr(g.name)}各指標都接近整體中位數`
      const seg = []
      if (up.length) seg.push(`${up.map((x) => `${x.label}（z = ${zTxt(x.z)}）`).join('、')}偏高`)
      if (dn.length) seg.push(`${dn.map((x) => `${x.label}（z = ${zTxt(x.z)}）`).join('、')}偏低`)
      const mean = [...up.slice(0, 2).map((x) => hi(x.k)), ...dn.slice(0, 2).map((x) => lo(x.k))].filter(Boolean)
      return `${Rr(g.name)}在${L(seg.join('，在 '))}${mean.length ? `，代表${L(mean.join('、'))}` : ''}`
    })
    return `以全部${props.paired ? `紀錄（${nTot} 筆，受試者 × 時間點）` : `受試者（n = ${nTot}）`}的中位數與四分位距將 ${props.vars.length} 項指標${logWord.value}標準化為穩健 z 分數，比較各組分布（山脊圖；短直線為各組中位數）：` +
      lines.join('；') + `。z = 0 代表與整體中位數相同，|z| ≥ 0.3 才列出${extremeN.value ? `；另有 ${extremeN.value} 個 |z| > 3.5 的極端值未畫入密度曲線` : ''}。`
  }
  if (tab.value === 'radar') {
    const ser = radarSeries.value
    if (ser.length < 2) return ''
    const diffs = props.vars.map((v, i) => {
      const vals = ser.map((x) => ({ g: x.name, z: x.vals[i] }))
      const top = vals.reduce((m, x) => (x.z > m.z ? x : m)), bot = vals.reduce((m, x) => (x.z < m.z ? x : m))
      return { k: v.key, label: v.label, top, bot, d: top.z - bot.z }
    }).sort((a, b) => b.d - a.d)
    const big = diffs.filter((x) => x.d >= 0.3).slice(0, 4)
    let s = `雷達圖呈現各組在 ${props.vars.length} 項指標的中位數穩健 z 分數輪廓（${!logWord.value ? '' : logWord.value.startsWith('（') ? logWord.value.replace(/^（|）$/g, '') + '、標準化，' : '取 log10 後標準化，'}虛線圓為整體中位數 z = 0，越往外代表越高；${props.paired ? `${nTot} 筆紀錄` : `n = ${nTot}`}）。`
    if (!big.length) return s + '各組輪廓大致重疊，各指標的組間差距都小於 0.3 個標準化單位，代表整體型態相近。'
    s += '組間輪廓差距最大的是 ' + big.map((x) => `${x.label}（${x.top.g} z = ${zTxt(x.top.z)} vs ${x.bot.g} z = ${zTxt(x.bot.z)}）`).join('、') + '。'
    const byTop = {}
    big.forEach((x) => { const m = hi(x.k); if (m) (byTop[x.top.g] ||= []).push(m) })
    const mean = Object.entries(byTop).map(([g, ms]) => `${Rr(g)}${ms.join('、')}`)
    return s + (mean.length ? `也就是${L(mean.join('；'))}。` : '') + '雷達圖用於呈現整體型態；個別指標是否有顯著差異請見小提琴圖與組間比較表。'
  }
  if (tab.value === 'pca') {
    const r = pcaRes.value
    if (!r) return ''
    const desc = (pc) => {
      const L = r.keys.map((k, j) => ({ k, label: labelMap.value[k], l: r.loadings[j][pc] })).sort((a, b) => Math.abs(b.l) - Math.abs(a.l))
      const strong = L.filter((x) => Math.abs(x.l) >= 0.5)
      const use = strong.length ? strong.slice(0, 4) : L.slice(0, 3)
      const pos = use.filter((x) => x.l > 0).map((x) => x.label), neg = use.filter((x) => x.l < 0).map((x) => x.label)
      return `${pos.length ? pos.join('、') : ''}${pos.length && neg.length ? '，並與 ' : ''}${neg.length ? neg.join('、') + (pos.length ? ' 反向' : '（反向）') : ''}`
    }
    let s = `主成分分析（PCA；${r.n} ${props.paired ? '筆（受試者 × 時間點）' : '位'}所有指標皆有值者，${r.keys.length} 項指標${logWord.value}標準化）：PC1 與 PC2 分別解釋 ${r.explained[0].toFixed(1)}% 與 ${r.explained[1].toFixed(1)}% 的變異。`
    s += `PC1 主要由 ${desc(0)} 組成；PC2 主要反映 ${desc(1)}。`
    if (r.explained[0] + r.explained[1] < 50) s += `前兩個主成分合計僅 ${(r.explained[0] + r.explained[1]).toFixed(1)}%，表示指標之間沒有單一主導的共同變化方向。`
    const sc = new Map(r.scores.map((p) => [p.id, p]))
    const t1 = testOf((x) => sc.get(x.id)?.x ?? null)
    const t2 = testOf((x) => sc.get(x.id)?.y ?? null)
    if (t1 && t2) {
      const sig = [[t1, 'PC1', 'x'], [t2, 'PC2', 'y']].filter(([t]) => t.p < 0.05)
      if (sig.length) {
        s += sig.map(([t, pc, ax]) => {
          const meds = G.map((g) => ({ g: g.name, m: median(r.scores.filter((p) => p.group === g.name).map((p) => p[ax])) })).filter((x) => x.m != null).sort((a, b) => b.m - a.m)
          return `各組在 ${pc} 分數有顯著差異（${t.name}，${pText(t.p)}），${Rr(meds[0].g)}最高`
        }).join('；') + '，代表組別之間的差異主要落在這個主成分代表的指標組合上。'
      } else s += `各組在 PC1（${pText(t1.p)}）與 PC2（${pText(t2.p)}）皆無顯著差異，各組橢圓大幅重疊，代表整體指標型態相近。`
    }
    return s + '虛線橢圓為各組 68% 信賴橢圓，箭頭為負荷量最大的指標（箭頭越長、對主成分的貢獻越大；同方向的指標彼此正相關）。'
  }
  if (tab.value === 'scatter') {
    const r = scatterStat.value, a = varOf(sx.value), b = varOf(sy.value)
    if (!r || !a || !b) return ''
    let s = props.paired
      ? `同一位受試者在各時間點重複出現，因此不合併計算 ${a.label} 與 ${b.label} 的相關，改為分時間點計算（Spearman ρ）。`
      : r.p < 0.05
      ? `${a.label} 與 ${b.label} 呈${corrStrength(r.rho)}${r.rho > 0 ? '正' : '負'}相關（Spearman ρ = ${rhoText(r.rho)}，${pText(r.p)}，n = ${r.n}）：${a.label} 越高的人，${b.label} 往往越${r.rho > 0 ? '高' : '低'}` +
        (props.meaning(sx.value)?.hi && props.meaning(sy.value) ? `，也就是${L(props.meaning(sx.value).hi)}的人，${r.rho > 0 ? props.meaning(sy.value).hi : props.meaning(sy.value).lo}` : '') + '。'
      : `${a.label} 與 ${b.label} 沒有顯著相關（Spearman ρ = ${rhoText(r.rho)}，${pText(r.p)}，n = ${r.n}）。`
    if (G.length >= 2) {
      const per = G.map((g) => {
        const sub = grouped.value.filter((x) => x.group === g.name)
        const rr = spearman(sub.map((x) => x.values[sx.value] ?? null), sub.map((x) => x.values[sy.value] ?? null))
        return rr ? `${g.name} ρ = ${rhoText(rr.rho)}（${pText(rr.p)}）` : null
      }).filter(Boolean)
      if (per.length) s += `分組來看：${per.join('、')}。`
    }
    return s + `實線為線性迴歸、灰帶為 95% 信賴區間${logAxis(sx.value) && logAxis(sy.value) ? '（兩軸取 log10）' : logAxis(sx.value) || logAxis(sy.value) ? `（${varOf(logAxis(sx.value) ? sx.value : sy.value)?.label} 取 log10）` : ''}，上方與右側為各組的邊際密度。相關性不代表因果關係。`
  }
  if (tab.value === 'roc') {
    const cs = rocCurves.value
    if (!cs.length) return ''
    const nP = cs[0].r.nPos, nN = cs[0].r.nNeg
    const grade = (a) => (a >= 0.9 ? '極佳' : a >= 0.8 ? '良好' : a >= 0.7 ? '尚可' : a >= 0.6 ? '偏弱' : '幾乎無法區分')
    const best = [...cs].sort((a, b) => b.r.auc - a.r.auc)[0]
    let s = `以單一指標區分${L(rocPos.value)}（n = ${nP}）與${L(rocNeg.value)}（n = ${nN}）的 ROC 曲線：` +
      cs.map((c) => `${c.label} AUC = ${c.aucText.replace(' [', '（95% CI ').replace(']', '）')}`).join('、') + '。'
    s += `區辨力最好的是 ${best.label}（${grade(best.r.auc)}），${best.r.dir === 'low' ? '數值越低' : '數值越高'}的人越可能屬於${L(rocPos.value)}；` +
      `最佳切點（Youden）為 ${best.cutText}，敏感度 ${(best.best.tpr * 100).toFixed(0)}%、特異度 ${((1 - best.best.fpr) * 100).toFixed(0)}%` +
      `${(best.r.dir === 'low' ? lo(best.key) : hi(best.key)) ? `，也就是${L(best.r.dir === 'low' ? lo(best.key) : hi(best.key))}的人較可能屬於${L(rocPos.value)}` : ''}。`
    if (best.r.lo <= 0.5) s += '其 95% 信賴區間包含 0.5，區辨力未達統計顯著。'
    if (Math.min(nP, nN) < 30) s += `樣本數小（較少的一組 n = ${Math.min(nP, nN)}），切點與 AUC 僅供探索，需以獨立樣本驗證。`
    return s + `AUC 的 95% CI 以 Hanley–McNeil 法估計${cs.some((c) => c.r.dir === 'low') ? '；AUC 低於 0.5 的指標已反轉方向（以數值越低越像目標組計算）' : ''}。`
  }
  return ''
})

// ---------- 下載 PNG ----------
const figRef = ref()
async function download() {
  const el = figRef.value?.svg
  if (!el) return ElMessage.error('找不到圖表，請稍後再試')
  const name = { violin: `小提琴圖_${varOf(vKey.value)?.label}`, ridge: '山脊圖', radar: '雷達圖', pca: 'PCA雙標圖', scatter: `散佈圖_${varOf(sx.value)?.label}_vs_${varOf(sy.value)?.label}`, roc: `ROC_${rocPos.value}_vs_${rocNeg.value}` }[tab.value]
  try {
    await svgToPng(el, `${props.filePrefix}_${grp.value.label || ''}_${name}_${props.dpi}dpi.png`.replace(/[\\/:*?"<>|\s]+/g, '_'), props.dpi)
  } catch (e) {
    ElMessage.error('圖片產生失敗：' + e.message)
  }
}
</script>

<style scoped>
.af-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.af-opts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-height: 30px; margin-bottom: 10px; }
.af-tool { display: flex; align-items: center; gap: 6px; }
.af-lbl { font-size: 12px; font-weight: 700; color: var(--text-light); }
.af-fig { width: 100%; overflow-x: auto; padding: 6px 0; }
</style>
