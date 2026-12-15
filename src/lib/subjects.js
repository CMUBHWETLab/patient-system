// 受試者名單：組別設定與 Excel 解析（不依賴 Vue / Vite，瀏覽器與 Node 都能用）

/** 組別（= Excel 工作表名稱）。要新增組別改這裡，並同步修改 supabase/schema.sql 的 check */
export const GROUPS = ['LLD', 'AD', 'MOHWB']

const norm = (v) => String(v ?? '').trim()

/** 依表頭找欄位；找不到表頭就假設 A=編號、B=姓名、C=年齡 */
function findColumns(rows) {
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const r = rows[i].map(norm)
    const code = r.findIndex((c) => /編號|代號|ID/i.test(c))
    const name = r.findIndex((c) => /姓名|名字/.test(c))
    if (code >= 0 && name >= 0) {
      return { headerRow: i, code, name, age: r.findIndex((c) => /年齡|age/i.test(c)) }
    }
  }
  return { headerRow: -1, code: 0, name: 1, age: 2 }
}

/** 工作表名稱 → 組別；對不上回傳 '' */
function groupOf(sheetName) {
  const s = norm(sheetName).toUpperCase()
  return GROUPS.find((g) => s === g.toUpperCase()) || GROUPS.find((g) => s.startsWith(g.toUpperCase())) || ''
}

/**
 * 解析受試者 Excel。XLSX 是 SheetJS 模組，data 是 ArrayBuffer / Uint8Array。
 * 回傳 { groups: [{ group, sheet, rows: [{subject_code, name, age}], warnings: [] }], ignored: [工作表名稱] }
 */
export function parseSubjectWorkbook(XLSX, data) {
  const wb = XLSX.read(data)
  const groups = []
  const ignored = []

  for (const sheet of wb.SheetNames) {
    const group = groupOf(sheet)
    if (!group) { ignored.push(sheet); continue }

    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '', raw: true })
    const col = findColumns(rows)
    const out = []
    const warnings = []
    const blank = []
    const seen = new Set()

    rows.slice(col.headerRow + 1).forEach((r) => {
      const code = norm(r[col.code]).toUpperCase()
      const name = norm(r[col.name]).replace(/\s+/g, '')
      if (!code && !name) return
      if (!name) { blank.push(code); return }
      const ageNum = col.age >= 0 ? Number(r[col.age]) : NaN
      if (code && seen.has(code)) warnings.push(`編號重複：${code}`)
      if (code && !new RegExp(`^${group}\\d+$`).test(code)) warnings.push(`編號格式不符：${code}（${name}）`)
      if (!code) warnings.push(`沒有編號：${name}`)
      seen.add(code)
      out.push({ subject_code: code || null, name, age: Number.isFinite(ageNum) && ageNum > 0 ? Math.round(ageNum) : null })
    })
    if (blank.length) warnings.push(`沒有姓名，已略過：${blank.join('、')}`)

    const existing = groups.find((g) => g.group === group)
    if (existing) {
      existing.rows.push(...out)
      existing.warnings.push(...warnings)
      existing.sheet += `、${sheet}`
    } else {
      groups.push({ group, sheet, rows: out, warnings })
    }
  }

  groups.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group))
  return { groups, ignored }
}

/**
 * 產生受試者名單 Excel（每個組別一個工作表，與匯入格式相同，下載後可修改再匯入）。
 * 欄位：受試者編號、姓名、年齡（匯入時會讀這三欄），另附註記、黃色標示、備註。
 * 回傳 ArrayBuffer。
 */
export function buildSubjectWorkbook(XLSX, subjects) {
  const wb = XLSX.utils.book_new()
  const byCode = (a, b) => String(a.subject_code || '').localeCompare(String(b.subject_code || ''), undefined, { numeric: true })
  for (const g of GROUPS) {
    const rows = subjects.filter((s) => s.group_name === g).sort(byCode)
    const aoa = [
      ['受試者編號', '姓名', '年齡', '註記', '黃色標示', '備註', '報告連結'],
      ...rows.map((s) => [s.subject_code || '', s.name || '', s.age ?? '', (s.tags || []).join('、'), s.highlight ? '是' : '', s.note || '', (s.report_urls || []).join('\n')])
    ]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 6 }, { wch: 28 }, { wch: 9 }, { wch: 30 }, { wch: 50 }]
    XLSX.utils.book_append_sheet(wb, ws, g)
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
}

/**
 * 用姓名＋年齡（容許差 1 歲，生日前後會差一歲）比對受試者。
 * subjects 要先用 indexSubjectsByName 建索引。
 */
export function indexSubjectsByName(subjects) {
  const map = new Map()
  for (const s of subjects) {
    if (!s.name) continue
    if (!map.has(s.name)) map.set(s.name, [])
    map.get(s.name).push(s)
  }
  return map
}

export function matchSubjects(index, name, age) {
  const list = index.get(String(name || '').replace(/\s+/g, '')) || []
  return list.filter((s) => s.age == null || age == null || Math.abs(s.age - age) <= 1)
}
