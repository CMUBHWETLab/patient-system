<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />
    <!-- 圖例 -->
    <g v-for="(g, i) in groups" :key="'lg' + g.name" :transform="`translate(${PAD_L + i * 120}, 16)`">
      <rect width="14" height="10" :fill="g.color" fill-opacity="0.4" :stroke="g.color" />
      <text x="20" y="9" font-size="11.5" font-weight="700" :fill="g.color">{{ g.name }}</text>
    </g>
    <!-- 格線 -->
    <g v-for="t in TICKS" :key="t">
      <line :x1="xOf(t)" :y1="PAD_T - 10" :x2="xOf(t)" :y2="H - PAD_B" :stroke="t === 0 ? '#94a3b8' : '#eef2f7'" :stroke-dasharray="t === 0 ? '4,3' : ''" />
      <text :x="xOf(t)" :y="H - PAD_B + 16" text-anchor="middle" font-size="11" :font-family="MONO" fill="#64748b">{{ t > 0 ? '+' + t : t }}</text>
    </g>
    <text :x="(PAD_L + W - PAD_R) / 2" :y="H - 6" text-anchor="middle" font-size="11" fill="#475569">{{ xTitle }}</text>
    <!-- 每個指標一列 -->
    <g v-for="(r, i) in ridges" :key="r.key">
      <line :x1="PAD_L" :y1="baseY(i)" :x2="W - PAD_R" :y2="baseY(i)" stroke="#cbd5e1" />
      <text :x="PAD_L - 8" :y="baseY(i) - 3" text-anchor="end" font-size="11.5" font-weight="600" fill="#1e293b">{{ r.label }}</text>
      <g v-for="c in r.curves" :key="c.name">
        <path :d="c.path" :fill="c.color" fill-opacity="0.28" :stroke="c.color" stroke-width="1.3" style="cursor: pointer"
          @mousemove="(e) => showTip(e, `<strong>${esc(r.label)}</strong>｜${esc(c.name)}<br>n = ${c.n}｜中位數 z = ${c.med.toFixed(2)}`)" @mouseleave="hideTip" />
        <line :x1="xOf(c.med)" :y1="baseY(i)" :x2="xOf(c.med)" :y2="baseY(i) - 7" :stroke="c.color" stroke-width="2.2" />
      </g>
    </g>
  </svg>
</template>

<script setup>
// 山脊圖（ridgeline）：每列一個指標，各組的分布（核密度）疊在同一列；先以全部受試者標準化成 z 分數，讓不同單位的指標可以放在同一張圖比較
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'
import { bandwidth, clean, kde, linspace, quantile } from '@/lib/multivar'

const props = defineProps({
  rows: { type: Array, required: true }, // [{ key, label }]
  groups: { type: Array, required: true }, // [{ name, color, z: { key: [z…] } }]
  xTitle: { type: String, default: '穩健 z 分數（以全部受試者的中位數與 IQR 標準化；0 = 整體中位數）' }
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 640, PAD_L = 120, PAD_R = 20, PAD_T = 56, PAD_B = 42, ROW = 30, PEAK = 44
const TICKS = [-3, -2, -1, 0, 1, 2, 3]
const LIM = 3.5 // 超過 ±3.5 的極端值不畫進密度（圖說會註明人數）
const H = computed(() => PAD_T + props.rows.length * ROW + PAD_B)
const svg = ref()
defineExpose({ svg })
const xOf = (z) => PAD_L + ((Math.max(-LIM, Math.min(LIM, z)) + LIM) / (2 * LIM)) * (W - PAD_L - PAD_R)
const baseY = (i) => PAD_T + (i + 1) * ROW

const ridges = computed(() => {
  const grid = linspace(-LIM, LIM, 90)
  const raw = props.rows.map((r) => ({
    ...r,
    curves: props.groups.map((g) => {
      const v = clean(g.z[r.key] || []).filter((z) => Math.abs(z) <= LIM)
      return { name: g.name, color: g.color, n: v.length, med: v.length ? quantile([...v].sort((a, b) => a - b), 0.5) : 0, dens: v.length >= 2 ? kde(v, grid, Math.max(0.18, bandwidth(v))) : null }
    }).filter((c) => c.dens)
  }))
  const maxD = Math.max(1e-9, ...raw.flatMap((r) => r.curves.flatMap((c) => c.dens)))
  return raw.map((r, i) => ({
    ...r,
    curves: r.curves.map((c) => ({
      ...c,
      path: `M ${xOf(-LIM)},${baseY(i)} ` + grid.map((z, k) => `L ${xOf(z)},${baseY(i) - (c.dens[k] / maxD) * PEAK}`).join(' ') + ` L ${xOf(LIM)},${baseY(i)} Z`
    }))
  }))
})
</script>
