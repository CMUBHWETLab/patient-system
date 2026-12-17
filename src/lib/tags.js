// 患者註記：跟著患者走，標記一次之後每次出現在名單上都會自動帶出
// 要新增或改名，改這裡就好（顏色 type：primary / success / info / warning / danger）
export const TAGS = [
  { label: '只拿藥', type: 'info' },
  { label: '要換錶', type: 'warning' },
  { label: '需問問卷', type: 'primary' },
  { label: '缺少CDR', type: 'danger' },
  { label: '有機會收納的個案(AD)', type: 'success' },
  { label: '有機會收納的個案(LLD)', type: 'success' },
  { label: '待邀請加入LLD', type: 'primary' },
  { label: '待邀請加入AD', type: 'primary' }
]

const ORDER = Object.fromEntries(TAGS.map((t, i) => [t.label, i]))
const TYPE = Object.fromEntries(TAGS.map((t) => [t.label, t.type]))

/** 依固定順序排列，並附上顏色 */
export function tagList(tags) {
  return [...(tags || [])]
    .sort((a, b) => (ORDER[a] ?? 99) - (ORDER[b] ?? 99))
    .map((label) => ({ label, type: TYPE[label] || 'info' }))
}

/** 勾選清單：目前的註記，再加上這筆資料上已不在清單裡的舊註記（例如改名前的「有機會收納的個案」），讓它可以被取消勾選 */
export function tagOptions(tags) {
  return [...TAGS.map((t) => t.label), ...(tags || []).filter((l) => !(l in ORDER))]
}
