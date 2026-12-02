import { parseSubjectWorkbook } from './subjects'

/** 瀏覽器端：讀取受試者 Excel。SheetJS 只在第一次用到時才下載。 */
export async function readSubjectExcel(file) {
  const XLSX = await import('xlsx')
  return parseSubjectWorkbook(XLSX, new Uint8Array(await file.arrayBuffer()))
}
