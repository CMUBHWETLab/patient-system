// 示範模式用：把檔案（例如原始 PDF）存在瀏覽器的 IndexedDB（localStorage 放不下大檔案）
const DB_NAME = 'lite-erp-files'
const STORE = 'files'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('瀏覽器無法使用 IndexedDB'))
  })
}

async function tx(mode, fn) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const req = fn(t.objectStore(STORE))
      t.oncomplete = () => resolve(req?.result)
      t.onerror = () => reject(t.error)
      t.onabort = () => reject(t.error || new Error('儲存失敗（瀏覽器空間可能不足）'))
    })
  } finally {
    db.close()
  }
}

export const putFile = (key, blob) => tx('readwrite', (s) => s.put(blob, key))
export const getFile = (key) => tx('readonly', (s) => s.get(key))
export const deleteFile = (key) => tx('readwrite', (s) => s.delete(key))
export const clearFiles = () => tx('readwrite', (s) => s.clear())
