// Spaghetti plot 的共用計算：中位數、變化方向統計、圖說

const median = (a) => { const v = [...a].sort((x, y) => x - y); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null }
const pct = (a, b) => (b ? (100 * a) / b : 0)

/**
 * subjects：[{ id, group?, pts: [{ day, v, time }] }]；refs：[{ label, day }]
 * 回傳每組（或全部）的 { name, n, multi, up, down, same, dMed, meds: [{ label, day, v }], changes: [{ id, d }] }
 */
export function spaghettiStats(subjects, refs, groups = []) {
  const sets = groups.length ? groups.map((g) => ({ name: g.name, subs: subjects.filter((s) => s.group === g.name) })) : [{ name: '', subs: subjects }]
  return sets.map(({ name, subs }) => {
    const multi = subs.filter((s) => s.pts.length > 1)
    const changes = multi.map((s) => ({ id: s.id, d: s.pts[s.pts.length - 1].v - s.pts[0].v }))
    return {
      name, n: subs.length, multi: multi.length,
      up: changes.filter((c) => c.d > 1e-9).length, down: changes.filter((c) => c.d < -1e-9).length, same: changes.filter((c) => Math.abs(c.d) <= 1e-9).length,
      dMed: changes.length ? median(changes.map((c) => c.d)) : null,
      meds: refs.map((r) => ({ label: r.label, day: r.day, v: median(subs.flatMap((s) => s.pts.filter((p) => p.time === r.label).map((p) => p.v))) })).filter((m) => m.v != null),
      changes
    }
  }).filter((g) => g.n)
}

/**
 * 圖說。opts：{ who（例如「LLD」）, label, unit, digits, better（'down'|'up'|''）, groups, groupWord（例如「多重用藥分級」）, refs, subjects, tail（附加說明） }
 */
export function spaghettiCaption(opts) {
  const { who = '', label, unit = '', digits = 1, better = 'down', groups = [], groupWord = '分組', refs, subjects, tail = '', ordinal = false } = opts
  const f = (v) => (v == null ? '—' : Number(v.toFixed(digits)).toString())
  const u = unit ? ` ${unit}` : ''
  const sg = (v) => (v > 0 ? '+' : '') + f(v)
  const st = spaghettiStats(subjects, refs, groups)
  if (!st.length) return ''
  const N = st.reduce((s, g) => s + g.n, 0), M = st.reduce((s, g) => s + g.multi, 0)
  const upW = better === 'down' ? '惡化（上升）' : better === 'up' ? '改善（上升）' : '上升'
  const downW = better === 'down' ? '改善（下降）' : better === 'up' ? '惡化（下降）' : '下降'
  let t = `${who ? `${who} ` : ''}共 ${N} 位受試者的${label}個別軌跡，其中 ${M} 位有兩次以上資料。`
  if (!groups.length) {
    const g = st[0]
    if (g.meds.length) t += `中位數依序為 ${g.meds.map((m) => `${m.label} ${f(m.v)}${u}`).join(' → ')}。`
    if (g.multi) t += `第一次與最後一次相比：${downW} ${g.down} 位（${pct(g.down, g.multi).toFixed(1)}%）、不變 ${g.same} 位、${upW} ${g.up} 位（${pct(g.up, g.multi).toFixed(1)}%），變化量中位數 ${sg(g.dMed)}${u}。`
    const bad = better === 'down' ? [...g.changes].filter((c) => c.d > 0).sort((a, b) => b.d - a.d) : better === 'up' ? [...g.changes].filter((c) => c.d < 0).sort((a, b) => a.d - b.d) : [...g.changes].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    if (bad.length) t += `${better ? '變差' : '變化'}最多的是 ${bad.slice(0, 3).map((c) => `${c.id}（${sg(c.d)}）`).join('、')}${better ? '，建議個別追蹤' : ''}。`
  } else {
    t += `依${groupWord}：` + st.map((g) => {
      const meds = g.meds.length ? `中位數 ${g.meds.map((m) => f(m.v)).join(' → ')}${u}` : ''
      const ch = g.multi ? `${g.multi} 位有前後資料，${downW} ${g.down} 位、${upW} ${g.up} 位，變化量中位數 ${sg(g.dMed)}${u}` : '沒有前後資料'
      return `${g.name}（n = ${g.n}）${meds ? `${meds}；` : ''}${ch}`
    }).join('；') + '。'
  }
  const days = refs.filter((r) => r.day > 0).map((r) => {
    const ds = subjects.flatMap((s) => s.pts.filter((p) => p.time === r.label).map((p) => p.day)).filter((d) => d != null)
    return ds.length ? `${r.label} 為第 ${Math.min(...ds)}–${Math.max(...ds)} 天` : null
  }).filter(Boolean)
  if (days.length && !ordinal) t += `實際時間：${days.join('、')}。`
  return t + (tail || '本圖呈現個別差異，是否有顯著變化請見配對檢定。')
}
