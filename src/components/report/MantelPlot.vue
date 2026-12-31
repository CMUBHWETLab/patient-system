<template>
  <!-- Mantel 相關性檢定圖：右上三角＝變項間 Spearman ρ 熱圖；左側節點（變項組）以曲線連到每個變項，線色＝Mantel p、線寬＝Mantel r -->
  <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ maxWidth: W + 'px', display: 'block', margin: '0 auto' }" :font-family="SANS">
    <rect :width="W" :height="H" fill="#fff" />

    <!-- 欄標籤（上方，斜放） -->
    <text v-for="(l, j) in labels" :key="'c' + j" :x="OX + j * C + C / 2" :y="OY - 6" font-size="10.5" font-weight="600" fill="#1e293b"
      :transform="`rotate(-45 ${OX + j * C + C / 2} ${OY - 6})`">{{ l }}</text>
    <!-- 列標籤（右側） -->
    <text v-for="(l, i) in labels" :key="'r' + i" :x="OX + n * C + 6" :y="OY + i * C + C / 2 + 4" font-size="10.5" font-weight="600" fill="#1e293b">{{ l }}</text>

    <!-- 熱圖（含對角線的右上三角） -->
    <g v-for="(row, i) in labels" :key="'row' + i">
      <g v-for="j in n" v-show="j - 1 >= i" :key="'cell' + i + '-' + j">
        <rect :x="OX + (j - 1) * C" :y="OY + i * C" :width="C - 1" :height="C - 1" rx="2" :fill="fill(i, j - 1)">
          <title>{{ tip(i, j - 1) }}</title>
        </rect>
        <text v-if="i !== j - 1 && corr[i]?.[j - 1]" :x="OX + (j - 1) * C + C / 2" :y="OY + i * C + C / 2 + 4" text-anchor="middle" font-size="10"
          :font-family="MONO" :fill="Math.abs(corr[i][j - 1].rho) >= 0.45 ? '#fff' : '#1e293b'" pointer-events="none">{{ stars(corr[i][j - 1].p) }}</text>
      </g>
    </g>

    <!-- 連線：不顯著的先畫，顯著的畫在上層 -->
    <path v-for="l in drawn" :key="'l' + l.node + l.target" :d="l.d" fill="none" :stroke="l.color" :stroke-width="l.width" stroke-linecap="round"
      :stroke-opacity="l.sig ? 0.95 : 0.7"><title>{{ l.tip }}</title></path>
    <circle v-for="l in drawn" :key="'e' + l.node + l.target" :cx="l.tx" :cy="l.ty" r="2.2" :fill="l.sig ? l.color : '#94a3b8'" />
    <!-- 顯著連線的 r 值 -->
    <g v-for="l in drawn.filter((x) => x.sig)" :key="'t' + l.node + l.target" pointer-events="none">
      <rect :x="l.lx - 26" :y="l.ly - 8" width="52" height="14" rx="3" fill="#fff" fill-opacity="0.85" />
      <text :x="l.lx" :y="l.ly + 3" text-anchor="middle" font-size="9.5" font-weight="700" :font-family="MONO" :fill="l.color">r={{ rTxt(l.r) }}{{ stars(l.p) }}</text>
    </g>

    <!-- 節點 -->
    <g v-for="nd in nodePos" :key="'n' + nd.key">
      <circle :cx="nd.x" :cy="nd.y" r="7" :fill="nd.color" stroke="#fff" stroke-width="2" />
      <text :x="nd.x - 12" :y="nd.y + 4" text-anchor="end" font-size="11.5" font-weight="700" fill="#1e293b">{{ nd.label }}</text>
    </g>

    <!-- 圖例 -->
    <g :transform="`translate(${24}, ${H - 62})`">
      <text x="0" y="0" font-size="10.5" font-weight="700" fill="#334155">Spearman ρ</text>
      <rect v-for="k in 11" :key="'cb' + k" :x="(k - 1) * 14" y="8" width="13" height="10" :fill="scale((k - 6) / 5)" />
      <text x="0" y="31" font-size="9.5" :font-family="MONO" fill="#64748b">−1</text>
      <text x="154" y="31" text-anchor="end" font-size="9.5" :font-family="MONO" fill="#64748b">+1</text>
      <text x="0" y="46" font-size="9.5" fill="#64748b">格內 * p &lt; .05、** p &lt; .01、*** p &lt; .001</text>

      <text x="250" y="0" font-size="10.5" font-weight="700" fill="#334155">Mantel p</text>
      <g v-for="(c, k) in P_LEG" :key="'pl' + k" :transform="`translate(250, ${12 + k * 14})`">
        <line x1="0" y1="0" x2="22" y2="0" :stroke="c.color" stroke-width="3" stroke-linecap="round" />
        <text x="28" y="4" font-size="10" fill="#334155">{{ c.label }}</text>
      </g>

      <text x="390" y="0" font-size="10.5" font-weight="700" fill="#334155">Mantel r</text>
      <g v-for="(c, k) in R_LEG" :key="'rl' + k" :transform="`translate(390, ${12 + k * 14})`">
        <line x1="0" y1="0" x2="22" y2="0" stroke="#64748b" :stroke-width="c.width" stroke-linecap="round" />
        <text x="28" y="4" font-size="10" fill="#334155">{{ c.label }}</text>
      </g>
    </g>
  </svg>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  labels: { type: Array, required: true },   // 熱圖變項名稱
  corr: { type: Array, required: true },     // [i][j] → { rho, p, n } | null
  nodes: { type: Array, required: true },    // [{ key, label, color }]
  links: { type: Array, required: true }     // [{ node, target（labels 的 index）, r, p, n }]
})
const SANS = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const MONO = 'ui-monospace, Consolas, Menlo, monospace'
const C = computed(() => (props.labels.length > 15 ? 25 : 30))
const OX = 210, OY = 96
const n = computed(() => props.labels.length)
const W = computed(() => OX + n.value * C.value + 110)
const H = computed(() => OY + n.value * C.value + 96)
const svg = ref()
defineExpose({ svg })

const scale = (v) => {
  const a = Math.min(1, Math.abs(v) / 0.8)
  return v >= 0 ? `rgba(79, 70, 229, ${(0.06 + a * 0.84).toFixed(2)})` : `rgba(190, 18, 60, ${(0.06 + a * 0.74).toFixed(2)})`
}
const fill = (i, j) => (i === j ? '#e2e8f0' : props.corr[i]?.[j] ? scale(props.corr[i][j].rho) : '#f8fafc')
const stars = (p) => (p == null ? '' : p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : '')
const rTxt = (r) => r.toFixed(2).replace('0.', '.').replace('-.', '−.')
const fmtP = (p) => (p < 0.001 ? '< .001' : p.toFixed(3))
const tip = (i, j) => {
  if (i === j) return props.labels[i]
  const c = props.corr[i]?.[j]
  return c ? `${props.labels[i]} × ${props.labels[j]}：ρ = ${c.rho.toFixed(2)}，p = ${fmtP(c.p)}，n = ${c.n}` : `${props.labels[i]} × ${props.labels[j]}：資料不足`
}

const P_LEG = [{ label: '< .01', color: '#d97706' }, { label: '.01 – .05', color: '#059669' }, { label: '≥ .05', color: '#cbd5e1' }]
const R_LEG = [{ label: '< .2', width: 1 }, { label: '.2 – .4', width: 2.6 }, { label: '≥ .4', width: 4.4 }]
const pColor = (p) => (p < 0.01 ? P_LEG[0].color : p < 0.05 ? P_LEG[1].color : P_LEG[2].color)
const rWidth = (r) => (r >= 0.4 ? 4.4 : r >= 0.2 ? 2.6 : 1)

// 節點放在左下方的空白三角區，由上而下平均分布
const nodePos = computed(() => {
  const k = props.nodes.length
  const top = OY + n.value * C.value * 0.42, bottom = OY + n.value * C.value - 8
  return props.nodes.map((nd, i) => ({ ...nd, x: OX - 30, y: k === 1 ? (top + bottom) / 2 : top + ((bottom - top) * i) / (k - 1) }))
})
const drawn = computed(() => {
  const pos = Object.fromEntries(nodePos.value.map((p) => [p.key, p]))
  const out = props.links.filter((l) => l.r != null && pos[l.node]).map((l) => {
    const s = pos[l.node]
    const tx = OX + l.target * C.value, ty = OY + l.target * C.value + C.value / 2
    const c1x = s.x + (tx - s.x) * 0.45, c1y = s.y, c2x = tx - 24, c2y = ty
    const at = (t) => { const u = 1 - t; return [u ** 3 * s.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * tx, u ** 3 * s.y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * ty] }
    const sig = l.p < 0.05
    return {
      ...l, tx, ty, at, sig, lx: 0, ly: 0,
      d: `M ${s.x} ${s.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`,
      color: pColor(l.p), width: rWidth(l.r),
      tip: `${s.label} → ${props.labels[l.target]}：Mantel r = ${l.r.toFixed(3)}，p = ${fmtP(l.p)}，n = ${l.n}`
    }
  }).sort((a, b) => a.sig - b.sig || a.r - b.r)
  // r 值標籤：沿曲線試幾個位置，選第一個不和已放好的標籤重疊的（強的先放）
  const placed = []
  const hit = (x, y) => placed.some(([px, py]) => Math.abs(px - x) < 54 && Math.abs(py - y) < 15)
  for (const l of [...out].filter((x) => x.sig).sort((a, b) => b.r - a.r)) {
    let pos = null
    for (const t of [0.62, 0.5, 0.74, 0.4, 0.84, 0.3, 0.9, 0.22]) { const p = l.at(t); if (!hit(p[0], p[1])) { pos = p; break } }
    if (!pos) { const p = l.at(0.62); let y = p[1]; while (hit(p[0], y)) y += 15; pos = [p[0], y] }
    ;[l.lx, l.ly] = pos
    placed.push(pos)
  }
  return out
})
</script>
