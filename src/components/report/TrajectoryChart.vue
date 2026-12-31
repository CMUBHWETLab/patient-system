<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <text x="4" :y="PAD_T - 24" font-size="11" fill="#475569">{{ unit ? `${label}（${unit}）` : label }}</text>
    <!-- 圖例（多組時） -->
    <g v-if="series.length > 1" :transform="`translate(${W - PAD_R - series.length * 92}, ${PAD_T - 34})`">
      <g v-for="(s, i) in series" :key="'lg' + s.name" :transform="`translate(${i * 92}, 0)`">
        <line x1="0" y1="6" x2="18" y2="6" :stroke="s.color" stroke-width="2.5" />
        <circle cx="9" cy="6" r="3.5" :fill="s.color" />
        <text x="24" y="10" font-size="11.5" font-weight="700" :fill="s.color">{{ s.name }}</text>
      </g>
    </g>
    <g v-for="t in ticks" :key="t">
      <line :x1="PAD_L" :y1="yOf(t)" :x2="W - PAD_R" :y2="yOf(t)" stroke="#e2e8f0" />
      <text :x="PAD_L - 8" :y="yOf(t) + 4" text-anchor="end" font-size="11" :font-family="MONO" fill="#64748b">{{ fmt(t, tickDigits) }}</text>
    </g>
    <g v-for="r in refLines" :key="'ref' + r.v">
      <line v-if="r.v >= domain[0] && r.v <= domain[1]" :x1="PAD_L" :y1="yOf(r.v)" :x2="W - PAD_R" :y2="yOf(r.v)" :stroke="r.color || '#d97706'" stroke-width="1.2" stroke-dasharray="5,4" />
      <text v-if="r.v >= domain[0] && r.v <= domain[1]" :x="W - PAD_R - 2" :y="yOf(r.v) - 4" text-anchor="end" font-size="10" font-weight="700" :fill="r.color || '#d97706'">{{ r.label }}</text>
    </g>
    <!-- 橫軸時間點 -->
    <g v-for="t in xTicks" :key="'x' + t.x">
      <line :x1="xOf(t.x)" :y1="H - PAD_B" :x2="xOf(t.x)" :y2="H - PAD_B + 4" stroke="#94a3b8" />
      <text :x="xOf(t.x)" :y="H - PAD_B + 18" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">{{ t.label }}</text>
      <text v-if="t.sub" :x="xOf(t.x)" :y="H - PAD_B + 33" text-anchor="middle" font-size="10" fill="#64748b">{{ t.sub }}</text>
    </g>

    <!-- 個別受試者（淡色細線） -->
    <template v-if="individuals">
      <g v-for="(s, si) in series" :key="'ind' + s.name">
        <g v-for="sub in s.subjects || []" :key="sub.id" style="cursor: pointer" @mousemove="(e) => showTip(e, tipOf(s, sub))" @mouseleave="hideTip">
          <polyline v-if="sub.pts.length > 1" :points="sub.pts.map((p) => `${xOf(p.x) + off(si)},${yOf(p.v)}`).join(' ')" fill="none" :stroke="s.color" stroke-opacity="0.2" stroke-width="1.1" />
          <circle v-for="p in sub.pts" :key="p.x" :cx="xOf(p.x) + off(si)" :cy="yOf(p.v)" r="2.2" :fill="s.color" fill-opacity="0.3" />
        </g>
      </g>
    </template>

    <!-- 平均 ± 95% CI -->
    <g v-for="(s, si) in series" :key="'m' + s.name">
      <polyline :points="s.points.filter((p) => p.mean != null).map((p) => `${xOf(p.x) + off(si)},${yOf(p.mean)}`).join(' ')" fill="none" :stroke="s.color" stroke-width="2.8" stroke-linejoin="round" />
      <g v-for="(p, pi) in s.points.filter((q) => q.mean != null)" :key="p.x" style="cursor: pointer"
        @mousemove="(e) => showTip(e, `<strong>${esc(s.name)}｜${esc(p.label || '')}</strong><br>平均 ${fmt(p.mean, digits)}（95% CI ${fmt(p.lo, digits)}–${fmt(p.hi, digits)}）<br>中位數 ${fmt(p.median, digits)}｜n = ${p.n}`)" @mouseleave="hideTip">
        <line v-if="p.lo != null" :x1="xOf(p.x) + off(si)" :y1="yOf(p.lo)" :x2="xOf(p.x) + off(si)" :y2="yOf(p.hi)" :stroke="s.color" stroke-width="1.8" />
        <line v-if="p.lo != null" :x1="xOf(p.x) + off(si) - 5" :y1="yOf(p.lo)" :x2="xOf(p.x) + off(si) + 5" :y2="yOf(p.lo)" :stroke="s.color" stroke-width="1.8" />
        <line v-if="p.lo != null" :x1="xOf(p.x) + off(si) - 5" :y1="yOf(p.hi)" :x2="xOf(p.x) + off(si) + 5" :y2="yOf(p.hi)" :stroke="s.color" stroke-width="1.8" />
        <circle :cx="xOf(p.x) + off(si)" :cy="yOf(p.mean)" r="5" :fill="s.color" stroke="#fff" stroke-width="1.5" />
        <text :x="xOf(p.x) + off(si) + (leftLabel(si, pi) ? -8 : 8)" :y="series.length > 1 && si === 0 ? yOf(p.mean) + 16 : yOf(p.mean) - 7" :text-anchor="leftLabel(si, pi) ? 'end' : 'start'" font-size="10.5" font-weight="700" :font-family="MONO" :fill="s.color">
          {{ fmt(p.mean, digits) }}<tspan font-weight="400" fill="#94a3b8"> n={{ p.n }}</tspan>
        </text>
      </g>
    </g>

    <g v-if="pText">
      <rect :x="W / 2 - 90" :y="PAD_T - 40" width="180" height="16" rx="8" :fill="pSig ? '#ffe4e6' : '#f1f5f9'" />
      <text :x="W / 2" :y="PAD_T - 28" text-anchor="middle" font-size="10.5" font-weight="700" :font-family="MONO" :fill="pSig ? '#be123c' : '#475569'">{{ pText }}</text>
    </g>
    <text :x="W - PAD_R" :y="H - 4" text-anchor="end" font-size="9.5" fill="#94a3b8">粗線與誤差線＝平均 ± 95% CI{{ individuals ? '；淡色細線＝個別受試者' : '' }}</text>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 多時間點軌跡圖：每組一條平均線（± 95% CI），可疊上個別受試者的淡色細線；多組時左右錯開。
 * series: [{ name, color, points: [{ x, label, mean, lo, hi, median, n }], subjects: [{ id, pts: [{ x, v, label }] }] }]
 * xTicks: [{ x, label, sub }]
 */
const props = defineProps({
  series: { type: Array, required: true },
  xTicks: { type: Array, required: true },
  label: { type: String, default: '' },
  unit: { type: String, default: '' },
  digits: { type: Number, default: 1 },
  individuals: { type: Boolean, default: true },
  refLines: { type: Array, default: () => [] },
  pText: { type: String, default: '' },
  pSig: { type: Boolean, default: false }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 600
const H = 360
const PAD_L = 52
const PAD_R = 24
const PAD_T = 62
const PAD_B = 62
const svg = ref()
defineExpose({ svg })

const fmt = (v, d) => (v == null || !Number.isFinite(v) ? '—' : Number(v).toFixed(d))
// 多組時第一組的數值標在點的左下（第一個時間點例外，避免壓到 Y 軸刻度）
const leftLabel = (si, pi) => props.series.length > 1 && si === 0 && pi > 0
const off = (si) => (props.series.length > 1 ? (si - (props.series.length - 1) / 2) * 12 : 0)
const tipOf = (s, sub) => `<strong>${esc(sub.id)}</strong>（${esc(s.name)}）<br>` + sub.pts.map((p) => `${esc(p.label || '')}：${fmt(p.v, props.digits)}`).join('<br>')

const xs = computed(() => props.xTicks.map((t) => t.x))
const xDom = computed(() => {
  const lo = Math.min(...xs.value), hi = Math.max(...xs.value)
  const pad = (hi - lo) * 0.14 || 0.5
  return [lo - pad, hi + pad]
})
const xOf = (x) => PAD_L + ((W - PAD_L - PAD_R) * (x - xDom.value[0])) / (xDom.value[1] - xDom.value[0])

const domain = computed(() => {
  const vals = props.series.flatMap((s) => [
    ...s.points.flatMap((p) => [p.lo, p.hi, p.mean]),
    ...(props.individuals ? (s.subjects || []).flatMap((u) => u.pts.map((p) => p.v)) : [])
  ]).filter((v) => v != null && Number.isFinite(v))
  vals.push(...props.refLines.map((r) => r.v))
  if (!vals.length) return [0, 1]
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1
  return [Math.max(lo >= 0 ? 0 : -Infinity, lo - pad), hi + pad]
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
