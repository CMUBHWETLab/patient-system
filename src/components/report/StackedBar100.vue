<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <!-- 圖例 -->
    <g :transform="`translate(${PAD_L}, 8)`">
      <g v-for="(c, i) in categories" :key="c.key" :transform="`translate(${i * LEG}, 0)`">
        <rect width="11" height="11" rx="2" :fill="c.color" />
        <text x="16" y="10" font-size="11" fill="#334155">{{ c.label }}</text>
      </g>
    </g>
    <!-- 0–100% 刻度 -->
    <g v-for="t in [0, 25, 50, 75, 100]" :key="t">
      <line :x1="xOf(t)" :y1="PAD_T - 4" :x2="xOf(t)" :y2="H - PAD_B + 4" stroke="#e2e8f0" />
      <text :x="xOf(t)" :y="H - PAD_B + 18" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t }}%</text>
    </g>
    <g v-for="(r, i) in bars" :key="r.name">
      <text :x="PAD_L - 10" :y="cy(i) + 4" text-anchor="end" font-size="12.5" font-weight="700" :fill="r.color || '#1e293b'">{{ r.name }}</text>
      <text :x="PAD_L - 10" :y="cy(i) + 18" text-anchor="end" font-size="10" :font-family="MONO" fill="#64748b">n={{ r.total }}</text>
      <template v-for="s in r.segs" :key="s.key">
        <rect :x="xOf(s.x0)" :y="cy(i) - BAR / 2" :width="Math.max(0, xOf(s.x0 + s.pct) - xOf(s.x0))" :height="BAR" :fill="s.color" stroke="#fff" stroke-width="1.5" style="cursor: pointer"
          @mousemove="(e) => showTip(e, `<strong>${esc(r.name)}｜${esc(s.label)}</strong><br>${s.n} / ${r.total} 人（${s.pct.toFixed(1)}%）`)" @mouseleave="hideTip" />
        <text v-if="s.pct >= 9" :x="xOf(s.x0 + s.pct / 2)" :y="cy(i) + 4" text-anchor="middle" font-size="11" font-weight="700" :font-family="MONO" fill="#fff" pointer-events="none">{{ s.pct.toFixed(1) }}%</text>
      </template>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 100% 堆疊橫條圖：每列一組，各段 = 各類別的人數比例。
 * categories: [{ key, label, color }]；rows: [{ name, color, counts: { [key]: n } }]
 */
const props = defineProps({
  categories: { type: Array, required: true },
  rows: { type: Array, required: true }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 600
const ROW = 50
const BAR = 26
const PAD_L = 80
const PAD_R = 16
const PAD_T = 36
const PAD_B = 28
const H = computed(() => PAD_T + props.rows.length * ROW + PAD_B)
const LEG = computed(() => Math.min(150, Math.floor((W - PAD_L) / Math.max(1, props.categories.length))))
const svg = ref()
defineExpose({ svg })

const xOf = (pct) => PAD_L + ((W - PAD_L - PAD_R) * pct) / 100
const cy = (i) => PAD_T + i * ROW + ROW / 2 - 4

const bars = computed(() =>
  props.rows.map((r) => {
    const total = props.categories.reduce((s, c) => s + (r.counts[c.key] || 0), 0)
    let x0 = 0
    const segs = props.categories.map((c) => {
      const n = r.counts[c.key] || 0
      const pct = total ? (100 * n) / total : 0
      const seg = { ...c, n, pct, x0 }
      x0 += pct
      return seg
    })
    return { ...r, total, segs }
  })
)
</script>
