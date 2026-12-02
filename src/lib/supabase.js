import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** 沒填 Supabase 設定時進入示範模式，資料存在瀏覽器 localStorage */
export const isDemo = !url || !key

export const supabase = isDemo ? null : createClient(url, key)
