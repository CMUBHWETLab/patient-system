<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <!-- 圖例 -->
    <g :transform="`translate(${PAD_L}, 6)`">
      <g v-for="(g, i) in groups" :key="g.name" :transform="`translate(${i * 80}, 0)`">
        <rect width="10" height="10" rx="2" :fill="g.color" />
        <text x="14" y="9" font-size="11" fill="#334155">{{ g.name }}</text>
      </g>
    </g>
    <g v-for="t in [0, 25, 50, 75, 100]" :key="t">
      <line :x1="xOf(t)" :y1="PAD_T" :x2="xOf(t)" :y2="H - PAD_B" stroke="#eef2f7" />
      <text :x="xOf(t)" :y="H - PAD_B + 14" text-anchor="middle" font-size="10" :font-family="MONO" fill="#94a3b8">{{ t }}%</text>
    </g>
    <g v-for="(r, i) in rows" :key="r.label">
      <rect v-if="i % 2 === 0" x="0" :y="y0(i)" :width="W" :height="rowH" fill="#f8fafc" opacity="0.7" />
      <text :x="PAD_L - 8" :y="y0(i) + rowH / 2 + 4" text-anchor="end" font-size="11.5" font-weight="600" fill="#1e293b">{{ r.label }}</text>
      <rect v-for="(b, j) in r.bars" :key="b.group" :x="PAD_L" :y="y0(i) + 4 + j * (BAR + 1)" :width="Math.max(1, xOf(b.pct) - PAD_L)" :height="BAR" rx="2"
        :fill="b.color" style="cursor: pointer"
        @mousemove="(e) => showTip(e, `<strong>${esc(r.label)}｜${esc(b.group)}</strong><br>${b.n} / ${b.N} 人（${b.pct.toFixed(1)}%）<br>${esc(testName)} p = ${fmtP(r.p)}`)" @mouseleave="hideTip" />
      <text :x="W - 6" :y="y0(i) + rowH / 2 + 4" text-anchor="end" font-size="10.5" :font-family="MONO" :font-weight="r.p < 0.05 ? 700 : 400"
        :fill="r.p < 0.05 ? '#166534' : '#94a3b8'">p={{ fmtP(r.p) }}{{ r.p < 0.05 ? '*' : '' }}</text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 分組盛行率橫條圖：每列一個藥物類別，每組一條細橫條，右側為 Fisher 精確檢定 p 值。
 * groups: [{ name, color }]；rows: [{ label, p, bars: [{ group, color, n, N, pct }] }]
 */
const props = defineProps({
  groups: { type: Array, required: true },
  rows: { type: Array, required: true },
  /** 右側 p 值的檢定名稱 */
  testName: { type: String, default: 'Fisher' }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 600
const BAR = 6
const PAD_L = 140
const PAD_R = 70
const PAD_T = 26
const PAD_B = 22
const rowH = computed(() => Math.max(24, 8 + props.groups.length * (BAR + 1)))
const H = computed(() => PAD_T + props.rows.length * rowH.value + PAD_B)
const svg = ref()
defineExpose({ svg })

const xOf = (pct) => PAD_L + ((W - PAD_L - PAD_R) * pct) / 100
const y0 = (i) => PAD_T + i * rowH.value
const fmtP = (p) => (p == null ? '—' : p < 0.001 ? '<.001' : p.toFixed(3).replace(/^0/, ''))
</script>
