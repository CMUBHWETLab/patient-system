<template>
  <!-- Spaghetti plot：每位受試者一條線（x＝實際距 baseline 天數），依第一次→最後一次的變化上色；粗黑線＝各時間點中位數 -->
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />

    <!-- 格線與座標 -->
    <g v-for="t in yTicks" :key="'y' + t">
      <line :x1="X0" :x2="X1" :y1="yOf(t)" :y2="yOf(t)" stroke="#f1f5f9" />
      <text :x="X0 - 8" :y="yOf(t) + 4" text-anchor="end" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t }}</text>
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
    <text :x="(X0 + X1) / 2" :y="H - 8" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">距 baseline 天數</text>
    <text :x="16" :y="(Y0 + Y1) / 2" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155" :transform="`rotate(-90 16 ${(Y0 + Y1) / 2})`">{{ label }}{{ unit ? `（${unit}）` : '' }}</text>

    <!-- 個別受試者 -->
    <g class="lines">
      <g v-for="s in drawn" :key="s.id" class="subj">
        <title>{{ s.tip }}</title>
        <polyline v-if="s.pts.length > 1" :points="s.pts.map((p) => `${xOf(p.day)},${yOf(p.v)}`).join(' ')" fill="none" :stroke="s.color"
          stroke-width="1.4" :stroke-dasharray="s.dir === 'same' ? '4 3' : null" stroke-linejoin="round" />
        <circle v-for="(p, k) in s.pts" :key="k" :cx="xOf(p.day)" :cy="yOf(p.v)" r="2.6" :fill="s.color" />
      </g>
    </g>

    <!-- 中位數 -->
    <polyline :points="refs.filter((r) => r.median != null).map((r) => `${xOf(r.day)},${yOf(r.median)}`).join(' ')" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" />
    <polyline :points="refs.filter((r) => r.median != null).map((r) => `${xOf(r.day)},${yOf(r.median)}`).join(' ')" fill="none" stroke="#0f172a" stroke-width="3" stroke-linejoin="round" />
    <g v-for="r in refs.filter((x) => x.median != null)" :key="'m' + r.label">
      <rect :x="xOf(r.day) - 5" :y="yOf(r.median) - 5" width="10" height="10" fill="#0f172a" stroke="#fff" stroke-width="1.5" />
      <text :x="xOf(r.day) + 9" :y="yOf(r.median) - 8" font-size="11" font-weight="700" :font-family="MONO" fill="#0f172a" paint-order="stroke" stroke="#fff" stroke-width="3">{{ fmt(r.median) }}</text>
    </g>

    <!-- 圖例 -->
    <g :transform="`translate(${X1 + 18}, ${Y0 + 4})`">
      <text x="0" y="0" font-size="11" font-weight="700" fill="#334155">第一次 → 最後一次</text>
      <g v-for="(c, k) in legend" :key="c.key" :transform="`translate(0, ${18 + k * 20})`">
        <line x1="0" y1="0" x2="20" y2="0" :stroke="c.color" stroke-width="2" :stroke-dasharray="c.key === 'same' ? '4 3' : null" />
        <text x="26" y="4" font-size="11" fill="#334155">{{ c.label }} {{ c.n }}</text>
      </g>
      <g :transform="`translate(0, ${18 + legend.length * 20 + 6})`">
        <line x1="0" y1="0" x2="20" y2="0" stroke="#0f172a" stroke-width="3" />
        <rect x="5" y="-5" width="10" height="10" fill="#0f172a" />
        <text x="26" y="4" font-size="11" fill="#334155">中位數</text>
      </g>
      <text :y="18 + legend.length * 20 + 34" font-size="10" fill="#64748b">
        <tspan x="0">分數越高越嚴重；</tspan><tspan x="0" dy="14">滑鼠移到線上看編號</tspan>
      </text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  subjects: { type: Array, required: true }, // [{ id, pts: [{ day, v, time }] }]，pts 依時間排序
  refs: { type: Array, required: true },     // [{ label, day（中位天數）, median }]
  label: { type: String, default: '' },
  unit: { type: String, default: '' },
  digits: { type: Number, default: 1 }
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 780, H = 430
const X0 = 58, X1 = W - 170, Y0 = 34, Y1 = H - 48
const svg = ref()
defineExpose({ svg })

// 變化方向（分數越低越好）：顏色對色盲友善（青綠 vs 橘）＋不變用虛線
const DIRS = { better: { label: '改善', color: '#0d9488' }, worse: { label: '惡化', color: '#ea580c' }, same: { label: '不變', color: '#94a3b8' }, single: { label: '只有一次', color: '#cbd5e1' } }
const dirOf = (s) => {
  if (s.pts.length < 2) return 'single'
  const d = s.pts[s.pts.length - 1].v - s.pts[0].v
  return d < 0 ? 'better' : d > 0 ? 'worse' : 'same'
}
const fmt = (v) => Number(v).toFixed(props.digits).replace(/\.0+$/, '')
const drawn = computed(() => props.subjects.filter((s) => s.pts.length).map((s) => {
  const dir = dirOf(s)
  const d = s.pts.length > 1 ? s.pts[s.pts.length - 1].v - s.pts[0].v : null
  return {
    ...s, dir, color: DIRS[dir].color,
    tip: `${s.id}：${s.pts.map((p) => `${p.time} ${fmt(p.v)}（第 ${p.day} 天）`).join(' → ')}${d != null ? `；變化 ${d > 0 ? '+' : ''}${fmt(d)}` : ''}`
  }
}).sort((a, b) => ({ single: 0, same: 1, better: 2, worse: 3 })[a.dir] - ({ single: 0, same: 1, better: 2, worse: 3 })[b.dir]))
const legend = computed(() => Object.entries(DIRS).map(([key, c]) => ({ key, ...c, n: drawn.value.filter((s) => s.dir === key).length })).filter((c) => c.n))

const nice = (max) => { const step = max <= 10 ? 2 : max <= 25 ? 5 : max <= 60 ? 10 : 20; return { max: Math.ceil(max / step) * step, step } }
const yScale = computed(() => {
  const vals = props.subjects.flatMap((s) => s.pts.map((p) => p.v))
  return nice(Math.max(1, ...vals))
})
const yTicks = computed(() => Array.from({ length: yScale.value.max / yScale.value.step + 1 }, (_, i) => i * yScale.value.step))
const xScale = computed(() => {
  const days = props.subjects.flatMap((s) => s.pts.map((p) => p.day)).filter((d) => d != null)
  const max = Math.max(7, ...days)
  const step = max <= 35 ? 7 : max <= 90 ? 14 : max <= 200 ? 30 : 60
  return { min: Math.min(0, ...days), max: Math.ceil(max / step) * step, step }
})
const xTicks = computed(() => {
  const out = []
  for (let t = 0; t <= xScale.value.max; t += xScale.value.step) out.push(t)
  return out
})
const xOf = (d) => X0 + ((d - xScale.value.min) / (xScale.value.max - xScale.value.min || 1)) * (X1 - X0)
const yOf = (v) => Y1 - (v / yScale.value.max) * (Y1 - Y0)
</script>

<style scoped>
.subj { opacity: 0.6; transition: opacity 0.15s; }
.subj polyline { transition: stroke-width 0.15s; }
.lines:hover .subj { opacity: 0.18; }
.lines .subj:hover { opacity: 1; }
.lines .subj:hover polyline { stroke-width: 3; }
</style>
