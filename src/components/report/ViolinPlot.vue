<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />
    <text x="4" :y="PAD_T - 22" font-size="11" fill="#475569">{{ unit ? `${label}（${unit}）` : label }}</text>
    <g v-for="t in axis.ticks" :key="t">
      <line :x1="PAD_L" :y1="yOf(t)" :x2="W - PAD_R" :y2="yOf(t)" stroke="#eef2f7" />
      <text :x="PAD_L - 8" :y="yOf(t) + 4" text-anchor="end" font-size="11" :font-family="MONO" fill="#64748b">{{ fmt(t, axis.digits) }}</text>
    </g>
    <line :x1="PAD_L" :y1="PAD_T" :x2="PAD_L" :y2="H - PAD_B" stroke="#334155" stroke-width="1" />

    <g v-for="g in shapes" :key="g.name">
      <template v-if="g.n">
        <path :d="g.path" :fill="g.color" fill-opacity="0.22" :stroke="g.color" stroke-width="1.6" />
        <circle v-for="pt in g.pts" :key="pt.id" :cx="pt.x" :cy="yOf(pt.v)" r="2.6" :fill="g.color" fill-opacity="0.75" stroke="#fff" stroke-width="0.5" style="cursor: pointer"
          @mousemove="(e) => showTip(e, `<strong>${esc(pt.id)}</strong>（${esc(g.name)}）<br>${esc(label)}：${fmt(pt.v, digits)}${esc(unit ? ' ' + unit : '')}`)" @mouseleave="hideTip" />
        <rect :x="g.cx - 4" :y="yOf(g.q3)" width="8" :height="Math.max(2, yOf(g.q1) - yOf(g.q3))" fill="#0f172a" rx="2" />
        <circle :cx="g.cx" :cy="yOf(g.med)" r="3.6" fill="#fff" stroke="#0f172a" stroke-width="1.2" />
      </template>
      <text :x="g.cx" :y="H - PAD_B + 18" text-anchor="middle" font-size="12.5" font-weight="700" :fill="g.color">{{ g.name }}</text>
      <text :x="g.cx" :y="H - PAD_B + 33" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ g.n ? `n=${g.n} | Med=${fmt(g.med, digits)}` : '沒有資料' }}</text>
    </g>
    <text v-if="pText" :x="W - PAD_R" :y="PAD_T - 22" text-anchor="end" font-size="11" font-weight="700" :font-family="MONO" :fill="pSig ? '#be123c' : '#0f172a'">{{ pText }}</text>
  </svg>
</template>

<script setup>
// 小提琴圖：外形＝核密度估計（同一張圖各組用同一個寬度比例），黑色細盒＝IQR、白點＝中位數、每個點＝一位受試者
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'
import { bandwidth, clean, kde, linspace, niceTicks, quantile } from '@/lib/multivar'

const props = defineProps({
  groups: { type: Array, required: true }, // [{ name, color, points: [{ id, v }] }]
  label: { type: String, default: '' },
  unit: { type: String, default: '' },
  digits: { type: Number, default: 2 },
  pText: { type: String, default: '' },
  pSig: { type: Boolean, default: false }
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 600, H = 360, PAD_L = 56, PAD_R = 20, PAD_T = 50, PAD_B = 46
const svg = ref()
defineExpose({ svg })
const fmt = (v, d) => (v == null ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }))

const all = computed(() => clean(props.groups.flatMap((g) => g.points.map((p) => p.v))))
const axis = computed(() => {
  if (!all.value.length) return { lo: 0, hi: 1, ...niceTicks(0, 1) }
  const lo = Math.min(...all.value), hi = Math.max(...all.value)
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1
  return { lo: lo - pad, hi: hi + pad, ...niceTicks(lo - pad, hi + pad) }
})
const yOf = (v) => PAD_T + (H - PAD_T - PAD_B) * (1 - (v - axis.value.lo) / (axis.value.hi - axis.value.lo))
const jitter = (seed) => {
  let h = 0
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) | 0
  return (Math.abs(h) % 1000) / 1000 - 0.5
}

const shapes = computed(() => {
  const n = props.groups.length
  const slot = (W - PAD_L - PAD_R) / Math.max(1, n)
  const half = Math.min(60, slot * 0.38)
  const raw = props.groups.map((g) => {
    const v = clean(g.points.map((p) => p.v)).sort((a, b) => a - b)
    if (v.length < 2) return { g, v, grid: [], dens: [] }
    const bw = bandwidth(v)
    const grid = linspace(Math.max(axis.value.lo, v[0] - 2 * bw), Math.min(axis.value.hi, v[v.length - 1] + 2 * bw), 70)
    return { g, v, grid, dens: kde(v, grid, bw), bw }
  })
  const maxD = Math.max(1e-12, ...raw.flatMap((r) => r.dens))
  return raw.map(({ g, v, grid, dens, bw }, i) => {
    const cx = PAD_L + slot * (i + 0.5)
    if (!v.length) return { ...g, cx, n: 0 }
    const wOf = (d) => (d / maxD) * half
    const right = grid.map((y, k) => `${cx + wOf(dens[k])},${yOf(y)}`)
    const left = grid.map((y, k) => `${cx - wOf(dens[k])},${yOf(y)}`).reverse()
    const dAt = (x) => (grid.length ? kde(v, [x], bw)[0] : 0)
    return {
      ...g, cx, n: v.length,
      path: grid.length ? `M ${right.join(' L ')} L ${left.join(' L ')} Z` : '',
      q1: quantile(v, 0.25), q3: quantile(v, 0.75), med: quantile(v, 0.5),
      pts: g.points.filter((p) => p.v != null).map((p) => ({ ...p, x: cx + jitter(p.id + g.name) * 1.6 * Math.max(4, wOf(dAt(p.v))) }))
    }
  })
})
</script>
