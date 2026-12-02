import { parseWatchWorkbook } from './watchStats'

/** 瀏覽器端：讀取手錶分析結果 Excel。SheetJS 只在第一次用到時才下載。 */
export async function readWatchExcel(file) {
  const XLSX = await import('xlsx')
  return parseWatchWorkbook(XLSX, new Uint8Array(await file.arrayBuffer()))
}
