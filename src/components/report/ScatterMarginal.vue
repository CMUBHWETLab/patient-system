<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />
    <g v-for="(g, i) in groups" :key="'lg' + g.name" :transform="`translate(${X0 + i * 120}, 14)`">
      <circle cx="5" cy="5" r="4.5" :fill="g.color" />
      <text x="14" y="9" font-size="11.5" font-weight="700" :fill="g.color">{{ g.name }}</text>
    </g>
    <!-- 統計文字放第二行，避免與圖例重疊（分時間點列出時較長） -->
    <text v-if="stat" :x="X0" :y="37" font-size="11" font-weight="700" :font-family="MONO" :fill="statSig ? '#be123c' : '#0f172a'">{{ stat }}</text>

    <!-- 上方、右方邊際密度 -->
    <path v-for="m in margX" :key="'mx' + m.name" :d="m.path" :fill="m.color" fill-opacity="0.22" :stroke="m.color" stroke-width="1.2" />
    <path v-for="m in margY" :key="'my' + m.name" :d="m.path" :fill="m.color" fill-opacity="0.22" :stroke="m.color" stroke-width="1.2" />

    <!-- 主圖 -->
    <g v-for="t in ax.x.ticks" :key="'x' + t">
      <line :x1="xOf(t)" :y1="Y0" :x2="xOf(t)" :y2="Y1" stroke="#f1f5f9" />
      <text :x="xOf(t)" :y="Y1 + 15" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ tick(t, ax.x.digits) }}</text>
    </g>
    <g v-for="t in ax.y.ticks" :key="'y' + t">
      <line :x1="X0" :y1="yOf(t)" :x2="X1" :y2="yOf(t)" stroke="#f1f5f9" />
      <text :x="X0 - 6" :y="yOf(t) + 4" text-anchor="end" font-size="10.5" :font-family="MONO" fill="#64748b">{{ tick(t, ax.y.digits) }}</text>
    </g>
    <rect :x="X0" :y="Y0" :width="X1 - X0" :height="Y1 - Y0" fill="none" stroke="#334155" />
    <defs><clipPath :id="clipId"><rect :x="X0" :y="Y0" :width="X1 - X0" :height="Y1 - Y0" /></clipPath></defs>
    <g v-if="fit" :clip-path="`url(#${clipId})`">
      <path :d="fit.band" fill="#94a3b8" fill-opacity="0.22" />
      <path :d="fit.line" fill="none" stroke="#0f172a" stroke-width="1.8" />
    </g>
    <circle v-for="p in inPts" :key="p.id" :cx="xOf(p.x)" :cy="yOf(p.y)" r="3.8" :fill="colorOf(p.group)" fill-opacity="0.8" stroke="#fff" stroke-width="0.7" style="cursor: pointer"
      @mousemove="(e) => showTip(e, `<strong>${esc(p.id)}</strong>（${esc(p.group)}）<br>${esc(xLabel)}：${p.rawX}<br>${esc(yLabel)}：${p.rawY}`)" @mouseleave="hideTip" />
    <text :x="(X0 + X1) / 2" :y="H - 6" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">{{ xLabel }}</text>
    <text :x="14" :y="(Y0 + Y1) / 2" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155" :transform="`rotate(-90 14 ${(Y0 + Y1) / 2})`">{{ yLabel }}</text>
  </svg>
</template>

<script setup>
// 散佈圖＋邊際密度：點＝受試者（依組上色），實線＝線性迴歸、灰帶＝平均值 95% CI（合併全部受試者），上方／右方＝各組核密度
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'
import { bandwidth, kde, linspace, niceTicks, olsBand } from '@/lib/multivar'

const props = defineProps({
  points: { type: Array, required: true }, // [{ id, group, x, y, rawX, rawY }]（x、y 為作圖值，可能已取對數）
  groups: { type: Array, required: true },
  xLabel: { type: String, default: '' },
  yLabel: { type: String, default: '' },
  stat: { type: String, default: '' },
  statSig: { type: Boolean, default: false }
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 620, H = 556, MARG = 62
const X0 = 62, X1 = W - MARG - 14, Y0 = 48 + MARG, Y1 = H - 44
const svg = ref()
defineExpose({ svg })
const colorOf = (name) => props.groups.find((g) => g.name === name)?.color || '#64748b'
const tick = (t, d) => Number(t).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })

const inPts = computed(() => props.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
const range = (vals) => {
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.1 || 1
  return [lo - pad, hi + pad]
}
const ax = computed(() => {
  const xr = inPts.value.length ? range(inPts.value.map((p) => p.x)) : [0, 1]
  const yr = inPts.value.length ? range(inPts.value.map((p) => p.y)) : [0, 1]
  return { xr, yr, x: niceTicks(xr[0], xr[1], 5), y: niceTicks(yr[0], yr[1], 5) }
})
const xOf = (v) => X0 + ((v - ax.value.xr[0]) / (ax.value.xr[1] - ax.value.xr[0])) * (X1 - X0)
const yOf = (v) => Y1 - ((v - ax.value.yr[0]) / (ax.value.yr[1] - ax.value.yr[0])) * (Y1 - Y0)
const clipId = `sm-clip-${Math.random().toString(36).slice(2, 8)}`

const fit = computed(() => {
  const grid = linspace(Math.min(...inPts.value.map((p) => p.x)), Math.max(...inPts.value.map((p) => p.x)), 40)
  const r = olsBand(inPts.value.map((p) => p.x), inPts.value.map((p) => p.y), grid)
  if (!r) return null
  const up = r.band.map((b) => `${xOf(b.x)},${yOf(b.hi)}`)
  const dn = r.band.map((b) => `${xOf(b.x)},${yOf(b.lo)}`).reverse()
  return { line: 'M ' + r.band.map((b) => `${xOf(b.x)},${yOf(b.y)}`).join(' L '), band: `M ${up.join(' L ')} L ${dn.join(' L ')} Z` }
})

function marg(axis) {
  const [lo, hi] = axis === 'x' ? ax.value.xr : ax.value.yr
  const grid = linspace(lo, hi, 80)
  const cs = props.groups.map((g) => {
    const v = inPts.value.filter((p) => p.group === g.name).map((p) => p[axis])
    return v.length >= 2 ? { ...g, d: kde(v, grid, bandwidth(v)) } : null
  }).filter(Boolean)
  const maxD = Math.max(1e-12, ...cs.flatMap((c) => c.d))
  return cs.map((c) => ({
    name: c.name, color: c.color,
    path: axis === 'x'
      ? `M ${xOf(lo)},${Y0 - 4} ` + grid.map((v, k) => `L ${xOf(v)},${Y0 - 4 - (c.d[k] / maxD) * (MARG - 10)}`).join(' ') + ` L ${xOf(hi)},${Y0 - 4} Z`
      : `M ${X1 + 4},${yOf(lo)} ` + grid.map((v, k) => `L ${X1 + 4 + (c.d[k] / maxD) * (MARG - 10)},${yOf(v)}`).join(' ') + ` L ${X1 + 4},${yOf(hi)} Z`
  }))
}
const margX = computed(() => marg('x'))
const margY = computed(() => marg('y'))
</script>
