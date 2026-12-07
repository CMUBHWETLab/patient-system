// 建立藥品外觀對照表：public/drug-appearance.json
//
// 資料來源（食藥署開放資料，每週更新）：
//   42 藥品外觀資料集：許可證字號、品名、形狀、顏色、刻痕、尺寸、標註、外觀圖檔連結
//   36 全部藥品許可證資料集：主成分、劑型、英文品名、註銷狀態
// 用法：npm run drug-index   （產生的檔案會跟著網站一起部署；照片不下載，顯示時直接連到食藥署）

import { writeFileSync, mkdirSync } from 'node:fs'
import JSZip from 'jszip'

const SOURCES = {
  appearance: 'https://data.fda.gov.tw/data/opendata/export/42/json',
  licenses: 'https://data.fda.gov.tw/data/opendata/export/36/json'
}
const IMAGE_PREFIX = 'https://mcp.fda.gov.tw/insert/shapeImg/'

async function download(name, url) {
  process.stdout.write(`下載 ${name} … `)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${name} 下載失敗：HTTP ${res.status}`)
  const zip = await JSZip.loadAsync(Buffer.from(await res.arrayBuffer()))
  const file = Object.values(zip.files).find((f) => f.name.endsWith('.json'))
  if (!file) throw new Error(`${name} 壓縮檔裡沒有 JSON`)
  const data = JSON.parse((await file.async('string')).replace(/^﻿/, ''))
  const rows = Array.isArray(data) ? data : Object.values(data).find(Array.isArray)
  console.log(`${rows.length} 筆`)
  return rows
}

/** 品名中的劑量，例如 "100MG"、"0.5 毫克" → ["100mg", "0.5mg"] */
function strengthsIn(text) {
  const t = String(text || '')
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)) // 全形數字
    .replace(/毫克|公絲/g, 'MG').replace(/微克|公忽/g, 'MCG').replace(/公克/g, 'G').replace(/毫升|公撮/g, 'ML')
    .toUpperCase()
  const out = new Set()
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(MCG|ΜG|MG|G|ML|IU|MEQ)\b/g)) out.add(`${Number(m[1])}${m[2].toLowerCase().replace('μg', 'mcg')}`)
  // 「100MG」之外的寫法：「1.25 MG」已涵蓋；「２公絲」轉換後也涵蓋
  return [...out]
}

const appearance = await download('藥品外觀資料集', SOURCES.appearance)
const licenses = await download('全部藥品許可證資料集', SOURCES.licenses)
const licByNo = new Map(licenses.map((l) => [l['許可證字號'], l]))

const items = []
for (const a of appearance) {
  const url = a['外觀圖檔連結'] || ''
  if (!url.startsWith(IMAGE_PREFIX)) continue
  const lic = licByNo.get(a['許可證字號']) || {}
  const nameEn = a['英文品名'] || lic['英文品名'] || ''
  items.push({
    l: a['許可證字號'],
    z: a['中文品名'] || lic['中文品名'] || '',
    e: nameEn,
    g: String(lic['主成分略述'] || '').toLowerCase().split(/;;|;/).map((x) => x.trim()).filter(Boolean),
    s: strengthsIn(`${nameEn} ${lic['英文品名'] || ''} ${a['中文品名'] || ''}`),
    f: lic['劑型'] || '',
    sh: [a['形狀'], a['特殊劑型']].filter(Boolean).join(' ').replace(/;;;/g, '／'),
    c: String(a['顏色'] || '').replace(/;;;/g, '／'),
    m: [a['標註一'], a['標註二']].filter(Boolean).join(' / '),
    sc: a['刻痕'] || '',
    sz: a['外觀尺寸'] || '',
    v: !lic['註銷狀態'] || lic['註銷狀態'] === '未註銷' ? 1 : 0, // 1 = 許可證有效
    i: url.slice(IMAGE_PREFIX.length).split('?')[0] // 照片 ID
  })
}

mkdirSync('public', { recursive: true })
const out = { source: '食藥署藥品外觀資料集（InfoId 42）、全部藥品許可證資料集（InfoId 36）', generatedAt: new Date().toISOString().slice(0, 10), imagePrefix: IMAGE_PREFIX, items }
writeFileSync('public/drug-appearance.json', JSON.stringify(out))
console.log(`完成：${items.length} 筆有照片的藥品 → public/drug-appearance.json`)
