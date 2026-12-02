import { extractPages, parseSchedule } from './scheduleParser'

/** 瀏覽器端：讀取使用者選的 PDF 檔並解析。pdf.js 只在第一次用到時才下載。 */
export async function readSchedulePdf(file) {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const data = new Uint8Array(await file.arrayBuffer())
  return parseSchedule(await extractPages(pdfjs, data))
}
