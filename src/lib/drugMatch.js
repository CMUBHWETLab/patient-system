// 用藥字串 ↔ 食藥署藥品外觀資料比對（不依賴 Vue，瀏覽器與 Node 都能用）
//
// 例：「benzbromarone 100mg 0.5# qd」→ 成分 benzbromarone、劑量 100mg
//   1. 成分＋劑量都相同（exact）
//   2. 只有成分相同（ingredient）
//   3. 拼字相近（fuzzy），例如 rivastigime → rivastigmine
//   4. 查無（none）

const STOP = new Set(['hcl', 'f.c.', 'fc', 'pr', 'er', 'sr', 'xr', 'cr', 'od', 'hct', 'plus', 'duo', 'tab', 'tabs', 'cap', 'caps',
  'chewable', 'nasal', 'spray', 'eye', 'drop', 'drops', 'sc', 'oral', 'solution', 'syrup', 'film', 'coated', 'tablet', 'tablets', 'capsule', 'capsules'])
const FREQ = /\b(qd|bid|tid|qid|hs|qn|prn|qod|q12h|q8h|q6h|qw|bidhs|qdprn|ac|pc|stat)\b/gi

/** 解析用藥字串：{ raw, word（主要成分字）, words, strength（例如 100mg，沒有則空字串） } */
export function parseMed(s) {
  const raw = String(s || '').toLowerCase().replace(/（|\(/g, ' (').replace(/）|\)/g, ') ')
  const dose = raw.match(/(\d+(?:\.\d+)?)\s*(mcg|μg|mg|g|ml|iu|meq)\b/)
  const strength = dose ? `${Number(dose[1])}${dose[2] === 'μg' ? 'mcg' : dose[2]}` : ''
  const head = raw.split(/\d/)[0].replace(/\([^)]*\)/g, ' ').replace(FREQ, ' ')
  const words = head.split(/[^a-z-]+/).filter((w) => w.length >= 3 && !STOP.has(w))
  return { raw: String(s || ''), word: words[0] || '', words, strength }
}

/** 記住「本系統使用」用的鍵：成分＋劑量（不同頻次、顆數共用同一個選擇） */
export const medKey = (s) => {
  const p = parseMed(s)
  return p.word ? `${p.word}|${p.strength}` : String(s || '').trim().toLowerCase()
}

const tokens = (text) => String(text || '').toLowerCase().split(/[^a-z-]+/).filter((w) => w.length >= 3)

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** 建立索引：成分字 → 藥品清單（主成分或英文品名含這個字） */
export function buildIndex(data) {
  const byWord = new Map()
  const add = (w, it) => { if (!byWord.has(w)) byWord.set(w, new Set()); byWord.get(w).add(it) }
  for (const it of data.items) {
    for (const g of it.g) for (const w of tokens(g)) add(w, it)
    for (const w of tokens(it.e)) add(w, it)
  }
  return { data, byWord, vocab: [...byWord.keys()] }
}

/**
 * 找最接近的成分字（拼字錯誤容忍）。為避免對錯藥，規則保守：
 *   少於 6 個字母、或含連字號的字不做；9 個字母以下只允許差 1 個字母，更長才允許差 2 個
 *   （例：rivastigime → rivastigmine 可以；insulin → inolin 不行）
 */
function fuzzyWord(index, word) {
  if (word.length < 6 || word.includes('-')) return null
  const max = word.length >= 10 ? 2 : 1
  let best = null
  for (const v of index.vocab) {
    if (v[0] !== word[0]) continue // 第一個字母通常不會打錯，順便加速
    const d = editDistance(word, v, max)
    if (d <= max && (!best || d < best.d || (d === best.d && index.byWord.get(v).size > index.byWord.get(best.v).size))) best = { v, d }
  }
  return best?.v || null
}

/** 排序：許可證有效優先、劑量相符優先、品名 */
const rank = (strength) => (a, b) => (b.v - a.v) || ((b.s.includes(strength) ? 1 : 0) - (a.s.includes(strength) ? 1 : 0)) || a.z.localeCompare(b.z)

/**
 * 找候選藥品。
 * 回傳 { med, level: 'exact'|'ingredient'|'fuzzy'|'none', matchedWord, list }
 */
export function findCandidates(index, medString) {
  const med = parseMed(medString)
  if (!med.word) return { med, level: 'none', matchedWord: '', list: [] }
  let word = med.word
  let pool = index.byWord.get(word)
  let fuzzy = false
  if (!pool) {
    const near = fuzzyWord(index, word)
    if (near) { word = near; pool = index.byWord.get(near); fuzzy = true }
  }
  if (!pool) return { med, level: 'none', matchedWord: '', list: [] }
  const all = [...pool]
  const exact = med.strength ? all.filter((it) => it.s.includes(med.strength)) : []
  const list = (exact.length ? exact : all).sort(rank(med.strength))
  const level = fuzzy ? 'fuzzy' : exact.length ? 'exact' : 'ingredient'
  return { med, level, matchedWord: word, exactStrength: exact.length > 0, list }
}

export const imageUrl = (data, it, full = false) => `${data.imagePrefix}${it.i}${full ? '?c=o' : ''}`
