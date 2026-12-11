// 資料暫存區：允許的檔案類型、圖示分類、大小與時間格式（不依賴 Vue）

/** 單檔上限（Supabase 免費方案預設每個檔案最大 50 MB） */
export const MAX_SIZE = 50 * 1024 * 1024

/** 副檔名 → { kind, mime }。只接受這些類型（Storage 端也用同一份 MIME 清單擋） */
export const TYPES = {
  jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], png: ['image', 'image/png'], gif: ['image', 'image/gif'],
  bmp: ['image', 'image/bmp'], webp: ['image', 'image/webp'], heic: ['image', 'image/heic'], heif: ['image', 'image/heif'],
  tif: ['image', 'image/tiff'], tiff: ['image', 'image/tiff'],
  doc: ['word', 'application/msword'], docx: ['word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  odt: ['word', 'application/vnd.oasis.opendocument.text'], rtf: ['word', 'application/rtf'],
  xls: ['excel', 'application/vnd.ms-excel'], xlsx: ['excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  csv: ['excel', 'text/csv'], ods: ['excel', 'application/vnd.oasis.opendocument.spreadsheet'],
  ppt: ['ppt', 'application/vnd.ms-powerpoint'], pptx: ['ppt', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  odp: ['ppt', 'application/vnd.oasis.opendocument.presentation'],
  pdf: ['pdf', 'application/pdf'],
  txt: ['text', 'text/plain']
}
export const ACCEPT = Object.keys(TYPES).map((e) => '.' + e).join(',')

/** 圖示與篩選分類（顏色參考 Office 圖示） */
export const KINDS = {
  word: { label: 'Word', letter: 'W', color: '#185abd' },
  excel: { label: 'Excel', letter: 'X', color: '#107c41' },
  ppt: { label: 'PowerPoint', letter: 'P', color: '#c43e1c' },
  pdf: { label: 'PDF', letter: 'PDF', color: '#d13438' },
  image: { label: '圖片', letter: '', color: '#8764b8' },
  text: { label: '文字檔', letter: 'TXT', color: '#605e5c' }
}

export const extOf = (name) => (String(name).match(/\.([^.]+)$/)?.[1] || '').toLowerCase()
export const kindOf = (name) => TYPES[extOf(name)]?.[0] || 'text'
export const mimeOf = (name) => TYPES[extOf(name)]?.[1] || 'application/octet-stream'

/** 檢查檔案：回傳錯誤訊息，沒問題回傳空字串 */
export function checkFile(file) {
  if (!TYPES[extOf(file.name)]) return '不支援的檔案類型'
  if (file.size > MAX_SIZE) return `超過 ${fmtSize(MAX_SIZE)}`
  return ''
}

/** 同名檔案保留兩者：報告.docx → 報告 (1).docx */
export function uniqueName(name, taken) {
  if (!taken.has(name)) return name
  const ext = extOf(name)
  const base = ext ? name.slice(0, -(ext.length + 1)) : name
  for (let i = 1; ; i++) {
    const n = `${base} (${i})${ext ? '.' + ext : ''}`
    if (!taken.has(n)) return n
  }
}

export function fmtSize(b) {
  if (b == null) return '—'
  if (b < 1024) return `${b} 位元組`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(b < 10 * 1024 ** 2 ? 1 : 0)} MB`
  return `${(b / 1024 ** 3).toFixed(1)} GB`
}

const pad2 = (n) => String(n).padStart(2, '0')
export const fmtDateTime = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
/** 類似 OneDrive 的相對時間：幾秒鐘前、3 分鐘前、2 小時前，超過一天顯示日期 */
export function fromNow(iso, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (s < 60) return '幾秒鐘前'
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`
  return fmtDateTime(iso)
}
