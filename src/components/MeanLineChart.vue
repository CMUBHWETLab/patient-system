<template>
  <div ref="el" class="chart" :style="{ height: layout.height + 'px' }" role="img" :aria-label="title" />
</template>

<script setup>
import { useSmallMultiples, INK, headerTitle, panelTitles } from '@/composables/useSmallMultiples'

/**
 * 平均折線圖：橫軸為第 1 次、第 2 次量測，每組一條線，誤差線為 SE / SD / 95% CI。
 * 兩組的點左右錯開一點，誤差線才不會重疊。
 * panels: [{ key, title, digits, groups: [{ name, color, points: [{ x, mean, lo, hi, err, n }] }] }]
 */
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  panels: { type: Array, required: true },
  legend: { type: Array, default: () => [] },
  errLabel: { type: String, default: 'SE' }
})

const LABELS = ['第 1 次', '第 2 次', '第 3 次']
const DODGE = 0.06

function buildOption(L, panels) {
  const titles = [headerTitle(props.title, props.subtitle)]
  const grids = []
  const xAxes = []
  const yAxes = []
  const series = []
  const graphics = []
  const visits = Math.max(2, ...panels.flatMap((p) => p.groups.flatMap((g) => g.points.map((pt) => pt.x + 1))))

  panels.forEach((p, i) => {
    const { x, y } = L.cell(i)
    const groups = p.groups.filter((g) => g.points.length)
    const has = groups.length > 0
    titles.push(...panelTitles(x, y, L.cellW, p.title, p.note))
    grids.push({ left: x, top: y + 32, width: L.cellW, height: L.cellH - 58, containLabel: true })
    xAxes.push({
      type: 'value', gridIndex: i, min: -0.4, max: visits - 0.6, interval: 1, show: has,
      axisLine: { onZero: false, lineStyle: { color: INK.axis } }, axisTick: { show: false }, splitLine: { show: false },
      // 標籤固定在整數位置（否則刻度會從最小值 -0.4 起算）
      axisLabel: { color: INK.secondary, fontSize: 11, customValues: Array.from({ length: visits }, (_, k) => k), formatter: (v) => LABELS[v] ?? '' }
    })
    yAxes.push({
      type: 'value', gridIndex: i, scale: true, splitNumber: 3, show: has,
      axisLine: { show: false }, axisTick: { show: false },
      splitLine: { lineStyle: { color: INK.grid } }, axisLabel: { color: INK.muted, fontSize: 10 }
    })
    if (!has) {
      graphics.push({ type: 'text', left: x + L.cellW / 2 - 30, top: y + L.cellH / 2 - 10, style: { text: '沒有資料', fill: INK.muted, fontSize: 12 } })
      return
    }
    const G = p.groups.length
    p.groups.forEach((g, gi) => {
      if (!g.points.length) return
      const off = (gi - (G - 1) / 2) * DODGE
      series.push({
        name: g.name, type: 'line', xAxisIndex: i, yAxisIndex: i, z: 4,
        symbol: 'circle', symbolSize: 8,
        lineStyle: { width: 2, color: g.color },
        itemStyle: { color: g.color, borderColor: '#fff', borderWidth: 1 },
        data: g.points.map((pt) => ({ value: [pt.x + off, pt.mean], pt, digits: p.digits, panel: p.title })),
        tooltip: {
          formatter: (it) => {
            const { pt } = it.data
            const f = (v) => (v == null ? '—' : Number(v).toFixed(it.data.digits))
            return `<b>${it.data.panel}</b><br>${it.seriesName}　${LABELS[pt.x]}<br>平均 <b>${f(pt.mean)}</b>${pt.err != null ? `　± ${f(pt.err)}（${props.errLabel}）` : ''}<br>n = ${pt.n}`
          }
        }
      })
      // 誤差線（垂直線＋上下短橫線）
      series.push({
        name: g.name, type: 'custom', xAxisIndex: i, yAxisIndex: i, z: 3, silent: true,
        encode: { x: 0, y: [1, 2] },
        data: g.points.filter((pt) => pt.lo != null).map((pt) => [pt.x + off, pt.lo, pt.hi]),
        renderItem: (params, api) => {
          const a = api.coord([api.value(0), api.value(1)])
          const b = api.coord([api.value(0), api.value(2)])
          const w = 4
          const style = { stroke: g.color, lineWidth: 1.5 }
          return {
            type: 'group',
            children: [
              { type: 'line', shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, style },
              { type: 'line', shape: { x1: a[0] - w, y1: a[1], x2: a[0] + w, y2: a[1] }, style },
              { type: 'line', shape: { x1: b[0] - w, y1: b[1], x2: b[0] + w, y2: b[1] }, style }
            ]
          }
        }
      })
    })
  })

  return {
    animationDuration: 300,
    title: titles,
    legend: props.legend.length
      ? { top: 46, left: 12, icon: 'roundRect', itemWidth: 14, itemHeight: 4, textStyle: { color: INK.secondary }, selectedMode: false, data: props.legend.map((l) => ({ name: l.name, itemStyle: { color: l.color } })) }
      : undefined,
    tooltip: { trigger: 'item' },
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    graphic: graphics,
    series
  }
}

const { el, layout, exportPng } = useSmallMultiples(buildOption, () => [props.panels, props.legend, props.title, props.subtitle, props.errLabel], {
  panels: () => props.panels,
  cellH: 220
})
defineExpose({ exportPng })
</script>

<style scoped>
.chart { width: 100%; }
</style>
