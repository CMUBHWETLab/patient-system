// 自動清除
//
// 門診患者管理（看診名單＋原始掛號名單）：每週一、週四 18:00 清除
//   規則：清除「看診日期 ≤ 清除當天」的名單，所以提前上傳的名單會保留到它的看診日之後。
//   - 週一 18:00：清除週一（含）以前的名單；週四的名單即使週一就上傳也會保留
//   - 週四 18:00：清除週二～週四（含以前）的名單
// 資料暫存區：每天 18:00 清除 18:00 之前上傳的檔案
//
// 網頁開著時每分鐘檢查一次；網頁關著的期間，下次有人打開時會補做。
import { ref } from 'vue'
import { api } from '@/api'
import { fmtDate } from '@/lib/dates'

export const PURGE_HOUR = 18
/** 門診名單的清除日（0 = 週日、1 = 週一 … 4 = 週四） */
export const VISIT_PURGE_DAYS = [1, 4]

/** 有資料被清除時 +1，畫面可以 watch 它來重新載入 */
export const purgeVersion = ref(0)

/** 最近一次（已經過去的）18:00：資料暫存區用 */
export function lastCutoff(now = new Date()) {
  const c = new Date(now)
  c.setHours(PURGE_HOUR, 0, 0, 0)
  if (now < c) c.setDate(c.getDate() - 1)
  return c
}

/** 下一次 18:00（今天還沒到就是今天，否則明天） */
export function nextCutoff(now = new Date()) {
  const c = lastCutoff(now)
  c.setDate(c.getDate() + 1)
  return c
}

/** 最近一次（已經過去的）門診名單清除時間：週一或週四 18:00 */
export function lastVisitCutoff(now = new Date()) {
  const c = lastCutoff(now)
  while (!VISIT_PURGE_DAYS.includes(c.getDay())) c.setDate(c.getDate() - 1)
  return c
}

let lastVisitDone = 0
let lastTempDone = 0
let running = false

export async function runPurge() {
  const visitCut = lastVisitCutoff()
  const tempCut = lastCutoff()
  const doVisits = lastVisitDone !== visitCut.getTime()
  const doTemps = lastTempDone !== tempCut.getTime()
  if (running || (!doVisits && !doTemps)) return
  running = true
  try {
    // 兩種資料分開清除：一邊失敗不影響另一邊，下次檢查會再試
    const [visits, temps] = await Promise.allSettled([
      doVisits ? api.purgeVisitsThrough(fmtDate(visitCut)) : 0,
      doTemps ? api.purgeTempBefore(tempCut.toISOString()) : 0
    ])
    for (const r of [visits, temps]) if (r.status === 'rejected') console.warn('自動清除失敗：', r.reason)
    if (visits.status === 'fulfilled') lastVisitDone = visitCut.getTime()
    if (temps.status === 'fulfilled') lastTempDone = tempCut.getTime()
    if ((visits.value || 0) + (temps.value || 0)) purgeVersion.value++
  } finally {
    running = false
  }
}
