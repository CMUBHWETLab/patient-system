// 批次加入報告連結：每行一個連結，依同一行裡的受試者編號（或含編號的檔名）對應到受試者
//
// 可以接受的寫法（欄位順序不拘，用 Tab、空白或逗號分隔都可以）：
//   LLD001  https://drive.google.com/file/d/xxx/view
//   LLD001_1.pdf	https://drive.google.com/file/d/xxx/view   ← 從 Google 試算表貼上（檔名＋連結）
//   https://drive.google.com/file/d/xxx/view LLD1                 ← 編號前面的 0 可省略

const URL_RE = /https?:\/\/[^\s"'<>，、]+/i
// 編號：MOHWB / LLD / AD ＋ 數字（可有 _ - 空白）＋ 可選一個英文字母；前後不能緊接英文字母
const CODE_RE = /(?<![A-Za-z])(MOHWB|LLD|AD)[\s_-]*0*(\d+)([A-Za-z]?)(?![A-Za-z])/i

/** 編號正規化：LLD001、lld 1、LLD-01 → LLD|1| */
export function codeKey(code) {
  const m = String(code || '').match(CODE_RE)
  return m ? `${m[1].toUpperCase()}|${Number(m[2])}|${m[3].toUpperCase()}` : ''
}

/** 只接受 http／https 網址，其他回傳空字串 */
export function safeUrl(v) {
  const t = String(v || '').trim()
  if (!t) return ''
  try {
    const u = new URL(t)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch {
    return ''
  }
}

/**
 * 解析貼上的文字。
 * 回傳 { items: [{ no, text, url, code, subject, status }], plan: Map(subject.id → { subject, add: [url] }) }
 * status：add（會新增）／dup（這位受試者已經有這個連結）／no-url／no-code／no-subject（名單裡沒有這個編號）
 */
export function parseReportLines(text, subjects) {
  const byKey = new Map()
  for (const s of subjects) {
    const k = codeKey(s.subject_code)
    if (k && !byKey.has(k)) byKey.set(k, s)
  }
  const plan = new Map()
  const items = []
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const rawUrl = line.match(URL_RE)?.[0] || ''
    const url = safeUrl(rawUrl)
    const rest = rawUrl ? line.replace(rawUrl, ' ') : line
    const m = rest.match(CODE_RE)
    const item = { no: i + 1, text: line.trim(), url, code: m ? m[0].replace(/[\s_-]+/g, '').toUpperCase() : '', subject: null, status: '' }
    if (!url) item.status = 'no-url'
    else if (!m) item.status = 'no-code'
    else {
      const s = byKey.get(codeKey(m[0]))
      if (!s) item.status = 'no-subject'
      else {
        item.subject = s
        const p = plan.get(s.id) || { subject: s, add: [] }
        if ((s.report_urls || []).includes(url) || p.add.includes(url)) item.status = 'dup'
        else {
          item.status = 'add'
          p.add.push(url)
          plan.set(s.id, p)
        }
      }
    }
    items.push(item)
  })
  return { items, plan }
}
