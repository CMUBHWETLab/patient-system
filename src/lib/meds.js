// 患者藥物：Excel 匯入與下載（不依賴 Vue / Vite，瀏覽器與 Node 都能用）
//
// 匯入格式（依 LLD＆AD用藥史.xlsx、MOHWB用藥.xlsx）：
//   受試者編號（或 ID）、姓名，之後每一格是一種藥（可能有「藥史(6M)」之類的標題，也可能沒有標題）
//   - 只匯入用藥工作表；ICOPE、Watch、APOE、Biomarker 這類工作表會自動略過
//   - 身分證字號欄位不匯入（系統不保存身分證）
//   - 可選欄位：性別、年齡
// 下載格式：每組一個工作表，欄位「受試者編號、姓名、性別、年齡、用藥1、用藥2…」，可修改後再匯入

import { GROUPS } from './subjects.js'

const norm = (v) => String(v ?? '').trim()
const NATIONAL_ID = /^[A-Z][12]\d{8}$/i // 台灣身分證字號
const CODE = /^[A-Z]{2,}\d{2,}[A-Z]?$/i // 受試者編號，例如 LLD001、MOHWB08A
/** 看起來像藥物的文字：有英文藥名，且有劑量數字或「#」 */
const looksLikeMed = (s) => /[A-Za-z]{3,}/.test(s) && /\d|#/.test(s)

/** 編號 → 組別（LLD / AD / MOHWB），對不上回傳 '其他' */
export function groupOfCode(code) {
  const c = norm(code).toUpperCase()
  const hit = [...GROUPS].sort((a, b) => b.length - a.length).find((g) => c.startsWith(g))
  if (hit) return hit
  // 打錯的編號（例如 LL0D23：字首夾了數字）→ 去掉字首裡的數字再比對
  const prefix = c.replace(/\d+[A-Z]?$/, '').replace(/\d/g, '')
  return GROUPS.find((g) => g === prefix) || '其他'
}

function normalizeGender(v) {
  const s = norm(v)
  if (/^(男|M|male|1)$/i.test(s)) return '男'
  if (/^(女|F|female|2)$/i.test(s)) return '女'
  return ''
}

/** 欄位中有值的儲存格，有多少比例符合 test */
function ratio(rows, col, test) {
  const vals = rows.map((r) => norm(r[col])).filter(Boolean)
  return vals.length ? vals.filter(test).length / vals.length : 0
}

/**
 * 解析用藥 Excel。
 * 回傳 { sheets: [{ sheet, rows: [{ subject_code, name, gender, age, meds }], droppedIdColumn, warnings }], ignored: [{ sheet, reason }] }
 */
export function parseMedWorkbook(XLSX, data) {
  const wb = XLSX.read(data)
  const sheets = []
  const ignored = []

  for (const sheet of wb.SheetNames) {
    const table = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '', raw: true })
    const headerRow = table.slice(0, 3).findIndex((r) => r.some((c) => /編號|ID|姓名/i.test(norm(c))))
    if (headerRow < 0) { ignored.push({ sheet, reason: '找不到編號／姓名欄' }); continue }
    const header = table[headerRow].map(norm)
    const body = table.slice(headerRow + 1).filter((r) => r.some((c) => norm(c)))
    const width = Math.max(header.length, ...body.map((r) => r.length))
    const cols = Array.from({ length: width }, (_, i) => i)

    // 身分證欄：標題含「身分證」或大多數值像身分證字號 → 不匯入
    const idnoCols = cols.filter((c) => /身分證/.test(header[c] || '') || ratio(body, c, (s) => NATIONAL_ID.test(s)) >= 0.6)
    // 編號欄：標題含「編號」優先；否則找大多數值像受試者編號的欄
    let codeCol = cols.find((c) => /編號/.test(header[c] || '') && !idnoCols.includes(c))
    if (codeCol == null) codeCol = cols.find((c) => !idnoCols.includes(c) && ratio(body, c, (s) => CODE.test(s)) >= 0.6)
    const nameCol = cols.find((c) => /姓名|名字/.test(header[c] || ''))
    if (codeCol == null || nameCol == null) { ignored.push({ sheet, reason: '找不到受試者編號或姓名欄' }); continue }
    const genderCol = cols.find((c) => /性別/.test(header[c] || ''))
    const ageCol = cols.find((c) => /年齡/.test(header[c] || ''))

    const fixed = new Set([codeCol, nameCol, genderCol, ageCol, ...idnoCols].filter((c) => c != null))
    const medCols = cols.filter((c) => !fixed.has(c))

    // 只匯入用藥工作表：標題有「藥」，或其餘欄位大多是藥物文字
    const medCells = body.flatMap((r) => medCols.map((c) => norm(r[c]))).filter(Boolean)
    const medLike = medCells.length ? medCells.filter(looksLikeMed).length / medCells.length : 0
    const hasMedHeader = medCols.some((c) => /藥/.test(header[c] || ''))
    if (!hasMedHeader && medLike < 0.5) { ignored.push({ sheet, reason: '不是用藥資料' }); continue }

    const rows = []
    const warnings = []
    const seen = new Set()
    for (const r of body) {
      const code = norm(r[codeCol]).toUpperCase()
      if (!code) continue
      const name = norm(r[nameCol]).replace(/\s+/g, '')
      const meds = [...new Set(medCols.map((c) => norm(r[c]).replace(/\s+/g, ' ')).filter(Boolean))]
      const ageNum = ageCol != null ? Number(r[ageCol]) : NaN
      if (seen.has(code)) warnings.push(`編號重複：${code}（以最後一筆為準）`)
      if (!name) warnings.push(`沒有姓名：${code}`)
      if (groupOfCode(code) === '其他') warnings.push(`編號格式不符：${code}（${name}），會歸在「其他」`)
      else if (!CODE.test(code)) warnings.push(`編號格式可能打錯：${code}（${name}），暫時歸在 ${groupOfCode(code)} 組`)
      seen.add(code)
      const row = {
        subject_code: code,
        name,
        gender: genderCol != null ? normalizeGender(r[genderCol]) : '',
        age: Number.isFinite(ageNum) && ageNum > 0 ? Math.round(ageNum) : null,
        meds
      }
      const i = rows.findIndex((x) => x.subject_code === code)
      if (i >= 0) rows[i] = row
      else rows.push(row)
    }
    sheets.push({ sheet, rows, droppedIdColumn: idnoCols.length > 0, warnings })
  }
  return { sheets, ignored }
}

/**
 * 產生用藥 Excel：每組一個工作表（LLD、AD、MOHWB，其他編號放「其他」）。
 * 回傳 ArrayBuffer。
 */
export function buildMedWorkbook(XLSX, records) {
  const wb = XLSX.utils.book_new()
  const byCode = (a, b) => String(a.subject_code).localeCompare(String(b.subject_code), undefined, { numeric: true })
  const groups = [...GROUPS, '其他']
  for (const g of groups) {
    const rows = records.filter((r) => groupOfCode(r.subject_code) === g).sort(byCode)
    if (!rows.length && g === '其他') continue
    const n = Math.max(1, ...rows.map((r) => (r.meds || []).length))
    const aoa = [
      ['受試者編號', '姓名', '性別', '年齡', ...Array.from({ length: n }, (_, i) => `用藥${i + 1}`)],
      ...rows.map((r) => [r.subject_code, r.name || '', r.gender || '', r.age ?? '', ...(r.meds || [])])
    ]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 6 }, { wch: 6 }, ...Array.from({ length: n }, () => ({ wch: 28 }))]
    XLSX.utils.book_append_sheet(wb, ws, g)
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
}
