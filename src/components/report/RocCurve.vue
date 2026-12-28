<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />
    <g v-for="t in TICKS" :key="t">
      <line :x1="xOf(t)" :y1="Y0" :x2="xOf(t)" :y2="Y1" stroke="#f1f5f9" />
      <line :x1="X0" :y1="yOf(t)" :x2="X1" :y2="yOf(t)" stroke="#f1f5f9" />
      <text :x="xOf(t)" :y="Y1 + 15" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t.toFixed(1) }}</text>
      <text :x="X0 - 6" :y="yOf(t) + 4" text-anchor="end" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t.toFixed(1) }}</text>
    </g>
    <rect :x="X0" :y="Y0" :width="X1 - X0" :height="Y1 - Y0" fill="none" stroke="#334155" />
    <line :x1="xOf(0)" :y1="yOf(0)" :x2="xOf(1)" :y2="yOf(1)" stroke="#94a3b8" stroke-dasharray="5,4" />
    <g v-for="c in curves" :key="c.label">
      <path :d="'M ' + c.pts.map((p) => `${xOf(p.fpr)},${yOf(p.tpr)}`).join(' L ')" fill="none" :stroke="c.color" stroke-width="2.2" stroke-linejoin="round" />
      <circle :cx="xOf(c.best.fpr)" :cy="yOf(c.best.tpr)" r="4.5" fill="#fff" :stroke="c.color" stroke-width="2" style="cursor: pointer"
        @mousemove="(e) => showTip(e, `<strong>${esc(c.label)}</strong> 最佳切點（Youden）<br>${esc(c.cutText)}<br>敏感度 ${(c.best.tpr * 100).toFixed(0)}%｜特異度 ${((1 - c.best.fpr) * 100).toFixed(0)}%`)" @mouseleave="hideTip" />
    </g>
    <!-- 圖例（右下） -->
    <g :transform="`translate(${X1 - 236}, ${Y1 - 12 - curves.length * 18})`">
      <rect x="-8" y="-6" width="240" :height="curves.length * 18 + 8" fill="#fff" fill-opacity="0.92" stroke="#e2e8f0" rx="4" />
      <g v-for="(c, i) in curves" :key="'lg' + c.label" :transform="`translate(0, ${i * 18})`">
        <line x1="0" y1="5" x2="16" y2="5" :stroke="c.color" stroke-width="2.5" />
        <text x="22" y="9" font-size="11" fill="#0f172a"><tspan font-weight="700">{{ c.label }}</tspan> <tspan :font-family="MONO">AUC {{ c.aucText }}</tspan></text>
      </g>
    </g>
    <text :x="(X0 + X1) / 2" :y="H - 6" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">1 − 特異度（偽陽性率）</text>
    <text :x="14" :y="(Y0 + Y1) / 2" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155" :transform="`rotate(-90 14 ${(Y0 + Y1) / 2})`">敏感度（真陽性率）</text>
    <text :x="X0" :y="18" font-size="11.5" font-weight="700" fill="#334155">{{ title }}</text>
  </svg>
</template>

<script setup>
// ROC 曲線：每條線＝一個指標區分兩組的能力，空心圓＝Youden 最佳切點，虛線＝隨機猜測（AUC = 0.5）
import { esc, hideTip, showTip } from '@/lib/svgTip'
import { ref } from 'vue'

defineProps({
  curves: { type: Array, required: true }, // [{ label, color, pts, best, aucText, cutText }]
  title: { type: String, default: '' }
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 520, H = 520, X0 = 56, X1 = 500, Y0 = 34, Y1 = 474
const TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1]
const svg = ref()
defineExpose({ svg })
const xOf = (v) => X0 + v * (X1 - X0)
const yOf = (v) => Y1 - v * (Y1 - Y0)
</script>
