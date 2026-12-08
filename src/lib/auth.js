import { reactive } from 'vue'
import { supabase, isDemo } from './supabase'
import { authStorage } from './authStorage'

const DEMO_KEY = 'lite-erp-demo-user'

export const auth = reactive({
  user: null,
  ready: false
})

/** 啟動時還原登入狀態 */
export async function initAuth() {
  if (isDemo) {
    try { auth.user = JSON.parse(authStorage.getItem(DEMO_KEY)) } catch { auth.user = null }
  } else {
    const { data } = await supabase.auth.getSession()
    auth.user = data.session?.user ?? null
    supabase.auth.onAuthStateChange((_e, session) => { auth.user = session?.user ?? null })
  }
  auth.ready = true
}

export async function signIn(email, password) {
  if (isDemo) {
    auth.user = { email }
    authStorage.setItem(DEMO_KEY, JSON.stringify(auth.user))
    return
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message === 'Invalid login credentials' ? '帳號或密碼錯誤' : error.message)
  auth.user = data.user
}

/** 顯示名稱：有設定就顯示名稱，沒有就顯示信箱 */
export const displayName = (user) => user?.user_metadata?.display_name || user?.email || ''

/** 更改自己的顯示名稱（存在帳號資料裡，換電腦登入也一樣） */
export async function updateDisplayName(name) {
  const display_name = String(name || '').trim()
  if (isDemo) {
    auth.user = { ...auth.user, user_metadata: { ...(auth.user?.user_metadata || {}), display_name } }
    authStorage.setItem(DEMO_KEY, JSON.stringify(auth.user))
    return
  }
  const { data, error } = await supabase.auth.updateUser({ data: { display_name } })
  if (error) throw new Error(error.message)
  auth.user = data.user
}

export async function signOut() {
  if (isDemo) {
    authStorage.removeItem(DEMO_KEY)
  } else {
    await supabase.auth.signOut()
  }
  auth.user = null
}
