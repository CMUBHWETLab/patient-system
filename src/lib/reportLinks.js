// 批次加入報告連結：每行一個連結，依同一行裡的受試者編號（或含編號的檔名）對應到受試者
//
// 可以接受的寫法（欄位順序不拘，用 Tab、空白或逗號分隔都可以）：
//   LLD001  https://drive.google.com/file/d/xxx/view
//   LLD001_1.pdf	https://drive.google.com/file/d/xxx/view   ← 從 Google 試算表貼上（檔名＋連結）
//   https://drive.google.com/file/d/xxx/view LLD1                 ← 編號前面的 0 可省略
//   活動與睡眠健康報告_PBMLLD001.pdf / …_PBMLLD001A.pdf          ← 前面可有 PBM 等字；結尾 A、B… = 第 2、3 次報告
//
// 同一位受試者的新連結依「結尾字母」排序：沒有字母 = 第 1 次、A = 第 2 次、B = 第 3 次…
// （如果名單裡真的有帶字母的編號，例如 MOHWB08A，會優先對應到那一位）

const URL_RE = /https?:\/\/[^\s"'<>，、]+/i
// 編號：MOHWB / LLD / AD ＋ 數字（可有 _ - 空白）＋ 可選一個英文字母；前面可以有 PBM 之類的字，後面不能緊接英文字母
const CODE_RE = /(MOHWB|LLD|AD)[\s_-]*0*(\d+)([A-Za-z]?)(?![A-Za-z])/i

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
  // 結尾字母 → 第幾次（'' → 0、A → 1、B → 2…）
  const visitOf = (suffix) => (suffix ? suffix.toUpperCase().charCodeAt(0) - 64 : 0)
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const rawUrl = line.match(URL_RE)?.[0] || ''
    const url = safeUrl(rawUrl)
    const rest = rawUrl ? line.replace(rawUrl, ' ') : line
    const m = rest.match(CODE_RE)
    const item = { no: i + 1, text: line.trim(), url, code: m ? m[0].replace(/[\s_-]+/g, '').toUpperCase() : '', subject: null, status: '', visit: 0 }
    if (!url) item.status = 'no-url'
    else if (!m) item.status = 'no-code'
    else {
      // 先找完全相同的編號（含結尾字母）；找不到再去掉結尾字母，把字母當成第幾次報告
      const exact = m[3] ? byKey.get(codeKey(m[0])) : null
      const s = exact || byKey.get(`${m[1].toUpperCase()}|${Number(m[2])}|`)
      item.visit = exact ? 0 : visitOf(m[3])
      if (!s) item.status = 'no-subject'
      else {
        item.subject = s
        const p = plan.get(s.id) || { subject: s, add: [], adds: [] }
        if ((s.report_urls || []).includes(url) || p.add.includes(url)) item.status = 'dup'
        else {
          item.status = 'add'
          p.adds.push({ url, visit: item.visit, no: item.no })
          // 依第幾次排序（同一次依貼上順序）
          p.add = [...p.adds].sort((a, b) => a.visit - b.visit || a.no - b.no).map((x) => x.url)
          plan.set(s.id, p)
        }
      }
    }
    items.push(item)
  })
  // 標上這個連結會變成「報告幾」
  for (const it of items) {
    if (it.status !== 'add') continue
    const p = plan.get(it.subject.id)
    it.reportNo = (it.subject.report_urls || []).length + p.add.indexOf(it.url) + 1
  }
  return { items, plan }
}
