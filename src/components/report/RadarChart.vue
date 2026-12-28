<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />
    <g v-for="(s, i) in series" :key="'lg' + s.name" :transform="`translate(16, ${18 + i * 18})`">
      <line x1="0" y1="5" x2="18" y2="5" :stroke="s.color" stroke-width="2.5" />
      <text x="24" y="9" font-size="11.5" font-weight="700" :fill="s.color">{{ s.name }}</text>
    </g>
    <!-- 同心圓（z 刻度） -->
    <g v-for="r in rings" :key="r">
      <polygon :points="ringPts(r)" fill="none" :stroke="r === 0 ? '#64748b' : '#e2e8f0'" :stroke-width="r === 0 ? 1.4 : 1" :stroke-dasharray="r === 0 ? '5,4' : ''" />
      <text :x="CX + 4" :y="CY - rOf(r) - 3" font-size="10" :font-family="MONO" fill="#94a3b8">{{ r > 0 ? '+' + r : r }}</text>
    </g>
    <!-- 軸線與標籤 -->
    <g v-for="(a, i) in axes" :key="a.key">
      <line :x1="CX" :y1="CY" :x2="px(i, range[1])[0]" :y2="px(i, range[1])[1]" stroke="#e2e8f0" />
      <text :x="lab(i)[0]" :y="lab(i)[1]" :text-anchor="lab(i)[2]" font-size="11" font-weight="600" fill="#1e293b">{{ a.label }}</text>
    </g>
    <!-- 各組輪廓 -->
    <g v-for="s in series" :key="s.name">
      <polygon :points="s.vals.map((v, i) => px(i, v).join(',')).join(' ')" :fill="s.color" fill-opacity="0.12" :stroke="s.color" stroke-width="2" stroke-linejoin="round" />
      <circle v-for="(v, i) in s.vals" :key="i" :cx="px(i, v)[0]" :cy="px(i, v)[1]" r="3.2" :fill="s.color" stroke="#fff" stroke-width="0.8" style="cursor: pointer"
        @mousemove="(e) => showTip(e, `<strong>${esc(axes[i].label)}</strong>｜${esc(s.name)}<br>中位數 z = ${v.toFixed(2)}`)" @mouseleave="hideTip" />
    </g>
    <text :x="W - 12" :y="H - 10" text-anchor="end" font-size="10.5" fill="#94a3b8">數值＝各組中位數的穩健 z 分數；虛線＝整體中位數（z = 0），越往外越高</text>
  </svg>
</template>

<script setup>
// 雷達圖：各組在多項指標的中位數 z 分數輪廓
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'

const props = defineProps({
  axes: { type: Array, required: true }, // [{ key, label }]
  series: { type: Array, required: true } // [{ name, color, vals: [z…]（與 axes 同順序） }]
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 620, H = 540, CX = 310, CY = 280, R = 190
const svg = ref()
defineExpose({ svg })

const range = computed(() => {
  const m = Math.max(1, ...props.series.flatMap((s) => s.vals.map((v) => Math.abs(v))))
  const lim = Math.ceil(m * 2) / 2
  return [-lim, lim]
})
const rings = computed(() => {
  const out = []
  const step = range.value[1] > 2 ? 1 : 0.5
  for (let r = range.value[0]; r <= range.value[1] + 1e-9; r += step) out.push(Math.round(r * 10) / 10)
  return out
})
const rOf = (v) => ((Math.max(range.value[0], Math.min(range.value[1], v)) - range.value[0]) / (range.value[1] - range.value[0])) * R
const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / props.axes.length
const px = (i, v) => [CX + rOf(v) * Math.cos(ang(i)), CY + rOf(v) * Math.sin(ang(i))]
const ringPts = (r) => props.axes.map((_, i) => px(i, r).join(',')).join(' ')
const lab = (i) => {
  const a = ang(i), x = CX + (R + 16) * Math.cos(a), y = CY + (R + 16) * Math.sin(a) + 4
  return [x, y, Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end']
}
</script>
