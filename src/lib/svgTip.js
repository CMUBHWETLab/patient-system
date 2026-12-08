// 圖表滑鼠提示（深色浮動框，所有 SVG 圖共用一個）
let el

function ensure() {
  if (el) return el
  el = document.createElement('div')
  Object.assign(el.style, {
    position: 'fixed', pointerEvents: 'none', zIndex: '3000', display: 'none', maxWidth: '320px',
    background: 'rgba(15, 23, 42, 0.95)', color: '#f8fafc', padding: '8px 12px', borderRadius: '8px',
    fontSize: '12px', lineHeight: '1.45', boxShadow: '0 8px 24px rgba(0,0,0,0.2)'
  })
  document.body.appendChild(el)
  return el
}

/** 跳脫 HTML（提示內容含 Excel 來的文字，避免被當成 HTML） */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function showTip(evt, html) {
  const t = ensure()
  t.innerHTML = html
  t.style.display = 'block'
  const x = Math.min(window.innerWidth - t.offsetWidth - 16, evt.clientX + 14)
  const y = Math.min(window.innerHeight - t.offsetHeight - 16, evt.clientY + 14)
  t.style.left = Math.max(8, x) + 'px'
  t.style.top = Math.max(8, y) + 'px'
}

export function hideTip() {
  if (el) el.style.display = 'none'
}
