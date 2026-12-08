<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <text x="4" :y="PAD_T - 22" font-size="11" fill="#475569">{{ unit ? `${label}（${unit}）` : label }}</text>
    <!-- Y 軸格線 -->
    <g v-for="t in ticks" :key="t">
      <line :x1="PAD_L" :y1="yOf(t)" :x2="W - PAD_R" :y2="yOf(t)" stroke="#e2e8f0" />
      <text :x="PAD_L - 8" :y="yOf(t) + 4" text-anchor="end" font-size="11" :font-family="MONO" fill="#64748b">{{ fmt(t, tickDigits) }}</text>
    </g>

    <!-- 參考線（例如多重用藥門檻 5、10） -->
    <g v-for="r in refLines" :key="'ref' + r.v">
      <line v-if="r.v >= domain[0] && r.v <= domain[1]" :x1="PAD_L" :y1="yOf(r.v)" :x2="W - PAD_R" :y2="yOf(r.v)" :stroke="r.color || '#d97706'" stroke-width="1.2" stroke-dasharray="5,4" />
      <text v-if="r.v >= domain[0] && r.v <= domain[1]" :x="W - PAD_R - 2" :y="yOf(r.v) - 4" text-anchor="end" font-size="10" font-weight="700" :fill="r.color || '#d97706'">{{ r.label }}</text>
    </g>

    <g v-for="g in stats" :key="g.name">
      <template v-if="g.n">
        <!-- 鬚線與盒子 -->
        <line :x1="g.cx" :y1="yOf(g.hiW)" :x2="g.cx" :y2="yOf(g.loW)" :stroke="g.color" stroke-width="1.5" />
        <line :x1="g.cx - 10" :y1="yOf(g.hiW)" :x2="g.cx + 10" :y2="yOf(g.hiW)" :stroke="g.color" stroke-width="1.5" />
        <line :x1="g.cx - 10" :y1="yOf(g.loW)" :x2="g.cx + 10" :y2="yOf(g.loW)" :stroke="g.color" stroke-width="1.5" />
        <rect :x="g.cx - 26" :y="yOf(g.q3)" width="52" :height="Math.max(2, yOf(g.q1) - yOf(g.q3))" :fill="g.color" fill-opacity="0.16" :stroke="g.color" stroke-width="1.8" rx="4" />
        <line :x1="g.cx - 26" :y1="yOf(g.med)" :x2="g.cx + 26" :y2="yOf(g.med)" :stroke="g.color" stroke-width="3" />
        <!-- 受試者散佈點 -->
        <circle v-for="pt in g.pts" :key="pt.id" :cx="pt.x" :cy="yOf(pt.v)" r="3.6" :fill="g.color" fill-opacity="0.72" stroke="#fff" stroke-width="0.7" style="cursor: pointer"
          @mousemove="(e) => showTip(e, `<strong>${esc(pt.id)}</strong>（${esc(g.name)}）<br>${esc(label)}：${fmt(pt.v, digits)}${esc(unit ? ' ' + unit : '')}`)" @mouseleave="hideTip" />
        <!-- 平均（菱形） -->
        <polygon :points="`${g.cx},${yOf(g.mean) - 5} ${g.cx + 5},${yOf(g.mean)} ${g.cx},${yOf(g.mean) + 5} ${g.cx - 5},${yOf(g.mean)}`" fill="#0f172a" stroke="#fff" stroke-width="1" />
      </template>
      <text :x="g.cx" :y="H - PAD_B + 18" text-anchor="middle" font-size="12.5" font-weight="700" :fill="g.color">{{ g.name }}</text>
      <text :x="g.cx" :y="H - PAD_B + 33" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">
        {{ g.n ? `n=${g.n} | Med=${fmt(g.med, digits)} | M=${fmt(g.mean, digits)}` : '沒有資料' }}
      </text>
    </g>

    <!-- 顯著性括號（前兩組） -->
    <g v-if="pText && stats.length >= 2">
      <path :d="`M ${stats[0].cx} ${PAD_T - 6} L ${stats[0].cx} ${PAD_T - 11} L ${stats[1].cx} ${PAD_T - 11} L ${stats[1].cx} ${PAD_T - 6}`" fill="none" stroke="#334155" stroke-width="1.2" />
      <rect :x="(stats[0].cx + stats[1].cx) / 2 - 48" :y="PAD_T - 20" width="96" height="14" fill="#fff" />
      <text :x="(stats[0].cx + stats[1].cx) / 2" :y="PAD_T - 9" text-anchor="middle" font-size="10.5" font-weight="700" :font-family="MONO" :fill="pSig ? '#be123c' : '#0f172a'">{{ pText }}</text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 盒鬚圖＋受試者散佈點（beeswarm 抖動），黑色菱形 = 平均，粗線 = 中位數。
 * groups: [{ name, color, points: [{ id, v }] }]
 */
const props = defineProps({
  groups: { type: Array, required: true },
  label: { type: String, default: '' },
  unit: { type: String, default: '' },
  digits: { type: Number, default: 1 },
  pText: { type: String, default: '' },
  pSig: { type: Boolean, default: false },
  /** 水平參考線：[{ v, label, color }] */
  refLines: { type: Array, default: () => [] },
  /** 數值是否為整數（例如處方數）：刻度只用整數 */
  integer: { type: Boolean, default: false }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 560
const H = 340
const PAD_L = 52
const PAD_R = 20
const PAD_T = 56
const PAD_B = 44
const svg = ref()
defineExpose({ svg })

const fmt = (v, d) => (v == null ? '—' : Number(v).toFixed(d))
const quantile = (s, q) => {
  const pos = (s.length - 1) * q
  const b = Math.floor(pos)
  return s[b + 1] !== undefined ? s[b] + (pos - b) * (s[b + 1] - s[b]) : s[b]
}
// 固定的抖動（同一筆資料每次畫都在同一位置）
const jitter = (seed) => {
  let h = 0
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) | 0
  return ((Math.abs(h) % 1000) / 1000 - 0.5)
}

const allVals = computed(() => props.groups.flatMap((g) => g.points.map((p) => p.v)))
const domain = computed(() => {
  if (!allVals.value.length) return [0, 1]
  const lo = Math.min(...allVals.value, ...props.refLines.map((r) => r.v))
  const hi = Math.max(...allVals.value, ...props.refLines.map((r) => r.v))
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1
  return [lo - pad, hi + pad]
})
const step = computed(() => {
  const span = domain.value[1] - domain.value[0]
  const raw = span / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  const st = [1, 2, 2.5, 5, 10].map((m) => Number((m * mag).toPrecision(3))).find((s) => s >= raw)
  return props.integer ? Math.max(1, Math.round(st)) : st
})
// 刻度的小數位數 = 間距的小數位數（例如 0.25 → 2 位）
const tickDigits = computed(() => (String(step.value).split('.')[1] || '').length)
const ticks = computed(() => {
  const out = []
  for (let t = Math.ceil(domain.value[0] / step.value) * step.value; t <= domain.value[1] + 1e-9; t += step.value) out.push(Math.round(t * 1e6) / 1e6)
  return out
})
const yOf = (v) => PAD_T + (H - PAD_T - PAD_B) * (1 - (v - domain.value[0]) / (domain.value[1] - domain.value[0]))

const stats = computed(() => {
  const n = props.groups.length
  const plotW = W - PAD_L - PAD_R
  return props.groups.map((g, idx) => {
    const cx = PAD_L + (plotW / n) * (idx + 0.5)
    const s = g.points.map((p) => p.v).sort((a, b) => a - b)
    if (!s.length) return { ...g, cx, n: 0 }
    const q1 = quantile(s, 0.25)
    const q3 = quantile(s, 0.75)
    const iqr = q3 - q1
    return {
      ...g,
      cx,
      n: s.length,
      q1, q3,
      med: quantile(s, 0.5),
      mean: s.reduce((a, b) => a + b, 0) / s.length,
      loW: s.find((v) => v >= q1 - 1.5 * iqr),
      hiW: [...s].reverse().find((v) => v <= q3 + 1.5 * iqr),
      pts: g.points.map((p) => ({ ...p, x: cx + jitter(p.id + g.name) * 40 }))
    }
  })
})
</script>
