<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS" xmlns="http://www.w3.org/2000/svg">
    <rect :width="W" :height="H" fill="#fff" />
    <text v-if="title" :x="PAD_L" y="18" font-size="12" font-weight="700" fill="#0f172a">{{ title }}</text>
    <text v-for="(c, j) in cols" :key="'c' + c" :x="PAD_L + j * CELL + CELL / 2" :y="PAD_T - 8" text-anchor="start" font-size="10.5" font-weight="600" fill="#1e293b"
      :transform="`rotate(-45, ${PAD_L + j * CELL + CELL / 2}, ${PAD_T - 8})`">{{ c }}</text>
    <template v-for="(r, i) in rows" :key="'r' + r">
      <text :x="PAD_L - 8" :y="PAD_T + i * CELL + CELL / 2 + 4" text-anchor="end" font-size="10.5" font-weight="600" fill="#1e293b">{{ r }}</text>
      <g v-for="(c, j) in cols" :key="c">
        <rect :x="PAD_L + j * CELL" :y="PAD_T + i * CELL" :width="CELL - 1" :height="CELL - 1" rx="3" :fill="fill(i, j)" style="cursor: pointer"
          @mousemove="(e) => showTip(e, tip(i, j))" @mouseleave="hideTip" />
        <text :x="PAD_L + j * CELL + CELL / 2" :y="PAD_T + i * CELL + CELL / 2 + 3.5" text-anchor="middle" font-size="9" :font-family="MONO"
          :font-weight="cell(i, j)?.p < 0.05 ? 700 : 400" :fill="textFill(i, j)" pointer-events="none">{{ cellText(i, j) }}</text>
      </g>
    </template>
    <!-- 色階說明 -->
    <g :transform="`translate(${PAD_L}, ${H - 22})`">
      <rect v-for="k in 11" :key="k" :x="(k - 1) * 18" y="0" width="17" height="10" :fill="scale((k - 6) / 5)" />
      <text x="-6" y="9" text-anchor="end" font-size="10" :font-family="MONO" fill="#64748b">−1</text>
      <text x="204" y="9" font-size="10" :font-family="MONO" fill="#64748b">+1</text>
      <text x="236" y="9" font-size="10" fill="#64748b">{{ legend }}（粗體：p &lt; .05；*：FDR q &lt; .05）</text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 兩組不同指標之間的相關熱圖（列 × 欄，例如腕動儀指標 × 血液生物標記）。
 * 正相關為靛藍、負相關為玫瑰色，顏色越深相關越強。cells[i][j] = { rho, p, n, q } 或 null
 */
const props = defineProps({
  rows: { type: Array, required: true },
  cols: { type: Array, required: true },
  cells: { type: Array, required: true },
  title: { type: String, default: '' },
  legend: { type: String, default: 'Spearman ρ' }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const CELL = 34
const PAD_L = 128
const PAD_T = computed(() => (props.title ? 118 : 100))
const W = computed(() => PAD_L + props.cols.length * CELL + 80)
const H = computed(() => PAD_T.value + props.rows.length * CELL + 40)
const svg = ref()
defineExpose({ svg })

const cell = (i, j) => props.cells[i]?.[j]
const scale = (v) => {
  const a = Math.min(1, Math.abs(v) / 0.8)
  return v >= 0 ? `rgba(79, 70, 229, ${(0.06 + a * 0.84).toFixed(2)})` : `rgba(190, 18, 60, ${(0.06 + a * 0.74).toFixed(2)})`
}
const fill = (i, j) => (cell(i, j) ? scale(cell(i, j).rho) : '#f8fafc')
const textFill = (i, j) => (cell(i, j) && Math.abs(cell(i, j).rho) >= 0.45 ? '#ffffff' : '#1e293b')
const cellText = (i, j) => {
  const c = cell(i, j)
  return c ? c.rho.toFixed(2).replace('0.', '.').replace('-.', '−.') + (c.q != null && c.q < 0.05 ? '*' : '') : '—'
}
const fmtP = (p) => (p < 0.001 ? '< .001' : p.toFixed(3))
const tip = (i, j) => {
  const c = cell(i, j)
  const name = `<strong>${esc(props.rows[i])} × ${esc(props.cols[j])}</strong>`
  return c ? `${name}<br>${esc(props.legend)} = ${c.rho.toFixed(2)}<br>p = ${fmtP(c.p)}${c.q != null ? `｜q = ${fmtP(c.q)}` : ''}｜n = ${c.n}` : `${name}<br>資料不足`
}
</script>
