<template>
  <!-- Spaghetti plot：每位受試者一條線（x＝實際距第一次的天數）
       預設依第一次 → 最後一次的變化上色；給 groups 時改依分組上色，每組各畫一條中位數線 -->
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />

    <!-- 格線與座標 -->
    <g v-for="t in yTicks" :key="'y' + t">
      <line :x1="X0" :x2="X1" :y1="yOf(t)" :y2="yOf(t)" stroke="#f1f5f9" />
      <text :x="X0 - 8" :y="yOf(t) + 4" text-anchor="end" font-size="10.5" :font-family="MONO" fill="#64748b">{{ tickTxt(t) }}</text>
    </g>
    <g v-for="t in xTicks" :key="'x' + t">
      <line :x1="xOf(t)" :x2="xOf(t)" :y1="Y1" :y2="Y1 + 4" stroke="#94a3b8" />
      <text :x="xOf(t)" :y="Y1 + 16" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t }}</text>
    </g>
    <!-- 預定時間點（中位天數） -->
    <g v-for="r in refs" :key="'r' + r.label">
      <line :x1="xOf(r.day)" :x2="xOf(r.day)" :y1="Y0" :y2="Y1" stroke="#cbd5e1" stroke-dasharray="3 3" />
      <text :x="xOf(r.day)" :y="Y0 - 6" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">{{ r.label }}</text>
    </g>
    <line :x1="X0" :x2="X1" :y1="Y1" :y2="Y1" stroke="#334155" />
    <line :x1="X0" :x2="X0" :y1="Y0" :y2="Y1" stroke="#334155" />
    <text :x="(X0 + X1) / 2" :y="H - 8" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">{{ xLabel }}</text>
    <text :x="16" :y="(Y0 + Y1) / 2" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155" :transform="`rotate(-90 16 ${(Y0 + Y1) / 2})`">{{ label }}{{ unit ? `（${unit}）` : '' }}</text>

    <!-- 個別受試者 -->
    <g class="lines">
      <g v-for="s in drawn" :key="s.id" class="subj">
        <title>{{ s.tip }}</title>
        <polyline v-if="s.pts.length > 1" :points="s.pts.map((p) => `${xOf(p.day)},${yOf(p.v)}`).join(' ')" fill="none" :stroke="s.color"
          stroke-width="1.4" :stroke-dasharray="s.dash ? '4 3' : null" stroke-linejoin="round" />
        <circle v-for="(p, k) in s.pts" :key="k" :cx="xOf(p.day)" :cy="yOf(p.v)" r="2.6" :fill="s.color" />
      </g>
    </g>

    <!-- 中位數（分組時每組一條） -->
    <g v-for="m in medLines" :key="'ml' + m.name">
      <polyline :points="m.pts.map((p) => `${xOf(p.day)},${yOf(p.v)}`).join(' ')" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" />
      <polyline :points="m.pts.map((p) => `${xOf(p.day)},${yOf(p.v)}`).join(' ')" fill="none" :stroke="m.color" stroke-width="3" stroke-linejoin="round" />
      <g v-for="p in m.pts" :key="'mp' + m.name + p.label">
        <rect :x="xOf(p.day) - 5" :y="yOf(p.v) - 5" width="10" height="10" :fill="m.color" stroke="#fff" stroke-width="1.5" />
        <text :x="xOf(p.day) + 9" :y="yOf(p.v) - 8" font-size="11" font-weight="700" :font-family="MONO" :fill="m.color" paint-order="stroke" stroke="#fff" stroke-width="3">{{ fmt(p.v) }}</text>
      </g>
    </g>

    <!-- 圖例 -->
    <g :transform="`translate(${X1 + 18}, ${Y0 + 4})`">
      <text x="0" y="0" font-size="11" font-weight="700" fill="#334155">{{ groups.length ? legendTitle || '分組' : '第一次 → 最後一次' }}</text>
      <g v-for="(c, k) in legend" :key="c.key" :transform="`translate(0, ${18 + k * 20})`">
        <line x1="0" y1="0" x2="20" y2="0" :stroke="c.color" stroke-width="2" :stroke-dasharray="c.dash ? '4 3' : null" />
        <text x="26" y="4" font-size="11" fill="#334155">{{ c.label }} {{ c.n }}</text>
      </g>
      <g :transform="`translate(0, ${18 + legend.length * 20 + 6})`">
        <line x1="0" y1="0" x2="20" y2="0" stroke="#0f172a" stroke-width="3" />
        <rect x="5" y="-5" width="10" height="10" fill="#0f172a" />
        <text x="26" y="4" font-size="11" fill="#334155">{{ groups.length ? '各組中位數' : '中位數' }}</text>
      </g>
      <text :y="18 + legend.length * 20 + 34" font-size="10" fill="#64748b">
        <tspan v-if="betterNote" x="0">{{ betterNote }}</tspan><tspan x="0" :dy="betterNote ? 14 : 0">滑鼠移到線上看編號</tspan>
      </text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  subjects: { type: Array, required: true }, // [{ id, group?, pts: [{ day, v, time }] }]，pts 依時間排序
  refs: { type: Array, required: true },     // [{ label, day（中位天數） }]
  label: { type: String, default: '' },
  unit: { type: String, default: '' },
  digits: { type: Number, default: 1 },
  better: { type: String, default: 'down' }, // 'down'：分數越低越好；'up'：越高越好；''：不判斷好壞（上升／下降）
  groups: { type: Array, default: () => [] }, // [{ name, color }]：依分組上色
  legendTitle: { type: String, default: '' },
  zero: { type: Boolean, default: true },     // y 軸從 0 開始
  xLabel: { type: String, default: '距 baseline 天數' },
  ordinal: { type: Boolean, default: false } // x 為時間點序號（0, 1, 2…），刻度改用 refs 的名稱
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 780, H = 430
const X0 = 62, X1 = W - 170, Y0 = 34, Y1 = H - 48
const svg = ref()
defineExpose({ svg })

// 變化方向：顏色對色盲友善（青綠 vs 橘）＋不變用虛線
const DIRS = computed(() => {
  const up = props.better === 'up', none = !props.better
  return {
    down: { label: none ? '下降' : up ? '惡化（下降）' : '改善（下降）', color: none || !up ? '#0d9488' : '#ea580c' },
    up: { label: none ? '上升' : up ? '改善（上升）' : '惡化（上升）', color: none || !up ? '#ea580c' : '#0d9488' },
    same: { label: '不變', color: '#94a3b8', dash: true },
    single: { label: '只有一次', color: '#cbd5e1' }
  }
})
const betterNote = computed(() => (props.groups.length ? '' : props.better === 'down' ? '分數越高越嚴重' : props.better === 'up' ? '數值越高越好' : ''))
const dirOf = (s) => {
  if (s.pts.length < 2) return 'single'
  const d = s.pts[s.pts.length - 1].v - s.pts[0].v
  return Math.abs(d) < 1e-9 ? 'same' : d < 0 ? 'down' : 'up'
}
const fmt = (v) => Number(v).toFixed(props.digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
const grpColor = (g) => props.groups.find((x) => x.name === g)?.color || '#94a3b8'
const ORDER = { single: 0, same: 1, down: 2, up: 3 }
const drawn = computed(() => props.subjects.filter((s) => s.pts.length).map((s) => {
  const dir = dirOf(s)
  const d = s.pts.length > 1 ? s.pts[s.pts.length - 1].v - s.pts[0].v : null
  const grp = props.groups.length
  return {
    ...s, dir,
    color: grp ? grpColor(s.group) : DIRS.value[dir].color,
    dash: !grp && dir === 'same',
    tip: `${s.id}${grp && s.group ? `（${s.group}）` : ''}：${s.pts.map((p) => `${p.time} ${fmt(p.v)}（第 ${p.day} 天）`).join(' → ')}${d != null ? `；變化 ${d > 0 ? '+' : ''}${fmt(d)}` : ''}`
  }
}).sort((a, b) => (props.groups.length ? 0 : ORDER[a.dir] - ORDER[b.dir])))
const legend = computed(() => (props.groups.length
  ? props.groups.map((g) => ({ key: g.name, label: g.name, color: g.color, n: drawn.value.filter((s) => s.group === g.name).length }))
  : Object.entries(DIRS.value).map(([key, c]) => ({ key, ...c, n: drawn.value.filter((s) => s.dir === key).length }))).filter((c) => c.n))

// 中位數：各預定時間點（依 time 名稱）的中位數
const median = (a) => { const v = [...a].sort((x, y) => x - y); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null }
const medLines = computed(() => {
  const sets = props.groups.length ? props.groups.map((g) => ({ name: g.name, color: g.color, subs: drawn.value.filter((s) => s.group === g.name) })) : [{ name: 'all', color: '#0f172a', subs: drawn.value }]
  return sets.map((st) => ({
    ...st,
    pts: props.refs.map((r) => ({ label: r.label, day: r.day, v: median(st.subs.flatMap((s) => s.pts.filter((p) => p.time === r.label).map((p) => p.v))) })).filter((p) => p.v != null)
  })).filter((m) => m.pts.length)
})

// ---------- 座標 ----------
const yScale = computed(() => {
  const vals = props.subjects.flatMap((s) => s.pts.map((p) => p.v))
  let lo = props.zero ? 0 : Math.min(...vals), hi = Math.max(...vals)
  if (!vals.length) { lo = 0; hi = 1 }
  if (hi === lo) hi = lo + 1
  const raw = (hi - lo) / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag
  return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step, step }
})
const yTicks = computed(() => {
  const { min, max, step } = yScale.value
  const out = []
  for (let t = min; t <= max + step * 1e-6; t += step) out.push(Number(t.toFixed(10)))
  return out
})
const tickTxt = (t) => (Math.abs(t) >= 100 || Number.isInteger(t) ? String(Math.round(t)) : String(Number(t.toPrecision(3))))
const xScale = computed(() => {
  if (props.ordinal) return { min: -0.3, max: Math.max(1, props.refs.length - 1) + 0.3, step: 1 }
  const days = props.subjects.flatMap((s) => s.pts.map((p) => p.day)).filter((d) => d != null)
  const max = Math.max(7, ...days)
  const step = max <= 35 ? 7 : max <= 90 ? 14 : max <= 200 ? 30 : 60
  return { min: Math.min(0, ...days), max: Math.ceil(max / step) * step, step }
})
const xTicks = computed(() => {
  const out = []
  if (props.ordinal) return out
  for (let t = 0; t <= xScale.value.max; t += xScale.value.step) out.push(t)
  return out
})
const xOf = (d) => X0 + ((d - xScale.value.min) / (xScale.value.max - xScale.value.min || 1)) * (X1 - X0)
const yOf = (v) => Y1 - ((v - yScale.value.min) / (yScale.value.max - yScale.value.min || 1)) * (Y1 - Y0)
</script>

<style scoped>
.subj { opacity: 0.6; transition: opacity 0.15s; }
.subj polyline { transition: stroke-width 0.15s; }
.lines:hover .subj { opacity: 0.18; }
.lines .subj:hover { opacity: 1; }
.lines .subj:hover polyline { stroke-width: 3; }
</style>
