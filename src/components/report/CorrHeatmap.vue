<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block' }" :font-family="SANS">
    <template v-for="(a, i) in labels" :key="a">
      <text :x="PAD_L - 8" :y="PAD_T + i * CELL + CELL / 2 + 4" text-anchor="end" font-size="10.5" font-weight="600" fill="#1e293b">{{ a }}</text>
      <text :x="PAD_L + i * CELL + CELL / 2" :y="PAD_T - 8" text-anchor="start" font-size="10.5" font-weight="600" fill="#1e293b"
        :transform="`rotate(-45, ${PAD_L + i * CELL + CELL / 2}, ${PAD_T - 8})`">{{ a }}</text>
      <g v-for="(b, j) in labels" :key="b">
        <rect :x="PAD_L + j * CELL" :y="PAD_T + i * CELL" :width="CELL - 1" :height="CELL - 1" rx="3" :fill="fill(i, j)" style="cursor: pointer"
          @mousemove="(e) => showTip(e, tip(i, j))" @mouseleave="hideTip" />
        <text :x="PAD_L + j * CELL + CELL / 2" :y="PAD_T + i * CELL + CELL / 2 + 3.5" text-anchor="middle" font-size="9" :font-family="MONO"
          :font-weight="!diag(i, j) && cell(i, j)?.p < 0.05 ? 700 : 400" :fill="textFill(i, j)" pointer-events="none">{{ cellText(i, j) }}</text>
      </g>
    </template>
    <!-- 色階說明 -->
    <g :transform="`translate(${PAD_L}, ${H - 22})`">
      <rect v-for="k in 11" :key="k" :x="(k - 1) * 18" y="0" width="17" height="10" :fill="scale((k - 6) / 5)" />
      <text x="-6" y="9" text-anchor="end" font-size="10" :font-family="MONO" fill="#64748b">−1</text>
      <text x="204" y="9" font-size="10" :font-family="MONO" fill="#64748b">+1</text>
      <text x="236" y="9" font-size="10" fill="#64748b">Spearman ρ（粗體：p &lt; .05）</text>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

/**
 * 相關矩陣熱圖：正相關為靛藍、負相關為玫瑰色，顏色越深相關越強。
 * labels: 指標名稱；cells[i][j] = { rho, p, n } 或 null
 */
const props = defineProps({
  labels: { type: Array, required: true },
  cells: { type: Array, required: true }
})

const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const CELL = 34
const PAD_L = 120
const PAD_T = 104
const W = computed(() => PAD_L + props.labels.length * CELL + 80) // 右邊留空間給斜放的欄名
const H = computed(() => PAD_T + props.labels.length * CELL + 40)
const svg = ref()
defineExpose({ svg })

const diag = (i, j) => i === j
const cell = (i, j) => props.cells[i]?.[j]
/** -1..1 → 顏色（正：靛藍、負：玫瑰） */
const scale = (v) => {
  const a = Math.min(1, Math.abs(v) / 0.8)
  return v >= 0 ? `rgba(79, 70, 229, ${(0.06 + a * 0.84).toFixed(2)})` : `rgba(190, 18, 60, ${(0.06 + a * 0.74).toFixed(2)})`
}
const fill = (i, j) => (diag(i, j) ? '#e2e8f0' : cell(i, j) ? scale(cell(i, j).rho) : '#f8fafc')
const textFill = (i, j) => (diag(i, j) ? '#64748b' : cell(i, j) && Math.abs(cell(i, j).rho) >= 0.45 ? '#ffffff' : '#1e293b')
const cellText = (i, j) => (diag(i, j) ? '1' : cell(i, j) ? cell(i, j).rho.toFixed(2).replace('0.', '.').replace('-.', '−.') : '—')
const fmtP = (p) => (p < 0.001 ? '< .001' : p.toFixed(3))
const tip = (i, j) => {
  if (diag(i, j)) return `<strong>${esc(props.labels[i])}</strong>`
  const c = cell(i, j)
  return c
    ? `<strong>${esc(props.labels[i])} × ${esc(props.labels[j])}</strong><br>Spearman ρ = ${c.rho.toFixed(2)}<br>p = ${fmtP(c.p)}｜n = ${c.n}`
    : `<strong>${esc(props.labels[i])} × ${esc(props.labels[j])}</strong><br>資料不足`
}
</script>
