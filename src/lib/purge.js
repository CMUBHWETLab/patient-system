// 每天 18:00 自動清除全部看診名單（含原始 PDF）與暫存放置區的檔案
//
// 規則：清除「最近一次 18:00 之前上傳」的名單。
//   - 早上 8 點上傳 → 當天 18:00 清除
//   - 晚上 7 點上傳（例如隔天的名單）→ 保留到隔天 18:00
// 網頁開著時每分鐘檢查一次；網頁關著的期間，下次有人打開時會補做。
import { ref } from 'vue'
import { api } from '@/api'

export const PURGE_HOUR = 18

/** 有名單被清除時 +1，畫面可以 watch 它來重新載入 */
export const purgeVersion = ref(0)

/** 下一次 18:00（今天還沒到就是今天，否則明天） */
export function nextCutoff(now = new Date()) {
  const c = lastCutoff(now)
  c.setDate(c.getDate() + 1)
  return c
}

/** 最近一次（已經過去的）18:00 */
export function lastCutoff(now = new Date()) {
  const c = new Date(now)
  c.setHours(PURGE_HOUR, 0, 0, 0)
  if (now < c) c.setDate(c.getDate() - 1)
  return c
}

let lastDone = 0
let running = false

export async function runPurge() {
  const cutoff = lastCutoff()
  if (running || lastDone === cutoff.getTime()) return
  running = true
  try {
    const iso = cutoff.toISOString()
    // 兩種資料分開清除：一邊失敗不影響另一邊，下次檢查會再試
    const [visits, temps] = await Promise.allSettled([api.purgeBefore(iso), api.purgeTempBefore(iso)])
    for (const r of [visits, temps]) if (r.status === 'rejected') console.warn('自動清除失敗：', r.reason)
    if (visits.status === 'fulfilled' && temps.status === 'fulfilled') lastDone = cutoff.getTime()
    if ((visits.value || 0) + (temps.value || 0)) purgeVersion.value++
  } finally {
    running = false
  }
}
