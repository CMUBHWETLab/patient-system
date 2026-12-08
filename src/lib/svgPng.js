// 把畫面上的 <svg> 圖存成 PNG（白底、指定 dpi，dpi 寫入檔案）
import { pngWithDpi } from './pngDpi'
import { saveBlob } from './download'

const NS = 'http://www.w3.org/2000/svg'
const FONT = '-apple-system, "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'

export async function svgToPng(svgEl, filename, dpi = 500) {
  if (!svgEl) return
  const vb = svgEl.viewBox.baseVal
  const w = vb?.width || svgEl.clientWidth
  const h = vb?.height || svgEl.clientHeight
  const clone = svgEl.cloneNode(true)
  clone.setAttribute('xmlns', NS)
  clone.setAttribute('width', w)
  clone.setAttribute('height', h)
  clone.removeAttribute('style')
  if (!clone.getAttribute('font-family')) clone.setAttribute('font-family', FONT)
  const bg = document.createElementNS(NS, 'rect')
  bg.setAttribute('width', w)
  bg.setAttribute('height', h)
  bg.setAttribute('fill', '#ffffff')
  clone.insertBefore(bg, clone.firstChild)

  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
  await img.decode()
  const scale = dpi / 96
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.drawImage(img, 0, 0, w, h)
  saveBlob(pngWithDpi(canvas.toDataURL('image/png'), dpi), filename)
}
