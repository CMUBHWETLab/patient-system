// 食藥署藥品外觀資料（public/drug-appearance.json）：下載一次、全系統共用；
// 以及「中文商品名 → 成分」查詢（例：迪心贊 → diltiazem）
import { buildIndex, parseMed } from './drugMatch.js'

let indexPromise
/** 外觀對照表只下載一次（約 500 KB），所有頁面共用 */
export function loadDrugIndex() {
  if (!indexPromise) {
    indexPromise = fetch(`${import.meta.env.BASE_URL}drug-appearance.json`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(buildIndex)
      .catch((e) => { indexPromise = null; throw e })
  }
  return indexPromise
}

export const hasCJK = (s) => /[㐀-鿿]/.test(String(s || ''))

// 鹽類、劑型等不代表成分的字
const NOISE = new Set(['hydrochloride', 'hcl', 'sodium', 'potassium', 'calcium', 'magnesium', 'maleate', 'besylate', 'besilate', 'mesylate', 'mesilate',
  'tartrate', 'succinate', 'fumarate', 'citrate', 'sulfate', 'sulphate', 'acetate', 'phosphate', 'bromide', 'hydrobromide', 'dihydrate', 'monohydrate',
  'trihydrate', 'hemihydrate', 'anhydrous', 'oxalate', 'medoxomil', 'equivalent', 'tablets', 'tablet', 'capsules', 'capsule', 'film', 'coated', 'film-coated',
  'f.c.', 'sustained', 'release', 'extended', 'prolonged', 'controlled', 'modified', 'oral', 'solution', 'injection', 'chewable', 'orally', 'disintegrating',
  'cream', 'ointment', 'patch', 'transdermal', 'spray', 'nasal', 'eye', 'drops', 'syrup', 'granules', 'powder', 'suspension', 'and', 'with', 'for'])
const words = (t) => String(t || '').toLowerCase().split(/[^a-z-]+/).map((w) => w.replace(/^-+|-+$/g, '')).filter((w) => w.length >= 4 && !NOISE.has(w))

/**
 * 中文商品名 → 成分字。
 * 優先用「商品名開頭符合」的品項（例如打「脈優」時用脈優錠，不用脂脈優、舒脈優）；沒有才用名稱中含有的品項。
 * 回傳 { names: 符合的中文品名, ingredients: 成分字（Set）, brands: 英文商品名第一個字（Set） }；查無回傳 null
 */
export function brandLookup(index, keyword) {
  const k = String(keyword || '').trim()
  if (!index || !hasCJK(k)) return null
  const hits = index.data.items.filter((it) => String(it.z || '').includes(k))
  if (!hits.length) return null
  const atStart = hits.filter((it) => { const z = String(it.z); const i = z.indexOf(k); return i === 0 || !/[㐀-鿿]/.test(z[i - 1]) })
  const use = atStart.length ? atStart : hits
  const ingredients = new Set(use.flatMap((it) => it.g.flatMap(words)))
  const brands = new Set(use.map((it) => words(it.e).find((w) => !ingredients.has(w))).filter(Boolean))
  return { names: [...new Set(use.map((it) => it.z))], ingredients, brands }
}

/** 用藥字串是否屬於這個商品名（成分相同，或寫的就是英文商品名） */
export function medMatchesBrand(med, hit) {
  if (!hit) return false
  const p = parseMed(med)
  return p.words.some((w) => hit.ingredients.has(w)) || hit.brands.has(p.word)
}
