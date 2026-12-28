// 描述性統計匯出 Word（.docx）。不依賴 Vue，傳入 docx 模組即可（瀏覽器與 Node 都能用）
//
// 1. buildCurrentTableDoc：與畫面上的表格相同（中文欄名、各組 N／平均 ± SD／中位數 [Q1–Q3]／最小–最大）
// 2. buildPaperDoc：論文格式，依 GGIR_Patient_Statistics_Week0_Week1.docx 範本
//    （Letter 紙、Times New Roman 10 pt、三線表、M (SD) 與 Median (Q1–Q3; IQR)、兩位小數、表後縮寫說明）

const EN_DASH = '–'

/** 論文格式的指標名稱與單位（依範本：M5、L5、MVPA 不標單位；單位以下標顯示） */
const PAPER_LABEL = {
  SPT: ['SPT', 'hours'],
  Sleep_in_SPT: ['Sleep in SPT', 'hours'],
  SE: ['SE', '%'],
  WASO: ['WASO', 'hours'],
  SRI: ['SRI', ''],
  ENMO: ['ENMO', 'mg'],
  M5: ['M5', ''],
  L5: ['L5', ''],
  IS: ['IS', ''],
  IV: ['IV', ''],
  LUX_MEAN_1000: ['Mean >1000 lux', 'min'],
  LUX_MEAN_2500: ['Mean >2500 lux', 'min'],
  LUX_MAX_1000: ['Max >1000 lux', 'min'],
  LUX_MAX_2500: ['Max >2500 lux', 'min'],
  MVPA_E1M: ['MVPA_E1M', ''],
  MVPA_E5M: ['MVPA_E5M', ''],
  MVPA_E10M: ['MVPA_E10M', '']
}
const LIGHT_KEYS = ['LUX_MEAN_1000', 'LUX_MEAN_2500', 'LUX_MAX_1000', 'LUX_MAX_2500']

/** 範本的縮寫說明（原文照錄） */
const PAPER_NOTES = [
  'SPT = Sleep period time, Sleep in SPT = Sleep duration within sleep period time, ',
  'WASO = Wake after sleep onset, ENMO = Euclidean Norm Minus One activity metric,',
  'SRI = Sleep Regularity Index, ',
  'M5 = Mean activity during the most active 5-hour period, ',
  'L5 = Mean activity during the least active 5-hour period, ',
  'IS = Interdaily stability, ',
  'IV = Intradaily variability; ',
  'Light exposure: Mean >1000 LUX and Mean >2500 LUX = mean daily duration exposed to light intensity above 1000 and 2500 lux, respectively; ',
  'Max >1000 LUX and Max >2500 LUX = maximum daily duration exposed to light intensity above 1000 and 2500 lux, respectively. ',
  'MVPA_E1M and E5M=An average of 1 minute and 5 minutes per day met the set criteria for moderate-to-vigorous physical activity;',
  'E10M=Moderate-to-vigorous physical activity accumulated in bouts of at least 10 minutes per day, on average.',
  'All light-exposure duration variables are expressed in minutes.'
]

const f2 = (v) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(2))

/**
 * 論文格式。
 * @param D docx 模組
 * @param groups [{ name, n }]（表頭 n：分析人數）
 * @param rows [{ metric: { key, label }, stats: { [groupName]: describe() 結果 | null } }]
 * @param subjectWord 表頭的對象稱呼，預設 Patients（與範本相同）
 */
export function buildPaperDoc(D, { groups, rows, subjectWord = 'Patients' }) {
  const { Document, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType, TableLayoutType } = D
  const FONT = 'Times New Roman'
  const COLS = [2214, 2214, 4428] // 與範本相同（總寬 8856 twips = 6.15 英吋）
  const LINE = { style: BorderStyle.SINGLE, size: 4, color: 'auto' }
  const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' }
  const borders = (top, bottom) => ({ top: top ? LINE : NONE, bottom: bottom ? LINE : NONE, left: NONE, right: NONE })

  const run = (text, o = {}) => new TextRun({ text, font: FONT, size: o.size ?? 20, bold: o.bold, subScript: o.sub })
  // 範本的表格段落（Compact 樣式）前後各 36 twips；樣本數那列較緊（前後 0、行高 200）
  const para = (children, o = {}) =>
    new Paragraph({
      children,
      alignment: o.center ? AlignmentType.CENTER : AlignmentType.LEFT,
      indent: o.indent ? { left: o.indent } : undefined,
      spacing: o.tight ? { before: 0, after: 0, line: 200 } : { before: 36, after: 36 }
    })
  const cell = (children, o = {}) =>
    new TableCell({
      children: [para(children, o)],
      width: { size: o.span ? COLS.reduce((s, w) => s + w, 0) : COLS[o.col ?? 0], type: WidthType.DXA },
      columnSpan: o.span,
      borders: borders(o.top, o.bottom)
    })

  // 與範本相同：跨頁時不重複表頭
  const header = new TableRow({
    children: [
      cell([run('Variable', { bold: true })], { col: 0, center: true, top: true, bottom: true }),
      cell([run('M (SD)', { bold: true })], { col: 1, center: true, top: true, bottom: true }),
      cell([run(`Median (Q1${EN_DASH}Q3; IQR)`, { bold: true })], { col: 2, center: true, top: true, bottom: true })
    ]
  })
  const sample = new TableRow({
    children: [
      cell([], { col: 0, top: true, bottom: true }),
      cell([run(`${subjectWord}: ${groups.map((g) => `${g.name} (n=${g.n})`).join('; ')}`, { size: 16 })], { col: 1, center: true, top: true, bottom: true, tight: true }),
      cell([], { col: 2, top: true, bottom: true })
    ]
  })

  const body = []
  let lightDone = false
  rows.forEach((row, i) => {
    const [label, unit] = PAPER_LABEL[row.metric.key] || [row.metric.label, '']
    if (LIGHT_KEYS.includes(row.metric.key) && !lightDone) {
      lightDone = true
      body.push(new TableRow({ children: [cell([run('Light exposure', { bold: true })], { span: 3, center: true })] }))
    }
    body.push(new TableRow({
      children: [cell(unit ? [run(`${label} `, { bold: true }), run(`(${unit})`, { bold: true, sub: true })] : [run(label, { bold: true })], { span: 3, top: i === 0 })]
    }))
    groups.forEach((g, gi) => {
      const s = row.stats[g.name]
      const last = i === rows.length - 1 && gi === groups.length - 1
      const ok = s && s.n
      body.push(new TableRow({
        children: [
          cell([run(g.name)], { col: 0, indent: 360, bottom: last }),
          cell([run(ok ? `${f2(s.mean)} (${f2(s.sd)})` : '—')], { col: 1, bottom: last }),
          cell([run(ok ? `${f2(s.median)} (${f2(s.q1)}${EN_DASH}${f2(s.q3)}; ${f2(s.q3 - s.q1)})` : '—')], { col: 2, bottom: last })
        ]
      }))
    })
  })

  const table = new Table({
    rows: [header, sample, ...body],
    width: { size: COLS.reduce((s, w) => s + w, 0), type: WidthType.DXA },
    columnWidths: COLS,
    layout: TableLayoutType.FIXED,
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE }
  })

  // 範本：Notes 為 Body Text（前後 180）；縮寫說明 8 pt、凸排 480；最後一句也是 Body Text（前後 180）
  const last = PAPER_NOTES.length - 1
  const notes = [
    new Paragraph({ spacing: { before: 180, after: 180 }, children: [run('Notes:'), run(' Abbreviations and definitions of the terms are provided in the footnote below')] }),
    ...PAPER_NOTES.map((t, i) => new Paragraph({
      spacing: i === last ? { before: 180, after: 180 } : { before: 0, after: 0 },
      indent: i === last ? undefined : { left: 480, hanging: 480 }, // 第一行對齊表格左邊，換行後縮排
      children: [run(t, { size: 16 })]
    }))
  ]

  return new Document({
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1800, right: 1800 } } },
      children: [table, ...notes]
    }]
  })
}

/**
 * 當前表格（與畫面相同）。A4 橫向，中文用微軟正黑體、英數用 Times New Roman。
 * @param groups [{ name }]
 * @param rows [{ label, cells: { [groupName]: [N, 平均 ± SD, 中位數 [Q1–Q3], 最小–最大] } }]（已格式化的字串）
 * @param title 標題；note 說明文字
 */
export function buildCurrentTableDoc(D, { groups, rows, title = '描述性統計', note = '' }) {
  const { Document, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType, ShadingType, VerticalAlign, PageOrientation } = D
  const FONT = { ascii: 'Times New Roman', hAnsi: 'Times New Roman', eastAsia: 'Microsoft JhengHei', cs: 'Times New Roman' }
  const LINE = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' }
  const ALL = { top: LINE, bottom: LINE, left: LINE, right: LINE }
  const SUB = ['N', '平均 ± SD', `中位數 [Q1${EN_DASH}Q3]`, `最小${EN_DASH}最大`]

  const run = (text, o = {}) => new TextRun({ text: String(text ?? ''), font: FONT, size: o.size ?? 18, bold: o.bold, color: o.color })
  const cell = (text, o = {}) =>
    new TableCell({
      children: [new Paragraph({ alignment: o.align ?? AlignmentType.RIGHT, spacing: { before: 40, after: 40 }, children: [run(text, o)] })],
      columnSpan: o.span,
      rowSpan: o.rowSpan,
      borders: ALL,
      verticalAlign: VerticalAlign.CENTER,
      shading: o.head ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F2F2F2' } : undefined
    })

  const head1 = new TableRow({
    tableHeader: true,
    children: [
      cell('指標', { head: true, bold: true, rowSpan: 2, align: AlignmentType.LEFT }),
      ...groups.map((g) => cell(g.name, { head: true, bold: true, span: SUB.length, align: AlignmentType.CENTER }))
    ]
  })
  const head2 = new TableRow({
    tableHeader: true,
    children: groups.flatMap(() => SUB.map((s) => cell(s, { head: true, bold: true, align: AlignmentType.CENTER })))
  })
  const body = rows.map((r) => new TableRow({
    children: [
      cell(r.label, { align: AlignmentType.LEFT, bold: true }),
      ...groups.flatMap((g) => (r.cells[g.name] || SUB.map(() => '—')).map((v) => cell(v)))
    ]
  }))

  const children = [
    new Paragraph({ spacing: { after: 60 }, children: [run(title, { bold: true, size: 28 })] }),
    ...(note ? [new Paragraph({ spacing: { after: 160 }, children: [run(note, { size: 18, color: '595959' })] })] : []),
    new Table({ rows: [head1, head2, ...body], width: { size: 100, type: WidthType.PERCENTAGE } }),
    new Paragraph({ spacing: { before: 120 }, children: [run(`匯出時間：${new Date().toLocaleString('zh-TW', { hour12: false })}`, { size: 16, color: '808080' })] })
  ]

  return new Document({
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections: [{
      // A4 橫向：docx 套件會依 orientation 自動對調寬高，所以這裡給直向尺寸
      properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } },
      children
    }]
  })
}

/**
 * 一般表格（受試者指標分析等頁面用）：標題＋表格＋圖說。A4 直向（欄位多時可橫向）
 * @param headers 欄名陣列；rows 二維陣列（已格式化字串）；numFrom 從第幾欄開始靠右對齊（數值欄）
 */
export function buildSimpleTableDoc(D, { title, headers, rows, caption = '', note = '', numFrom = 1, landscape = false }) {
  const { Document, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType, ShadingType, VerticalAlign, PageOrientation } = D
  const FONT = { ascii: 'Times New Roman', hAnsi: 'Times New Roman', eastAsia: 'Microsoft JhengHei', cs: 'Times New Roman' }
  const LINE = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' }
  const ALL = { top: LINE, bottom: LINE, left: LINE, right: LINE }
  const run = (text, o = {}) => new TextRun({ text: String(text ?? ''), font: FONT, size: o.size ?? 18, bold: o.bold, color: o.color })
  const cell = (text, i, head) =>
    new TableCell({
      children: [new Paragraph({ alignment: head ? AlignmentType.CENTER : i >= numFrom ? AlignmentType.RIGHT : AlignmentType.LEFT, spacing: { before: 40, after: 40 }, children: [run(text, { bold: head || i === 0 })] })],
      borders: ALL,
      verticalAlign: VerticalAlign.CENTER,
      shading: head ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F2F2F2' } : undefined
    })
  const table = new Table({
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((v, i) => cell(v, i, false)) }))
    ],
    width: { size: 100, type: WidthType.PERCENTAGE }
  })
  const children = [
    new Paragraph({ spacing: { after: 60 }, children: [run(title, { bold: true, size: 28 })] }),
    ...(note ? [new Paragraph({ spacing: { after: 160 }, children: [run(note, { size: 18, color: '595959' })] })] : []),
    table,
    ...(caption ? [new Paragraph({ spacing: { before: 160 }, children: [run('圖說：', { bold: true, size: 20 }), run(caption, { size: 20 })] })] : []),
    new Paragraph({ spacing: { before: 120 }, children: [run(`匯出時間：${new Date().toLocaleString('zh-TW', { hour12: false })}`, { size: 16, color: '808080' })] })
  ]
  return new Document({
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } },
      children
    }]
  })
}
