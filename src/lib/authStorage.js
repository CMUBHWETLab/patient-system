// 登入狀態要存在哪裡：
//   保持登入（預設）→ localStorage：關掉瀏覽器再打開仍是登入狀態
//   不保持登入       → sessionStorage：關掉瀏覽器就自動登出（公用電腦適用）
// 另外記住上次登入的電子郵件（只記 email，不記密碼）

const STAY_KEY = 'lite-erp-stay-signed-in'
const EMAIL_KEY = 'lite-erp-remember-email'

const safe = (fn, fallback = null) => {
  try {
    return fn()
  } catch {
    return fallback // 無痕模式或封鎖網站資料時，讀寫可能失敗
  }
}

export const staySignedIn = () => safe(() => localStorage.getItem(STAY_KEY) !== '0', true)
export const setStaySignedIn = (v) => safe(() => localStorage.setItem(STAY_KEY, v ? '1' : '0'))

export const rememberedEmail = () => safe(() => localStorage.getItem(EMAIL_KEY) || '', '')
export function setRememberedEmail(email) {
  safe(() => (email ? localStorage.setItem(EMAIL_KEY, email) : localStorage.removeItem(EMAIL_KEY)))
}

/** 給 Supabase 用的儲存位置：依「保持登入」決定存在 localStorage 或 sessionStorage */
export const authStorage = {
  getItem: (k) => safe(() => (staySignedIn() ? localStorage : sessionStorage).getItem(k)),
  setItem: (k, v) =>
    safe(() => {
      const keep = staySignedIn()
      ;(keep ? localStorage : sessionStorage).setItem(k, v)
      ;(keep ? sessionStorage : localStorage).removeItem(k) // 清掉另一邊的舊資料
    }),
  removeItem: (k) =>
    safe(() => {
      localStorage.removeItem(k)
      sessionStorage.removeItem(k)
    })
}
