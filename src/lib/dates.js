// 日期、時段工具（一律用本地時區）

export const SESSIONS = ['上午', '下午', '晚上']

/** 時段分界（24 小時制）：12:00 前算上午、18:00 前算下午，之後算晚上 */
export const SESSION_START = { 下午: 12, 晚上: 18 }

export const pad2 = (n) => String(n).padStart(2, '0')

/** Date → 'YYYY-MM-DD' */
export const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

export const todayStr = () => fmtDate(new Date())

/** 'YYYY-MM-DD' 往前／往後 n 天 */
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  return fmtDate(new Date(y, m - 1, d + n))
}

/** 依目前時間判斷時段 */
export function sessionOf(date = new Date()) {
  const h = date.getHours()
  if (h >= SESSION_START.晚上) return '晚上'
  if (h >= SESSION_START.下午) return '下午'
  return '上午'
}

/** 'YYYY-MM-DD' → '115/11/19' */
export function isoToRoc(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return `${y - 1911}/${pad2(m)}/${pad2(d)}`
}

/** '115/11/19' 或 '2026/11/19' → '2026-11-19'；無法辨識回傳 '' */
export function parseAnyDate(text) {
  const m = String(text || '').match(/(\d{2,4})\s*[/.\-年]\s*(\d{1,2})\s*[/.\-月]\s*(\d{1,2})/)
  if (!m) return ''
  let y = Number(m[1])
  if (y < 1000) y += 1911
  return `${y}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`
}

/** PDF 上的時段文字 → 上午／下午／晚上 */
export function normalizeSession(text) {
  const t = String(text || '')
  if (/晚|夜/.test(t)) return '晚上'
  if (/下午|午診|中午/.test(t)) return '下午'
  if (/早|上午/.test(t)) return '上午'
  return ''
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
export const weekdayOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return '星期' + WEEK[new Date(y, m - 1, d).getDay()]
}
