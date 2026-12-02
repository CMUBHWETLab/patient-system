// 預約掛號名單 PDF 解析（不依賴 Vue / Vite，瀏覽器與 Node 都能用）
import { normalizeSession, parseAnyDate } from './dates.js'

/**
 * 用 pdf.js 把 PDF 讀成 [{ items: [{str,x,y}], rects: [{minX,minY,maxX,maxY}] }]
 * rects 是灰底（原 PDF 用來標示特定病人的底色）
 */
export async function extractPages(pdfjs, data) {
  const doc = await pdfjs.getDocument({ data }).promise
  const OPS = pdfjs.OPS
  const pages = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const tc = await page.getTextContent()
    const items = tc.items
      .filter((i) => i.str && i.str.trim())
      .map((i) => ({ str: i.str.trim(), x: i.transform[4], y: i.transform[5] }))

    const rects = []
    try {
      const ops = await page.getOperatorList()
      let fill = null
      let path = null
      for (let i = 0; i < ops.fnArray.length; i++) {
        const fn = ops.fnArray[i]
        const args = ops.argsArray[i]
        if (fn === OPS.setFillRGBColor) fill = toRgb(args)
        else if (fn === OPS.setFillGray) fill = [args[0] * 255, args[0] * 255, args[0] * 255]
        else if (fn === OPS.constructPath) path = args[2]
        else if ((fn === OPS.fill || fn === OPS.eoFill) && path && isGray(fill)) {
          rects.push({ minX: path[0], minY: path[1], maxX: path[2], maxY: path[3] })
        }
      }
    } catch {
      /* 讀不到繪圖指令就略過灰底偵測 */
    }
    pages.push({ items, rects })
  }
  return pages
}

function toRgb(args) {
  if (typeof args[0] === 'string') {
    const h = args[0].replace('#', '')
    return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))
  }
  return [args[0], args[1], args[2]]
}

function isGray(c) {
  return c && Math.abs(c[0] - c[1]) < 8 && Math.abs(c[1] - c[2]) < 8 && c[0] >= 100 && c[0] <= 235
}

const LABELS = ['診間', '醫師', '看診日期', '列印日期', '時段', '科別']

/** 把同一水平線上的文字合成一行 */
function groupLines(items, tol) {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const lines = []
  for (const it of sorted) {
    const line = lines[lines.length - 1]
    if (line && line.top - it.y <= tol) line.items.push(it)
    else lines.push({ top: it.y, items: [it] })
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x)
  return lines
}

function readMeta(items) {
  const meta = {}
  const labelRe = LABELS.join('|')
  for (const line of groupLines(items, 2.5)) {
    const text = line.items.map((i) => i.str).join(' ')
    for (const name of LABELS) {
      if (meta[name]) continue
      const m = text.match(new RegExp(`${name}\\s*[:：]\\s*(.*?)\\s*(?=(?:${labelRe})\\s*[:：]|$)`))
      if (m && m[1]) meta[name] = m[1].trim()
    }
  }
  return meta
}

/**
 * 解析 extractPages 的結果。
 * 回傳 { date, session, room, doctor, department, printedAt, rows: [...] }
 * row: { clinic_no, name, gender, age, chart_no, flags, highlight, status }
 */
export function parseSchedule(pages) {
  const meta = {}
  const rows = []

  for (const { items, rects } of pages) {
    Object.entries(readMeta(items)).forEach(([k, v]) => { if (!meta[k]) meta[k] = v })

    // 欄位起點：表頭每個「診號」的 x 位置（名單是多欄並排）
    const heads = items.filter((i) => i.str.startsWith('診號')).sort((a, b) => a.x - b.x)
    const headY = heads.length ? Math.max(...heads.map((h) => h.y)) : Infinity
    const cols = heads.length ? heads.map((h) => h.x) : [0]
    const footer = items.filter((i) => /^\d\)\s*病歷號/.test(i.str))
    const footY = footer.length ? Math.max(...footer.map((f) => f.y)) : -Infinity

    const body = items.filter((i) => i.y < headY - 3 && i.y > footY + 3)
    const colOf = (x) => {
      let c = 0
      cols.forEach((cx, k) => { if (x >= cx - 8) c = k })
      return c
    }

    cols.forEach((colX, c) => {
      const colEnd = cols[c + 1] ?? Infinity
      const inCol = body.filter((i) => colOf(i.x) === c)
      // 性別符號比同列文字低約 3pt，容許 5pt 誤差
      for (const line of groupLines(inCol, 5)) {
        const gender = line.items.find((i) => /^[♀♂]$/.test(i.str))?.str
        const text = line.items.filter((i) => !/^[♀♂]$/.test(i.str)).map((i) => i.str).join(' ')
        const y = Math.max(...line.items.map((i) => i.y))

        const absent = text.match(/^(\d+)\s*未報到/)
        if (absent) {
          rows.push({ clinic_no: Number(absent[1]), name: '', gender: '', age: null, chart_no: '', flags: '', highlight: false, status: '未報到' })
          continue
        }
        const m = text.match(/^(\d+)\s+(.+?)\s*(\d{1,3})\s*[Y歲]\s+(\d+)\s*(.*)$/)
        if (!m) continue
        const highlight = rects.some(
          (r) => r.minY - 1 <= y + 3 && y + 3 <= r.maxY + 1 && r.minX < colEnd && r.maxX > colX
        )
        rows.push({
          clinic_no: Number(m[1]),
          name: m[2].replace(/\s+/g, ''),
          gender: gender === '♂' ? '男' : gender === '♀' ? '女' : '',
          age: Number(m[3]),
          chart_no: m[4],
          flags: (m[5] || '').replace(/\s+/g, ''),
          highlight,
          status: '預約'
        })
      }
    })
  }

  rows.sort((a, b) => a.clinic_no - b.clinic_no)
  return {
    date: parseAnyDate(meta['看診日期']),
    session: normalizeSession(meta['時段']),
    room: meta['診間'] || '',
    doctor: (meta['醫師'] || '').replace(/\s+/g, ''),
    department: meta['科別'] || '',
    printedAt: meta['列印日期'] || '',
    rows
  }
}
