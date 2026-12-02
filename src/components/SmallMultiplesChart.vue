<template>
  <div ref="el" class="chart" :style="{ height: layout.height + 'px' }" role="img" :aria-label="title" />
</template>

<script setup>
import { useSmallMultiples, INK, headerTitle, panelTitles } from '@/composables/useSmallMultiples'

/**
 * 時間趨勢：每個指標一格折線圖，每格有自己的 Y 軸刻度，所有格子共用同一個時間範圍。
 * panels: [{ key, title, digits, series: [{ name, color, points: [{ t, mean, sd, n }] }] }]
 * legend: [{ name, color }]
 */
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  panels: { type: Array, required: true },
  legend: { type: Array, default: () => [] },
  unit: { type: String, default: 'month' }
})

const pad2 = (n) => String(n).padStart(2, '0')
function fmtTime(t) {
  const d = new Date(t)
  if (props.unit === 'month') return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}`
  if (props.unit === 'week') return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} 當週`
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`
}

function buildOption(L, panels) {
  // 所有格子共用的時間範圍（左右各留半個區間）
  const ts = panels.flatMap((p) => p.series.flatMap((s) => s.points.map((pt) => pt.t)))
  const span = { day: 864e5, week: 7 * 864e5, month: 30 * 864e5 }[props.unit]
  const xMin = ts.length ? Math.min(...ts) - span / 2 : undefined
  const xMax = ts.length ? Math.max(...ts) + span / 2 : undefined

  const titles = [headerTitle(props.title, props.subtitle)]
  const grids = []
  const xAxes = []
  const yAxes = []
  const series = []
  const graphics = []

  panels.forEach((p, i) => {
    const { x, y } = L.cell(i)
    const has = p.series.some((s) => s.points.length)
    titles.push(...panelTitles(x, y, L.cellW, p.title))
    grids.push({ left: x, top: y + 32, width: L.cellW, height: L.cellH - 58, containLabel: true })
    xAxes.push({
      type: 'time', gridIndex: i, min: xMin, max: xMax, show: has,
      axisLine: { lineStyle: { color: INK.axis } }, axisTick: { show: false }, splitLine: { show: false },
      axisLabel: { color: INK.muted, fontSize: 10, hideOverlap: true, formatter: props.unit === 'month' ? '{yy}/{MM}' : '{MM}/{dd}' }
    })
    yAxes.push({
      type: 'value', gridIndex: i, scale: true, show: has, splitNumber: 3,
      splitLine: { lineStyle: { color: INK.grid } }, axisLabel: { color: INK.muted, fontSize: 10 }
    })
    if (!has) {
      graphics.push({ type: 'text', left: x + L.cellW / 2 - 30, top: y + L.cellH / 2 - 10, style: { text: '沒有資料', fill: INK.muted, fontSize: 12 } })
    }
    for (const s of p.series) {
      series.push({
        name: s.name, type: 'line', xAxisIndex: i, yAxisIndex: i,
        symbol: 'circle', symbolSize: 6, showSymbol: true,
        lineStyle: { width: 2, color: s.color },
        itemStyle: { color: s.color, borderColor: '#fff', borderWidth: 1 },
        emphasis: { focus: 'series' },
        data: s.points.map((pt) => ({ value: [pt.t, pt.mean], point: pt, digits: p.digits, panel: p.title }))
      })
    }
  })

  return {
    animationDuration: 300,
    title: titles,
    legend: props.legend.length > 1
      ? { top: 46, left: 12, icon: 'roundRect', itemWidth: 14, itemHeight: 4, textStyle: { color: INK.secondary }, data: props.legend.map((l) => ({ name: l.name, itemStyle: { color: l.color } })) }
      : undefined,
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    graphic: graphics,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: INK.axis } },
      formatter: (items) => {
        if (!items.length) return ''
        const head = `<div style="margin-bottom:4px;font-weight:600">${items[0].data.panel}　${fmtTime(items[0].data.value[0])}</div>`
        return head + items.map((it) => {
          const p = it.data.point
          const f = (v) => (v == null ? '—' : Number(v).toFixed(it.data.digits))
          return `<div style="display:flex;align-items:center;gap:6px">${it.marker}<span>${it.seriesName}</span>
            <b style="margin-left:auto;padding-left:12px">${f(p.mean)}</b>
            <span style="color:${INK.muted}">± ${f(p.sd)}　n=${p.n}</span></div>`
        }).join('')
      }
    },
    series
  }
}

const { el, layout, exportPng } = useSmallMultiples(buildOption, () => [props.panels, props.legend, props.unit, props.title, props.subtitle], {
  panels: () => props.panels
})
defineExpose({ exportPng })
</script>

<style scoped>
.chart { width: 100%; }
</style>
