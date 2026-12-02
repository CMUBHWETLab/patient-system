<template>
  <div ref="el" class="chart" :style="{ height: layout.height + 'px' }" role="img" :aria-label="title" />
</template>

<script setup>
import { useSmallMultiples, INK, headerTitle, panelTitles } from '@/composables/useSmallMultiples'

/**
 * 組間比較：每個指標一格，箱形圖（中位數、Q1–Q3、1.5×IQR 鬚線）＋每位受試者一個點＋平均（菱形）。
 * panels: [{ key, title, digits, note, groups: [{ name, color, points: [{ id, v }] }] }]
 */
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  panels: { type: Array, required: true },
  legend: { type: Array, default: () => [] }
})

function quantile(s, p) {
  const i = (s.length - 1) * p
  const lo = Math.floor(i)
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo)
}
/** [下鬚, Q1, 中位數, Q3, 上鬚]（Tukey：1.5×IQR 內最遠的資料點） */
function boxOf(values) {
  const s = [...values].sort((a, b) => a - b)
  const q1 = quantile(s, 0.25)
  const q3 = quantile(s, 0.75)
  const iqr = q3 - q1
  const lo = s.find((v) => v >= q1 - 1.5 * iqr)
  const hi = [...s].reverse().find((v) => v <= q3 + 1.5 * iqr)
  return [lo, q1, quantile(s, 0.5), q3, hi]
}
/** 固定的抖動（同一筆資料每次畫都在同一位置） */
function jitter(seed) {
  let h = 0
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) | 0
  return ((Math.abs(h) % 1000) / 1000 - 0.5) * 0.36
}

function buildOption(L, panels) {
  const titles = [headerTitle(props.title, props.subtitle)]
  const grids = []
  const xAxes = []
  const yAxes = []
  const series = []
  const graphics = []

  panels.forEach((p, i) => {
    const { x, y } = L.cell(i)
    const groups = p.groups.filter((g) => g.points.length)
    titles.push(...panelTitles(x, y, L.cellW, p.title, p.note))
    grids.push({ left: x, top: y + 32, width: L.cellW, height: L.cellH - 58, containLabel: true })
    const names = p.groups.map((g) => g.name)
    // 類別軸給箱形圖；隱藏的數值軸（-0.5 ~ n-0.5）給散點，位置與類別中心對齊
    xAxes.push({
      type: 'category', gridIndex: i, data: names, show: groups.length > 0,
      axisLine: { onZero: false, lineStyle: { color: INK.axis } }, axisTick: { show: false },
      axisLabel: { color: INK.secondary, fontSize: 11 }
    })
    xAxes.push({ type: 'value', gridIndex: i, min: -0.5, max: names.length - 0.5, show: false })
    yAxes.push({
      type: 'value', gridIndex: i, scale: true, splitNumber: 3, show: groups.length > 0,
      axisLine: { show: false }, axisTick: { show: false }, // 數值 X 軸含 0，軸線與刻度會被畫在第一組的中心
      splitLine: { lineStyle: { color: INK.grid } }, axisLabel: { color: INK.muted, fontSize: 10 }
    })
    if (!groups.length) {
      graphics.push({ type: 'text', left: x + L.cellW / 2 - 30, top: y + L.cellH / 2 - 10, style: { text: '沒有資料', fill: INK.muted, fontSize: 12 } })
      return
    }
    const box = 2 * i
    const val = 2 * i + 1
    series.push({
      name: '箱形圖', type: 'boxplot', xAxisIndex: box, yAxisIndex: i, boxWidth: ['28%', '42%'],
      data: p.groups.map((g) => (g.points.length
        ? {
            value: boxOf(g.points.map((pt) => pt.v)),
            itemStyle: { color: g.color + '22', borderColor: g.color, borderWidth: 1.5 },
            group: g.name, digits: p.digits, panel: p.title, n: g.points.length
          }
        : '-')),
      tooltip: {
        formatter: (it) => {
          const [lo, q1, md, q3, hi] = it.data.value.slice(-5)
          const f = (v) => Number(v).toFixed(it.data.digits)
          return `<b>${it.data.panel}　${it.data.group}</b>（n=${it.data.n}）<br>中位數 ${f(md)}<br>Q1–Q3 ${f(q1)}–${f(q3)}<br>鬚線 ${f(lo)}–${f(hi)}`
        }
      }
    })
    p.groups.forEach((g, gi) => {
      if (!g.points.length) return
      series.push({
        name: g.name, type: 'scatter', xAxisIndex: val, yAxisIndex: i, symbolSize: 6,
        itemStyle: { color: g.color, opacity: 0.7, borderColor: '#fff', borderWidth: 0.5 },
        data: g.points.map((pt) => ({ value: [gi + jitter(pt.id + p.key), pt.v], id: pt.id, digits: p.digits })),
        tooltip: { formatter: (it) => `${it.seriesName}　${it.data.id}<br><b>${Number(it.data.value[1]).toFixed(it.data.digits)}</b>` }
      })
      const m = g.points.reduce((s, pt) => s + pt.v, 0) / g.points.length
      series.push({
        name: '平均', type: 'scatter', xAxisIndex: val, yAxisIndex: i, symbol: 'diamond', symbolSize: 11, z: 5,
        itemStyle: { color: INK.primary, borderColor: '#fff', borderWidth: 1 },
        data: [{ value: [gi, m], digits: p.digits, group: g.name }],
        tooltip: { formatter: (it) => `${it.data.group} 平均<br><b>${Number(it.data.value[1]).toFixed(it.data.digits)}</b>` }
      })
    })
  })

  return {
    animationDuration: 300,
    title: titles,
    legend: {
      top: 46, left: 12, itemWidth: 12, itemHeight: 12, textStyle: { color: INK.secondary },
      data: [
        ...props.legend.map((l) => ({ name: l.name, icon: 'circle', itemStyle: { color: l.color } })),
        { name: '平均', icon: 'diamond', itemStyle: { color: INK.primary } }
      ],
      selectedMode: false
    },
    tooltip: { trigger: 'item' },
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    graphic: graphics,
    series
  }
}

const { el, layout, exportPng } = useSmallMultiples(buildOption, () => [props.panels, props.legend, props.title, props.subtitle], {
  panels: () => props.panels,
  cellH: 220
})
defineExpose({ exportPng })
</script>

<style scoped>
.chart { width: 100%; }
</style>
