// 在 PNG 檔裡寫入解析度（pHYs 區塊），Word、投稿系統才會用正確的 dpi 與實際尺寸開啟

let CRC_TABLE
function crc32(bytes) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      CRC_TABLE[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (const b of bytes) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]

/** dataURL → 帶 pHYs（dpi）的 PNG Blob。原本已有 pHYs 會被取代。 */
export function pngWithDpi(dataUrl, dpi) {
  const bin = atob(dataUrl.split(',')[1])
  const src = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) src[i] = bin.charCodeAt(i)

  const ppm = Math.round(dpi / 0.0254) // 每公尺像素數
  const type = [0x70, 0x48, 0x59, 0x73] // 'pHYs'
  const data = [...u32(ppm), ...u32(ppm), 1] // 單位：公尺
  const chunk = new Uint8Array([...u32(9), ...type, ...data, ...u32(crc32(new Uint8Array([...type, ...data])))])

  // 依序複製各區塊：跳過舊的 pHYs，在 IHDR 之後插入新的
  const parts = [src.subarray(0, 8)]
  let off = 8
  while (off < src.length) {
    const len = (src[off] << 24) | (src[off + 1] << 16) | (src[off + 2] << 8) | src[off + 3]
    const name = String.fromCharCode(src[off + 4], src[off + 5], src[off + 6], src[off + 7])
    const end = off + 12 + len
    if (name !== 'pHYs') parts.push(src.subarray(off, end))
    if (name === 'IHDR') parts.push(chunk)
    off = end
  }
  return new Blob(parts, { type: 'image/png' })
}
