// 網站版本檢查：重新部署後，還開著的舊分頁要能發現自己是舊版
// 做法：重新下載 index.html，比對裡面主程式的檔名（每次建置都會換 hash，例如 /assets/index-K42tRhlG.js）

const ENTRY = /\/assets\/index-[\w-]+\.js/

/** 這個分頁正在跑的主程式；開發模式（npm run dev）沒有，回傳 null */
function currentEntry() {
  const s = document.querySelector('script[type="module"][src*="/assets/index-"]')
  return s ? (s.getAttribute('src').match(ENTRY) || [null])[0] : null
}

/** 網站已經部署了新版本（這個分頁是舊版）→ true；無法判斷（離線、開發模式）→ false */
export async function isOutdated() {
  const mine = currentEntry()
  if (!mine) return false
  try {
    const res = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return false
    const latest = (await res.text()).match(ENTRY)?.[0]
    return !!latest && latest !== mine
  } catch {
    return false
  }
}
