<template>
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />
    <g v-for="(g, i) in groups" :key="'lg' + g.name" :transform="`translate(${PAD_L + i * 120}, 16)`">
      <circle cx="5" cy="5" r="4.5" :fill="g.color" />
      <text x="14" y="9" font-size="11.5" font-weight="700" :fill="g.color">{{ g.name }}</text>
    </g>
    <g v-for="t in xs.ticks" :key="'x' + t">
      <line :x1="xOf(t)" :y1="PAD_T" :x2="xOf(t)" :y2="H - PAD_B" :stroke="t === 0 ? '#94a3b8' : '#f1f5f9'" :stroke-dasharray="t === 0 ? '4,3' : ''" />
      <text :x="xOf(t)" :y="H - PAD_B + 15" text-anchor="middle" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t }}</text>
    </g>
    <g v-for="t in ys.ticks" :key="'y' + t">
      <line :x1="PAD_L" :y1="yOf(t)" :x2="W - PAD_R" :y2="yOf(t)" :stroke="t === 0 ? '#94a3b8' : '#f1f5f9'" :stroke-dasharray="t === 0 ? '4,3' : ''" />
      <text :x="PAD_L - 6" :y="yOf(t) + 4" text-anchor="end" font-size="10.5" :font-family="MONO" fill="#64748b">{{ t }}</text>
    </g>
    <rect :x="PAD_L" :y="PAD_T" :width="W - PAD_L - PAD_R" :height="H - PAD_T - PAD_B" fill="none" stroke="#334155" />
    <text :x="(PAD_L + W - PAD_R) / 2" :y="H - 8" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">PC1（{{ res.explained[0].toFixed(1) }}%）</text>
    <text :x="14" :y="(PAD_T + H - PAD_B) / 2" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155" :transform="`rotate(-90 14 ${(PAD_T + H - PAD_B) / 2})`">PC2（{{ res.explained[1].toFixed(1) }}%）</text>

    <!-- 各組 68% 信賴橢圓 -->
    <ellipse v-for="e in ellipses" :key="'e' + e.name" :cx="xOf(e.cx)" :cy="yOf(e.cy)" :rx="e.rx * sx" :ry="e.ry * sy" :transform="`rotate(${-e.angle} ${xOf(e.cx)} ${yOf(e.cy)})`"
      :fill="e.color" fill-opacity="0.07" :stroke="e.color" stroke-width="1.4" stroke-dasharray="5,3" />
    <!-- 受試者 -->
    <circle v-for="p in res.scores" :key="p.id" :cx="xOf(p.x)" :cy="yOf(p.y)" r="3.8" :fill="colorOf(p.group)" fill-opacity="0.8" stroke="#fff" stroke-width="0.7" style="cursor: pointer"
      @mousemove="(e) => showTip(e, `<strong>${esc(p.id)}</strong>（${esc(p.group)}）<br>PC1 = ${p.x.toFixed(2)}｜PC2 = ${p.y.toFixed(2)}`)" @mouseleave="hideTip" />
    <!-- 負荷量箭頭（最長的幾個） -->
    <defs>
      <marker id="pca-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#334155" /></marker>
    </defs>
    <g v-for="a in arrows" :key="a.key">
      <line :x1="xOf(0)" :y1="yOf(0)" :x2="xOf(a.x)" :y2="yOf(a.y)" stroke="#334155" stroke-width="1.3" marker-end="url(#pca-arrow)" />
      <text :x="a.lx" :y="a.ly + 4" :text-anchor="a.x >= 0 ? 'start' : 'end'" font-size="11" font-weight="700" fill="#0f172a" stroke="#fff" stroke-width="3" paint-order="stroke">{{ a.label }}</text>
    </g>
  </svg>
</template>

<script setup>
// PCA 雙標圖：點＝受試者的主成分分數，虛線橢圓＝各組 68% 信賴橢圓，箭頭＝各指標的負荷量（只畫最長的幾個，避免擁擠）
import { computed, ref } from 'vue'
import { esc, hideTip, showTip } from '@/lib/svgTip'
import { ellipse, niceTicks } from '@/lib/multivar'

const props = defineProps({
  res: { type: Object, required: true }, // multivar.pca() 的結果
  groups: { type: Array, required: true }, // [{ name, color }]
  labels: { type: Object, required: true }, // { key: 顯示名稱 }
  maxArrows: { type: Number, default: 8 }
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const W = 620, H = 520, PAD_L = 50, PAD_R = 20, PAD_T = 40, PAD_B = 44
const svg = ref()
defineExpose({ svg })
const colorOf = (name) => props.groups.find((g) => g.name === name)?.color || '#64748b'

const lim = computed(() => {
  const m = Math.max(1, ...props.res.scores.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)])) * 1.12
  return m
})
const xs = computed(() => niceTicks(-lim.value, lim.value, 6))
const ys = computed(() => niceTicks(-lim.value, lim.value, 6))
const sx = computed(() => (W - PAD_L - PAD_R) / (2 * lim.value))
const sy = computed(() => (H - PAD_T - PAD_B) / (2 * lim.value))
const xOf = (v) => PAD_L + (v + lim.value) * sx.value
const yOf = (v) => H - PAD_B - (v + lim.value) * sy.value

const ellipses = computed(() => props.groups.map((g) => {
  const e = ellipse(props.res.scores.filter((p) => p.group === g.name))
  return e ? { ...e, name: g.name, color: g.color } : null
}).filter(Boolean))

const arrows = computed(() => {
  const L = props.res.loadings.map((l, j) => ({ key: props.res.keys[j], label: props.labels[props.res.keys[j]] || props.res.keys[j], x: l[0], y: l[1], len: Math.hypot(l[0], l[1]) }))
  const top = L.sort((a, b) => b.len - a.len).slice(0, props.maxArrows)
  const scale = (lim.value * 0.72) / Math.max(1e-9, top[0]?.len || 1)
  const out = top.map((a) => ({ ...a, x: a.x * scale, y: a.y * scale, lx: xOf(a.x * scale * 1.1), ly: yOf(a.y * scale * 1.1) }))
  // 標籤互相推開（同一側、垂直距離 < 13 px 的往上下錯開）
  for (let it = 0; it < 30; it++) {
    let moved = false
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const A = out[i], B = out[j]
        if ((A.x >= 0) !== (B.x >= 0) || Math.abs(A.lx - B.lx) > 90) continue
        const dy = B.ly - A.ly
        if (Math.abs(dy) < 13) {
          const push = (13 - Math.abs(dy)) / 2 + 0.5
          const dir = dy >= 0 ? 1 : -1
          A.ly -= push * dir
          B.ly += push * dir
          moved = true
        }
      }
    }
    if (!moved) break
  }
  return out
})
</script>
