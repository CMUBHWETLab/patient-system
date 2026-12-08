<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <!-- 斑馬紋底色（先畫，才不會蓋住格線） -->
    <rect v-for="(r, i) in rows" v-show="i % 2 === 0" :key="'bg' + r.label" x="0" :y="PAD_T + i * ROW" :width="W" :height="ROW" fill="#f8fafc" />
    <!-- 刻度與參考線（0 = 沒有差異） -->
    <g v-for="t in ticks" :key="t">
      <line :x1="xOf(t)" :y1="PAD_T" :x2="xOf(t)" :y2="H - PAD_B" :stroke="t === 0 ? '#0f172a' : '#e2e8f0'" :stroke-dasharray="t === 0 ? '4,3' : ''" />
      <text :x="xOf(t)" :y="H - PAD_B + 14" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ fmtTick(t) }}</text>
    </g>
    <text :x="(PAD_L + W - PAD_R) / 2" :y="H - 4" text-anchor="middle" font-size="11" fill="#475569">{{ xLabel }}</text>
    <text v-if="leftHint" :x="xOf(0) - 6" :y="PAD_T - 8" text-anchor="end" font-size="10" fill="#94a3b8">← {{ leftHint }}</text>
    <text v-if="rightHint" :x="xOf(0) + 6" :y="PAD_T - 8" text-anchor="start" font-size="10" fill="#94a3b8">{{ rightHint }} →</text>

    <g v-for="(r, i) in rows" :key="r.label">
      <text :x="PAD_L - 8" :y="cy(i) + 4" text-anchor="end" font-size="11" font-weight="600" fill="#1e293b">{{ r.label }}</text>
      <template v-if="r.est != null">
        <line :x1="xOf(r.lo)" :y1="cy(i)" :x2="xOf(r.hi)" :y2="cy(i)" :stroke="colorOf(r)" stroke-width="2" />
        <line :x1="xOf(r.lo)" :y1="cy(i) - 4" :x2="xOf(r.lo)" :y2="cy(i) + 4" :stroke="colorOf(r)" stroke-width="1.5" />
        <line :x1="xOf(r.hi)" :y1="cy(i) - 4" :x2="xOf(r.hi)" :y2="cy(i) + 4" :stroke="colorOf(r)" stroke-width="1.5" />
        <rect :x="xOf(r.est) - 5" :y="cy(i) - 5" width="10" height="10" :fill="colorOf(r)" stroke="#fff" stroke-width="1" style="cursor: pointer"
          @mousemove="(e) => showTip(e, r.tip)" @mouseleave="hideTip" />
        <text :x="W - 6" :y="cy(i) + 4" text-anchor="end" font-size="10.5" :font-family="MONO" :font-weight="r.p < 0.05 ? 700 : 400" :fill="r.p < 0.05 ? '#be123c' : '#64748b'">
          {{ r.est.toFixed(2) }} [{{ r.lo.toFixed(2) }}, {{ r.hi.toFixed(2) }}]
        </text>
      </template>
      <text v-else :x="W - 6" :y="cy(i) + 4" text-anchor="end" font-size="10.5" fill="#94a3b8">資料不足</text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { hideTip, showTip } from '@/lib/svgTip'

/**
 * 森林圖：每列一個指標，方塊 = 效果量，橫線 = 95% CI，p < .05 以玫瑰色標示。
 * rows: [{ label, est, lo, hi, p, tip(HTML) }]
 */
const props = defineProps({
  rows: { type: Array, required: true },
  xLabel: { type: String, default: '' },
  leftHint: { type: String, default: '' },
  rightHint: { type: String, default: '' }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 620
const ROW = 26
const PAD_L = 150
const PAD_R = 128
const PAD_T = 26
const PAD_B = 34
const H = computed(() => PAD_T + props.rows.length * ROW + PAD_B)
const svg = ref()
defineExpose({ svg })

const domain = computed(() => {
  const vals = props.rows.filter((r) => r.est != null).flatMap((r) => [r.lo, r.hi])
  let lo = Math.min(0, ...vals)
  let hi = Math.max(0, ...vals)
  if (!vals.length) { lo = -1; hi = 1 }
  const pad = (hi - lo) * 0.06 || 0.5
  return [lo - pad, hi + pad]
})
const step = computed(() => {
  const span = domain.value[1] - domain.value[0]
  return [0.1, 0.2, 0.25, 0.5, 1, 2, 5].find((s) => span / s <= 8) || 10
})
const ticks = computed(() => {
  const out = []
  for (let t = Math.ceil(domain.value[0] / step.value) * step.value; t <= domain.value[1] + 1e-9; t += step.value) out.push(Math.round(t * 1000) / 1000)
  return out
})
const fmtTick = (t) => (Number.isInteger(t) ? String(t) : t.toFixed(step.value < 0.5 ? 2 : 1))
const xOf = (v) => PAD_L + ((W - PAD_L - PAD_R) * (v - domain.value[0])) / (domain.value[1] - domain.value[0])
const cy = (i) => PAD_T + i * ROW + ROW / 2
const colorOf = (r) => (r.p < 0.05 ? '#be123c' : '#94a3b8')
</script>
