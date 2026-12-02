<template>
  <div ref="el" class="chart" :style="{ height: layout.height + 'px' }" role="img" :aria-label="title" />
</template>

<script setup>
import { useSmallMultiples, INK, headerTitle, panelTitles } from '@/composables/useSmallMultiples'

/**
 * 前後測配對圖（兩個時間點的 Spaghetti Plot）：每位受試者一條細線連接第 1 次與第 2 次，
 * 粗線為組平均。每個指標一格。
 * panels: [{ key, title, digits, note, pairs: [{ id, first, second }] }]
 */
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  panels: { type: Array, required: true },
  color: { type: String, default: '#2a78d6' },
  groupName: { type: String, default: '' }
})

const LABELS = ['第 1 次', '第 2 次']

function buildOption(L, panels) {
  const titles = [headerTitle(props.title, props.subtitle)]
  const grids = []
  const xAxes = []
  const yAxes = []
  const series = []
  const graphics = []

  panels.forEach((p, i) => {
    const { x, y } = L.cell(i)
    const ok = p.pairs.length >= 2
    titles.push(...panelTitles(x, y, L.cellW, p.title, p.note))
    grids.push({ left: x, top: y + 32, width: L.cellW, height: L.cellH - 58, containLabel: true })
    xAxes.push({
      type: 'value', gridIndex: i, min: -0.25, max: 1.25, interval: 1, show: ok,
      axisLine: { onZero: false, lineStyle: { color: INK.axis } }, axisTick: { show: false }, splitLine: { show: false },
      // 標籤固定在 0、1（否則刻度會從最小值 -0.25 起算，對不到整數）
      axisLabel: { color: INK.secondary, fontSize: 11, customValues: [0, 1], formatter: (v) => LABELS[v] ?? '' }
    })
    yAxes.push({
      type: 'value', gridIndex: i, scale: true, splitNumber: 3, show: ok,
      axisLine: { show: false }, axisTick: { show: false }, // 數值 X 軸含 0，軸線與刻度會被畫在第一組的中心
      splitLine: { lineStyle: { color: INK.grid } }, axisLabel: { color: INK.muted, fontSize: 10 }
    })
    if (!ok) {
      graphics.push({ type: 'text', left: x + L.cellW / 2 - 50, top: y + L.cellH / 2 - 10, style: { text: '配對人數不足', fill: INK.muted, fontSize: 12 } })
      return
    }
    for (const pr of p.pairs) {
      series.push({
        name: '個人', type: 'line', xAxisIndex: i, yAxisIndex: i, symbol: 'circle', symbolSize: 5,
        lineStyle: { width: 1.2, color: props.color, opacity: 0.35 },
        itemStyle: { color: props.color, opacity: 0.5 },
        emphasis: { focus: 'series', lineStyle: { width: 2.5, opacity: 1 } },
        data: [[0, pr.first], [1, pr.second]],
        tooltip: {
          formatter: () => `${pr.id}<br>第 1 次 <b>${pr.first.toFixed(p.digits)}</b> → 第 2 次 <b>${pr.second.toFixed(p.digits)}</b>`
        }
      })
    }
    const m1 = p.pairs.reduce((s, pr) => s + pr.first, 0) / p.pairs.length
    const m2 = p.pairs.reduce((s, pr) => s + pr.second, 0) / p.pairs.length
    series.push({
      name: '平均', type: 'line', xAxisIndex: i, yAxisIndex: i, z: 5, symbol: 'diamond', symbolSize: 11,
      lineStyle: { width: 3.5, color: INK.primary },
      itemStyle: { color: INK.primary, borderColor: '#fff', borderWidth: 1 },
      data: [[0, m1], [1, m2]],
      tooltip: { formatter: () => `平均（n=${p.pairs.length}）<br>第 1 次 <b>${m1.toFixed(p.digits)}</b> → 第 2 次 <b>${m2.toFixed(p.digits)}</b>` }
    })
  })

  return {
    animationDuration: 300,
    title: titles,
    legend: {
      top: 46, left: 12, itemWidth: 16, itemHeight: 4, textStyle: { color: INK.secondary }, selectedMode: false,
      data: [
        { name: '個人', icon: 'roundRect', itemStyle: { color: props.color, opacity: 0.5 } },
        { name: '平均', icon: 'roundRect', itemStyle: { color: INK.primary } }
      ],
      formatter: (n) => (n === '個人' ? `${props.groupName} 個人（每人一條線）` : '平均')
    },
    tooltip: { trigger: 'item' },
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    graphic: graphics,
    series
  }
}

const { el, layout, exportPng } = useSmallMultiples(buildOption, () => [props.panels, props.color, props.title, props.subtitle], {
  panels: () => props.panels,
  cellH: 220
})
defineExpose({ exportPng })
</script>

<style scoped>
.chart { width: 100%; }
</style>
