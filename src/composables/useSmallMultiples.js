// 「很多小圖排成一張」的共用邏輯：依寬度決定欄數、建立 ECharts、匯出 500 dpi PNG
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BoxplotChart, CustomChart, LineChart, ScatterChart } from 'echarts/charts'
import { GraphicComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { pngWithDpi } from '@/lib/pngDpi'
import { saveBlob } from '@/lib/download'

echarts.use([LineChart, BoxplotChart, ScatterChart, CustomChart, GridComponent, LegendComponent, TitleComponent, TooltipComponent, GraphicComponent, CanvasRenderer])

/** 圖表配色（與 dataviz 規範一致） */
export const INK = { primary: '#0b0b0b', secondary: '#52514e', muted: '#898781', grid: '#e1e0d9', axis: '#c3c2b7' }

/** 匯出解析度與尺寸（CSS 像素；1 英吋 = 96 CSS 像素） */
export const EXPORT_DPI = 500 // 預設解析度（使用者可在畫面上自訂）
export const DPI_MIN = 72
export const DPI_MAX = 1200
const EXPORT_WIDTH_ALL = 1100 // 全部指標一張：約 11.5 英吋寬
const EXPORT_WIDTH_ONE = 600 // 單一指標：約 6.25 英吋寬（期刊單欄～雙欄）

const GAP_X = 28
const PAD_X = 12 // 左右留邊，最左欄的 Y 軸數字不會貼邊被切到

/** 依寬度與格數計算版面 */
export function makeLayout(width, n, { header = 78, cellH = 200 } = {}) {
  const cols = Math.max(1, Math.min(n, width >= 1100 ? 3 : width >= 640 ? 2 : 1))
  const rows = Math.ceil(n / cols)
  const cellW = (width - PAD_X * 2 - GAP_X * (cols - 1)) / cols
  return {
    cols, rows, cellW, cellH, header, gapX: GAP_X,
    height: header + rows * cellH,
    cell: (i) => ({ x: PAD_X + (i % cols) * (cellW + GAP_X), y: header + Math.floor(i / cols) * cellH })
  }
}

/**
 * @param buildOption (layout, panels) => ECharts option
 * @param deps 變動時要重畫的資料（getter）
 * @param opts { panels: () => 全部格子, cellH, header }
 */
export function useSmallMultiples(buildOption, deps, opts) {
  const el = ref()
  const width = ref(1000)
  let chart
  let ro

  const sizeOpts = { header: opts.header ?? 78, cellH: opts.cellH ?? 200 }
  const layout = computed(() => makeLayout(width.value, opts.panels().length, sizeOpts))
  const render = () => chart?.setOption(buildOption(layout.value, opts.panels()), true)

  /**
   * 匯出 500 dpi PNG（另外在畫面外畫一張，不影響畫面上的圖）。
   * keys：只匯出這些指標；不給 = 全部指標一張
   */
  function exportPng(filename, keys, dpi = EXPORT_DPI) {
    const panels = keys ? opts.panels().filter((p) => keys.includes(p.key)) : opts.panels()
    if (!panels.length) return
    const w = panels.length === 1 ? EXPORT_WIDTH_ONE : EXPORT_WIDTH_ALL
    const L = makeLayout(w, panels.length, { ...sizeOpts, cellH: panels.length === 1 ? Math.max(sizeOpts.cellH, 300) : sizeOpts.cellH })
    const div = document.createElement('div')
    div.style.cssText = `position:fixed;left:-100000px;top:0;width:${w}px;height:${L.height}px`
    document.body.appendChild(div)
    const c = echarts.init(div, null, { width: w, height: L.height })
    try {
      c.setOption({ ...buildOption(L, panels), animation: false })
      const url = c.getDataURL({ type: 'png', pixelRatio: dpi / 96, backgroundColor: '#ffffff' })
      saveBlob(pngWithDpi(url, dpi), filename)
    } finally {
      c.dispose()
      div.remove()
    }
  }

  onMounted(() => {
    width.value = el.value.clientWidth || 1000
    chart = echarts.init(el.value)
    render()
    ro = new ResizeObserver(() => {
      const w = el.value?.clientWidth
      if (w && Math.abs(w - width.value) > 1) width.value = w
      chart?.resize()
    })
    ro.observe(el.value)
  })
  // 寬度或格數改變會改變高度：等 DOM 更新後再重畫
  watch(() => [width.value, layout.value.height], () => requestAnimationFrame(() => { chart?.resize(); render() }))
  watch(deps, render, { deep: true })
  onBeforeUnmount(() => { ro?.disconnect(); chart?.dispose() })

  return { el, layout, exportPng }
}

/** 大標題 + 副標題（畫在圖裡，下載的 PNG 才看得到） */
export function headerTitle(text, subtext) {
  return { text, subtext, left: PAD_X, top: 0, textStyle: { color: INK.primary, fontSize: 16, fontWeight: 600 }, subtextStyle: { color: INK.muted, fontSize: 12 } }
}

/** 小圖標題（左）與右側附註（例如 p 值） */
export function panelTitles(x, y, cellW, text, note) {
  const out = [{ text, left: x, top: y, textStyle: { color: INK.primary, fontSize: 13, fontWeight: 600 } }]
  if (note) out.push({ text: note, left: x + cellW - 8, top: y + 1, textAlign: 'right', textStyle: { color: INK.secondary, fontSize: 12, fontWeight: 'normal' } })
  return out
}
