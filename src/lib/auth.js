import { reactive } from 'vue'
import { supabase, isDemo } from './supabase'

const DEMO_KEY = 'lite-erp-demo-user'

export const auth = reactive({
  user: null,
  ready: false
})

/** 啟動時還原登入狀態 */
export async function initAuth() {
  if (isDemo) {
    try { auth.user = JSON.parse(localStorage.getItem(DEMO_KEY)) } catch { auth.user = null }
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
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(auth.user)) } catch { /* ignore */ }
    return
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message === 'Invalid login credentials' ? '帳號或密碼錯誤' : error.message)
  auth.user = data.user
}

export async function signOut() {
  if (isDemo) {
    try { localStorage.removeItem(DEMO_KEY) } catch { /* ignore */ }
  } else {
    await supabase.auth.signOut()
  }
  auth.user = null
}
