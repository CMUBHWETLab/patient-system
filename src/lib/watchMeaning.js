// 腕動儀指標的白話意義：用來把統計結果寫成「代表什麼」的句子（圖說）
// name：指標名稱（白話＋縮寫）；hi / lo：數值較高 / 較低時代表的意思

export const MEANING = {
  SPT: { name: '睡眠期長度（SPT）', hi: '睡眠期較長', lo: '睡眠期較短' },
  Sleep_in_SPT: { name: '實際睡眠時間（Sleep in SPT）', hi: '睡得較久', lo: '睡得較少' },
  SE: { name: '睡眠效率（SE）', hi: '睡眠效率較高、睡得較好', lo: '睡眠效率較低、睡得較差' },
  WASO: { name: '入睡後清醒時間（WASO）', hi: '夜間醒著的時間較長、睡得較不安穩', lo: '夜間較少醒來、睡得較安穩' },
  SRI: { name: '睡眠規律指數（SRI）', hi: '每天的睡眠作息較規律', lo: '每天的睡眠作息較不規律' },
  ENMO: { name: '平均活動量（ENMO）', hi: '整體活動量較多', lo: '整體活動量較少' },
  M5: { name: '最活躍 5 小時的活動量（M5）', hi: '白天活躍時段的活動量較大', lo: '白天活躍時段的活動量較小' },
  L5: { name: '最不活躍 5 小時的活動量（L5）', hi: '休息時段（多在夜間）身體動得較多、休息較不安穩', lo: '休息時段身體較靜止、休息較安穩' },
  IS: { name: '晝夜節律穩定度（IS）', hi: '每天的作息節律較一致', lo: '每天的作息節律較不一致' },
  IV: { name: '日內變異度（IV）', hi: '一天內活動與休息切換頻繁、作息較零碎', lo: '活動與休息時段較集中、作息較完整' },
  LUX_MEAN_1000: { name: '每日平均 >1000 lux 光照時間', hi: '每天接觸明亮光線（多為戶外光）的時間較長', lo: '每天接觸明亮光線的時間較短' },
  LUX_MEAN_2500: { name: '每日平均 >2500 lux 光照時間', hi: '每天接觸強光（多為戶外日光）的時間較長', lo: '每天接觸強光的時間較短' },
  LUX_MAX_1000: { name: '單日最長 >1000 lux 光照時間', hi: '明亮光線暴露最多的一天時間較長', lo: '明亮光線暴露最多的一天時間較短' },
  LUX_MAX_2500: { name: '單日最長 >2500 lux 光照時間', hi: '強光暴露最多的一天時間較長', lo: '強光暴露最多的一天時間較短' },
  MVPA_E1M: { name: '中高強度身體活動時間（MVPA_E1M）', hi: '中高強度的身體活動較多', lo: '中高強度的身體活動較少' },
  MVPA_E5M: { name: '持續性中高強度身體活動時間（MVPA_E5M）', hi: '較持續的中高強度活動較多', lo: '較持續的中高強度活動較少' },
  MVPA_E10M: { name: '長時間中高強度身體活動時間（MVPA_E10M）', hi: '長時間的中高強度活動較多', lo: '長時間的中高強度活動較少' }
}

export const meaningOf = (key) => MEANING[key] || { name: key, hi: `${key} 較高`, lo: `${key} 較低` }

/** p 值：APA 格式（p = .034、p < .001） */
export const pText = (p) => (p < 0.001 ? 'p < .001' : `p = ${p.toFixed(3).replace(/^0/, '')}`)

/** 相關係數、效果量：兩位小數；相關係數去掉前導 0（ρ = .35、ρ = −.42） */
export const rhoText = (v) => v.toFixed(2).replace(/^(-?)0\./, '$1.').replace('-', '−')
export const numText = (v) => v.toFixed(2).replace('-', '−')

/** 相關強度（|ρ|）：≥ .5 高度、≥ .3 中度、其餘低度 */
export const corrStrength = (rho) => (Math.abs(rho) >= 0.5 ? '高度' : Math.abs(rho) >= 0.3 ? '中度' : '低度')

/** 指標所屬面向：同面向的指標本來就高度相關（例如 ENMO 與 MVPA），解釋相關時優先挑不同面向 */
export const DOMAIN = {
  SPT: 'sleep', Sleep_in_SPT: 'sleep', SE: 'sleep', WASO: 'sleep', SRI: 'sleep',
  ENMO: 'activity', M5: 'activity', MVPA_E1M: 'activity', MVPA_E5M: 'activity', MVPA_E10M: 'activity',
  L5: 'rhythm', IS: 'rhythm', IV: 'rhythm',
  LUX_MEAN_1000: 'light', LUX_MEAN_2500: 'light', LUX_MAX_1000: 'light', LUX_MAX_2500: 'light'
}

/** 「名稱（縮寫，d = 0.62，p = .003）」：統計值放進名稱的括號 */
export function withStat(key, effLabel, eff, p) {
  const name = meaningOf(key).name
  const st = `${effLabel} = ${numText(eff)}，${pText(p)}`
  return name.endsWith('）') ? name.replace(/）$/, `，${st}）`) : `${name}（${st}）`
}

/**
 * 把多個顯著指標的意義合併成短句：活動量、光照同面向同方向只說一次；睡眠、節律各指標方向意義不同，逐一說明
 * items：[{ key, up }]，依效果大小排序
 */
export function meaningList(items) {
  const out = []
  const seen = new Set()
  for (const it of items) {
    const dom = DOMAIN[it.key]
    if (dom === 'activity' || dom === 'light') {
      const tag = dom + it.up
      if (seen.has(tag)) continue
      seen.add(tag)
      const more = it.up ? '較多' : '較少'
      if (dom === 'light') {
        out.push(`接觸明亮光線（多為戶外光）的時間${it.up ? '較長' : '較短'}`)
      } else {
        const same = items.filter((x) => x.up === it.up && DOMAIN[x.key] === 'activity')
        const mvpa = same.some((x) => x.key.startsWith('MVPA'))
        const general = same.some((x) => !x.key.startsWith('MVPA'))
        out.push(general && mvpa ? `身體活動量${more}，中高強度活動也${more}` : mvpa ? `中高強度身體活動${more}` : `身體活動量${more}`)
      }
    } else {
      const m = meaningOf(it.key)
      out.push(it.up ? m.hi : m.lo)
    }
  }
  return out
}
