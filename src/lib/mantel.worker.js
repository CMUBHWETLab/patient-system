// 背景執行 Mantel 檢定（樣本大時 999 次置換很花時間，避免畫面卡住）
import { distMatrix, jaccardMatrix, mantel } from './mantel.js'

self.onmessage = (e) => {
  const { token, jobs, perms = 999 } = e.data
  const out = jobs.map((j) => {
    const n = j.X.length
    const res = mantel(j.dist === 'jaccard' ? jaccardMatrix(j.X) : distMatrix(j.X), distMatrix(j.y.map((v) => [v])), n, perms)
    return { id: j.id, r: res?.r ?? null, p: res?.p ?? null, n }
  })
  self.postMessage({ token, out })
}
