import { createClient } from '@supabase/supabase-js'
import { authStorage } from './authStorage'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** 沒填 Supabase 設定時進入示範模式，資料存在瀏覽器 localStorage */
export const isDemo = !url || !key
export const SUPABASE_URL = url
export const SUPABASE_KEY = key

// 登入狀態依「保持登入」選項存在 localStorage 或 sessionStorage（見 authStorage.js）
export const supabase = isDemo ? null : createClient(url, key, { auth: { storage: authStorage, persistSession: true } })
