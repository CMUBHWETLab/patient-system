<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <text x="4" :y="PAD_T - 22" font-size="11" fill="#475569">{{ unit ? `${label}（${unit}）` : label }}</text>
    <g v-for="t in ticks" :key="t">
      <line :x1="PAD_L" :y1="yOf(t)" :x2="W - PAD_R" :y2="yOf(t)" stroke="#e2e8f0" />
      <text :x="PAD_L - 8" :y="yOf(t) + 4" text-anchor="end" font-size="11" :font-family="MONO" fill="#64748b">{{ fmt(t, tickDigits) }}</text>
    </g>

    <!-- 每位受試者：上升用組別顏色、下降用灰色 -->
    <g v-for="p in pairs" :key="p.id" style="cursor: pointer" @mousemove="(e) => showTip(e, tipOf(p))" @mouseleave="hideTip">
      <line :x1="X1" :y1="yOf(p.first)" :x2="X2" :y2="yOf(p.second)" :stroke="p.second >= p.first ? color : '#94a3b8'" stroke-width="1.4" stroke-opacity="0.55" />
      <circle :cx="X1" :cy="yOf(p.first)" r="3.2" :fill="p.second >= p.first ? color : '#94a3b8'" fill-opacity="0.75" stroke="#fff" stroke-width="0.6" />
      <circle :cx="X2" :cy="yOf(p.second)" r="3.2" :fill="p.second >= p.first ? color : '#94a3b8'" fill-opacity="0.75" stroke="#fff" stroke-width="0.6" />
    </g>

    <!-- 平均 -->
    <template v-if="pairs.length">
      <line :x1="X1" :y1="yOf(m1)" :x2="X2" :y2="yOf(m2)" stroke="#0f172a" stroke-width="3.5" />
      <polygon v-for="[x, m] in [[X1, m1], [X2, m2]]" :key="x" :points="`${x},${yOf(m) - 6} ${x + 6},${yOf(m)} ${x},${yOf(m) + 6} ${x - 6},${yOf(m)}`" fill="#0f172a" stroke="#fff" stroke-width="1" />
      <text :x="X1 - 12" :y="yOf(m1) + 4" text-anchor="end" font-size="11" font-weight="700" :font-family="MONO" fill="#0f172a">{{ fmt(m1, digits) }}</text>
      <text :x="X2 + 12" :y="yOf(m2) + 4" text-anchor="start" font-size="11" font-weight="700" :font-family="MONO" fill="#0f172a">{{ fmt(m2, digits) }}</text>
    </template>

    <text :x="X1" :y="H - PAD_B + 18" text-anchor="middle" font-size="12.5" font-weight="700" fill="#334155">{{ labels[0] }}</text>
    <text :x="X2" :y="H - PAD_B + 18" text-anchor="middle" font-size="12.5" font-weight="700" fill="#334155">{{ labels[1] }}</text>
    <text :x="W / 2" :y="H - PAD_B + 34" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">
      n={{ pairs.length }}｜上升 {{ up }} 人・下降 {{ pairs.length - up }} 人
    </text>
    <g v-if="pText">
      <rect :x="W / 2 - 56" :y="PAD_T - 34" width="112" height="16" rx="8" :fill="pSig ? '#ffe4e6' : '#f1f5f9'" />
      <text :x="W / 2" :y="PAD_T - 22" text-anchor="middle" font-size="10.5" font-weight="700" :font-family="MONO" :fill="pSig ? '#be123c' : '#475569'">{{ pText }}</text>
    </g>
    <text v-if="!pairs.length" :x="W / 2" :y="H / 2" text-anchor="middle" font-size="12" fill="#94a3b8">沒有前後測配對資料</text>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 前後測配對斜線圖：每位受試者一條線（上升＝組別顏色、下降＝灰），粗黑線＝平均。
 * pairs: [{ id, first, second }]
 */
const props = defineProps({
  pairs: { type: Array, required: true },
  color: { type: String, default: '#4f46e5' },
  label: { type: String, default: '' },
  unit: { type: String, default: '' },
  digits: { type: Number, default: 1 },
  pText: { type: String, default: '' },
  pSig: { type: Boolean, default: false },
  /** 兩個時間點的名稱 */
  labels: { type: Array, default: () => ['第 1 次', '第 2 次'] }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 560
const H = 340
const PAD_L = 52
const PAD_R = 20
const PAD_T = 56
const PAD_B = 44
const X1 = PAD_L + (W - PAD_L - PAD_R) * 0.25
const X2 = PAD_L + (W - PAD_L - PAD_R) * 0.75
const svg = ref()
defineExpose({ svg })

const fmt = (v, d) => (v == null ? '—' : Number(v).toFixed(d))
const m1 = computed(() => props.pairs.reduce((s, p) => s + p.first, 0) / (props.pairs.length || 1))
const m2 = computed(() => props.pairs.reduce((s, p) => s + p.second, 0) / (props.pairs.length || 1))
const up = computed(() => props.pairs.filter((p) => p.second >= p.first).length)
const tipOf = (p) => `<strong>${esc(p.id)}</strong><br>${esc(props.labels[0])} ${fmt(p.first, props.digits)} → ${esc(props.labels[1])} ${fmt(p.second, props.digits)}<br>變化 ${p.second - p.first >= 0 ? '+' : ''}${fmt(p.second - p.first, props.digits)}`

const domain = computed(() => {
  const vals = props.pairs.flatMap((p) => [p.first, p.second])
  if (!vals.length) return [0, 1]
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1
  return [lo - pad, hi + pad]
})
const step = computed(() => {
  const raw = (domain.value[1] - domain.value[0]) / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => Number((m * mag).toPrecision(3))).find((s) => s >= raw)
})
const tickDigits = computed(() => (String(step.value).split('.')[1] || '').length)
const ticks = computed(() => {
  const out = []
  for (let t = Math.ceil(domain.value[0] / step.value) * step.value; t <= domain.value[1] + 1e-9; t += step.value) out.push(Math.round(t * 1e6) / 1e6)
  return out
})
const yOf = (v) => PAD_T + (H - PAD_T - PAD_B) * (1 - (v - domain.value[0]) / (domain.value[1] - domain.value[0]))
</script>
