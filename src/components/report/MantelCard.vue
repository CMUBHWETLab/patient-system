<template>
  <!-- Mantel 相關性檢定：圖（熱圖＋連線）＋顯著結果表＋圖說；在背景執行緒計算 -->
  <div class="grid-heat">
    <div class="card">
      <div class="card-head">
        <div>
          <h3 class="card-title">{{ title }}</h3>
          <p class="card-sub">{{ sub }}</p>
        </div>
        <button class="png" :disabled="!ready" @click="exportPng">PNG</button>
      </div>
      <div v-if="busy" v-loading="true" class="mt-busy" element-loading-text="Mantel 檢定計算中（999 次置換）…" />
      <div v-else-if="!nodes.length" class="callout">資料不足：每個面向至少需要 8 位同時有兩邊資料的受試者，才能做 Mantel 檢定。</div>
      <div v-else class="svg-box">
        <MantelPlot ref="plotRef" :labels="labels" :corr="corr" :nodes="nodes" :links="links" />
      </div>
      <FigCaption v-if="ready" :text="caption" />
    </div>
    <div class="card">
      <div class="card-head">
        <h3 class="card-title">Mantel 檢定結果（p &lt; .05）</h3>
        <button class="png" :disabled="!ready" @click="exportExcel">Excel</button>
      </div>
      <p class="card-sub">{{ method }}；q 為 {{ tested.length }} 組檢定的 BH-FDR 校正。Excel 會列出全部組合。</p>
      <div class="table-wrap mt-list">
        <table>
          <thead><tr><th>{{ nodeName }} × {{ targetName }}</th><th class="num">n</th><th class="num">Mantel r</th><th class="num">p</th><th class="num">q</th></tr></thead>
          <tbody>
            <tr v-for="l in sig" :key="l.node + '-' + l.target">
              <td>{{ l.nodeLabel }} × {{ labels[l.target] }}</td>
              <td class="num">{{ l.n }}</td>
              <td class="num">{{ l.r.toFixed(3) }}</td>
              <td class="num">{{ pq(l.p) }}</td>
              <td class="num">{{ pq(l.q) }}</td>
            </tr>
            <tr v-if="ready && !sig.length"><td colspan="5" class="muted">沒有 p &lt; .05 的組合</td></tr>
            <tr v-if="busy"><td colspan="5" class="muted">計算中…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import MantelPlot from './MantelPlot.vue'
import FigCaption from './FigCaption.vue'
import { spearman } from '@/lib/corr'
import { bh } from '@/lib/nonparam'
import { svgToPng } from '@/lib/svgPng'
import { saveBlob } from '@/lib/download'

const props = defineProps({
  title: { type: String, required: true },
  sub: { type: String, default: '' },
  file: { type: String, required: true },        // 下載檔名
  subjects: { type: Array, required: true },
  sets: { type: Array, required: true },          // [{ key, label, color, dist?, get: [fn], filter? }]
  targets: { type: Array, required: true },       // [{ key, label, get }]
  logTargets: { type: Boolean, default: false },  // 全部為正值的目標變項先取 log10
  nodeName: { type: String, default: '面向' },
  targetName: { type: String, default: '指標' },
  population: { type: String, default: '受試者' } // 圖說開頭，例如「LLD 受試者」
})

const pq = (v) => (v == null ? '—' : v < 0.001 ? '<.001' : v.toFixed(3).replace(/^0/, ''))
const pText = (p) => (p < 0.001 ? 'p < .001' : `p = ${p.toFixed(3).replace(/^0/, '')}`)

// 目標變項：可取 log10
const tgs = computed(() => props.targets.map((t, i) => {
  const vals = props.subjects.map((s) => t.get(s)).filter((v) => v != null && Number.isFinite(v))
  const lg = props.logTargets && vals.length > 0 && vals.every((v) => v > 0)
  return { ...t, index: i, log: lg, val: (s) => { const v = t.get(s); return v == null || !Number.isFinite(v) ? null : lg ? Math.log10(v) : v } }
}))
const labels = computed(() => props.targets.map((t) => t.label))
const corr = computed(() => {
  const cols = props.targets.map((t) => props.subjects.map((s) => { const v = t.get(s); return v == null || !Number.isFinite(v) ? null : v }))
  return cols.map((a, i) => cols.map((b, j) => (i === j ? null : spearman(a, b))))
})
const method = computed(() => (props.sets.some((s) => s.dist === 'jaccard')
  ? '用藥組成以藥理類別有無算 Jaccard 距離，其他面向標準化後算歐氏距離'
  : '各面向指標標準化後算受試者間歐氏距離') + (props.logTargets ? '；目標變項（正值者）先取 log10' : '') + '；999 次置換（單尾）')

// ---------- 背景計算 ----------
const results = ref([])
const busy = ref(false)
let worker = null
let token = 0
function run() {
  const jobs = []
  const meta = []
  for (const st of props.sets) {
    for (const tg of tgs.value) {
      const X = [], y = []
      for (const s of props.subjects) {
        if (st.filter && !st.filter(s)) continue
        const yv = tg.val(s)
        if (yv == null) continue
        const x = st.get.map((g) => g(s))
        if (x.some((v) => v == null || !Number.isFinite(v))) continue
        X.push(x); y.push(yv)
      }
      const id = meta.length
      meta.push({ node: st.key, nodeLabel: st.label, target: tg.index, n: X.length })
      if (X.length >= 8) jobs.push({ id, dist: st.dist || 'euclid', X, y })
    }
  }
  const my = ++token
  if (!jobs.length) { results.value = meta.map((m) => ({ ...m, r: null, p: null, q: null })); busy.value = false; return }
  busy.value = true
  worker ||= new Worker(new URL('../../lib/mantel.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = (e) => {
    if (e.data.token !== token) return
    const by = new Map(e.data.out.map((o) => [o.id, o]))
    const rs = meta.map((m, i) => ({ ...m, r: by.get(i)?.r ?? null, p: by.get(i)?.p ?? null, q: null }))
    const t = rs.filter((l) => l.p != null)
    bh(t.map((l) => l.p)).forEach((q, i) => { t[i].q = q })
    results.value = rs
    busy.value = false
  }
  worker.onerror = (e) => { busy.value = false; ElMessage.error('Mantel 檢定計算失敗：' + (e.message || '')) }
  worker.postMessage({ token: my, jobs })
}
watch(() => [props.subjects, props.sets, props.targets], run, { immediate: true })
onBeforeUnmount(() => worker?.terminate())

const tested = computed(() => results.value.filter((l) => l.p != null))
const ready = computed(() => !busy.value && tested.value.length > 0)
const nodes = computed(() => (busy.value ? [] : props.sets.filter((s) => tested.value.some((l) => l.node === s.key)).map((s) => ({ key: s.key, label: s.label, color: s.color }))))
const links = computed(() => tested.value)
const sig = computed(() => tested.value.filter((l) => l.p < 0.05).sort((a, b) => a.p - b.p || b.r - a.r))

const caption = computed(() => {
  const ns = nodes.value
  const nRange = (() => { const v = tested.value.map((l) => l.n); return Math.min(...v) === Math.max(...v) ? `n = ${v[0]}` : `n = ${Math.min(...v)}–${Math.max(...v)}` })()
  let t = `Mantel 檢定以${props.population}（${nRange}，依各組合同時有兩邊資料的人數）比較 ${ns.length} 個${props.nodeName}（${ns.map((n) => n.label).join('、')}）× ${labels.value.length} 項${props.targetName}共 ${tested.value.length} 組：` +
    `若「某${props.nodeName}整體越相似的受試者，某項${props.targetName}也越接近」，Mantel r 就越大。`
  const s = sig.value
  if (!s.length) t += `所有組合皆未達顯著（p ≥ .05），表示在此樣本中兩者沒有明顯對應。`
  else {
    const by = {}
    for (const l of s) (by[l.nodeLabel] ||= []).push(l)
    t += Object.entries(by).map(([nd, ls]) => `${nd.replace(/（.*/, '')}與 ${ls.slice(0, 4).map((l) => `${labels.value[l.target]}（r = ${l.r.toFixed(2)}，${pText(l.p)}）`).join('、')}${ls.length > 4 ? ` 等 ${ls.length} 項` : ''}`).join('；') + ' 有顯著關聯'
    const fdr = s.filter((l) => l.q < 0.05)
    t += fdr.length ? `，其中 ${fdr.length} 組在 FDR 校正後仍顯著。` : '，但 FDR 校正後皆未達顯著，宜視為探索性結果。'
  }
  t += `右上三角熱圖為${props.targetName}之間的 Spearman 相關。`
  const noLog = props.logTargets ? tgs.value.filter((x) => !x.log).map((x) => x.label) : []
  if (noLog.length && noLog.length < tgs.value.length) t += `（${noLog.join('、')} 含 0 或負值，未取 log10。）`
  return t
})

// ---------- 下載 ----------
const plotRef = ref()
const safe = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, '_')
async function exportPng() {
  if (!plotRef.value?.svg) return
  try { await svgToPng(plotRef.value.svg, `${safe(props.file)}_Mantel相關性檢定圖_500dpi.png`, 500) } catch (e) { ElMessage.error('圖片產生失敗：' + e.message) }
}
async function exportExcel() {
  const XLSX = await import('xlsx')
  const r4 = (v) => (v == null ? '' : Math.round(v * 1e4) / 1e4)
  const r3p = (v) => (v == null ? '' : v < 0.001 ? '<.001' : Number(v.toFixed(3)))
  const wb = XLSX.utils.book_new()
  const add = (name, aoa, w) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = w.map((x) => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, name) }
  add('Mantel檢定', [[props.nodeName, props.targetName, 'n', 'Mantel r', 'p（999 次置換）', 'q（BH-FDR）'],
    ...[...results.value].sort((a, b) => (a.p ?? 2) - (b.p ?? 2)).map((l) => [l.nodeLabel, labels.value[l.target], l.n, r4(l.r), r3p(l.p), r3p(l.q)])], [22, 18, 6, 12, 14, 12])
  add('Spearman相關', [['', ...labels.value], ...labels.value.map((l, i) => [l, ...labels.value.map((_, j) => (i === j ? 1 : r4(corr.value[i][j]?.rho)))])], [18, ...labels.value.map(() => 10)])
  add('圖說', [['圖說'], [caption.value], [], ['方法'], [method.value]], [120])
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  saveBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${safe(props.file)}_Mantel檢定.xlsx`)
}
</script>

<style scoped>
.mt-busy { height: 320px; }
.mt-list { max-height: 560px; overflow-y: auto; }
.mt-list td, .mt-list th { white-space: nowrap; }
</style>
