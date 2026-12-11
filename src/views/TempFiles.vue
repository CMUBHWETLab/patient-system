<template>
  <div class="od" @dragenter.prevent="onDragEnter" @dragover.prevent @dragleave="onDragLeave" @drop.prevent="onDrop">
    <!-- 標題列 -->
    <div class="od-head">
      <div>
        <h2 class="od-title">暫存放置區</h2>
        <div class="od-sub">{{ files.length }} 個檔案・共 {{ fmtSize(totalSize) }}</div>
      </div>
      <div class="purge-pill" :title="`上傳時間在 ${fmtDateTime(cutoffIso)} 之前的檔案會全部刪除`">
        <el-icon><Timer /></el-icon>
        <span>{{ cutoffLabel }} 自動刪除全部檔案・還有 <b>{{ countdown }}</b></span>
      </div>
    </div>

    <!-- 命令列 -->
    <div class="od-bar">
      <button class="cmd primary" @click="pickFiles"><el-icon><Upload /></el-icon>上傳</button>
      <input ref="fileInput" type="file" multiple :accept="ACCEPT" hidden @change="onPicked" />
      <span class="sep" />
      <button class="cmd" :disabled="!selected.length" @click="downloadSelected"><el-icon><Download /></el-icon>下載<span v-if="selected.length > 1">（{{ selected.length }}）</span></button>
      <button class="cmd" :disabled="!selected.length" @click="removeSelected(selectedRecs)"><el-icon><Delete /></el-icon>刪除<span v-if="selected.length > 1">（{{ selected.length }}）</span></button>
      <button v-if="selected.length" class="cmd ghost" @click="selected = []"><el-icon><Close /></el-icon>已選取 {{ selected.length }} 個</button>
      <span class="spacer" />
      <el-input v-model="keyword" size="small" clearable placeholder="搜尋檔名" :prefix-icon="Search" class="od-search" />
      <div class="view-toggle">
        <button :class="{ on: view === 'list' }" title="清單" @click="view = 'list'"><el-icon><List /></el-icon></button>
        <button :class="{ on: view === 'grid' }" title="磚塊" @click="view = 'grid'"><el-icon><Grid /></el-icon></button>
      </div>
    </div>

    <!-- 類型篩選（參考 OneDrive 的圓形篩選按鈕） -->
    <div class="od-filters">
      <button class="fchip" :class="{ on: !kindFilter }" title="全部" @click="kindFilter = ''"><el-icon :size="18"><Filter /></el-icon></button>
      <button v-for="k in FILTER_KINDS" :key="k" class="fchip" :class="{ on: kindFilter === k }" :title="KINDS[k].label" @click="kindFilter = kindFilter === k ? '' : k">
        <FileIcon :kind="k" :size="24" />
        <span v-if="kindFilter === k" class="fchip-label">{{ KINDS[k].label }}</span>
      </button>
    </div>

    <div v-loading="loading" class="od-body">
      <!-- 空白狀態 -->
      <div v-if="!loading && !files.length" class="od-empty" @click="pickFiles">
        <svg viewBox="0 0 120 90" width="140" aria-hidden="true">
          <path d="M14 22a6 6 0 0 1 6-6h26l8 8h46a6 6 0 0 1 6 6v44a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6Z" fill="#e8f1fb" stroke="#9cc3ea" stroke-width="2" />
          <path d="M60 64V40m-10 10 10-10 10 10" fill="none" stroke="#0f6cbd" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <div class="empty-title">把檔案拖曳到這裡，或按「上傳」</div>
        <div class="empty-sub">可上傳圖片（JPG、PNG、GIF、HEIC…）、Word、Excel、PowerPoint、PDF、CSV、TXT；單檔最大 {{ fmtSize(MAX_SIZE) }}</div>
        <div class="empty-sub warn">每天 18:00 會自動刪除全部檔案，請勿當作長期儲存空間</div>
      </div>

      <div v-else-if="!loading && !shown.length" class="od-empty small">沒有符合條件的檔案</div>

      <!-- 清單檢視 -->
      <table v-else-if="view === 'list'" class="od-table">
        <thead>
          <tr>
            <th class="c-check"><el-checkbox :model-value="allChecked" :indeterminate="someChecked" @change="toggleAll" /></th>
            <th class="c-icon"><el-icon :size="16"><Document /></el-icon></th>
            <th class="sortable" @click="sortBy('name')">名稱 <el-icon v-if="sort.key === 'name'"><component :is="sort.asc ? 'ArrowUp' : 'ArrowDown'" /></el-icon><el-icon v-else class="dim"><ArrowDown /></el-icon></th>
            <th class="sortable c-time" @click="sortBy('time')">修改時間 <el-icon v-if="sort.key === 'time'"><component :is="sort.asc ? 'ArrowUp' : 'ArrowDown'" /></el-icon></th>
            <th class="c-user">修改者</th>
            <th class="sortable c-size" @click="sortBy('size')">檔案大小 <el-icon v-if="sort.key === 'size'"><component :is="sort.asc ? 'ArrowUp' : 'ArrowDown'" /></el-icon></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in shown" :key="f.id" :class="{ sel: isSel(f) }" @click="toggle(f)" @dblclick="open(f)">
            <td class="c-check" @click.stop><el-checkbox :model-value="isSel(f)" @change="toggle(f)" /></td>
            <td class="c-icon"><FileIcon :kind="kindOf(f.file_name)" :size="30" :thumb="thumbs[f.id] || ''" /></td>
            <td class="c-name">
              <a class="fname" :title="f.file_name" @click.stop="open(f)">{{ f.file_name }}</a>
              <span class="row-actions" @click.stop>
                <button title="下載" @click="download(f)"><el-icon><Download /></el-icon></button>
                <button title="刪除" @click="removeSelected([f])"><el-icon><Delete /></el-icon></button>
              </span>
            </td>
            <td class="c-time" :title="fmtDateTime(f.created_at)">{{ fromNow(f.created_at, now) }}</td>
            <td class="c-user">{{ f.uploaded_by || '—' }}</td>
            <td class="c-size">{{ fmtSize(f.size) }}</td>
          </tr>
        </tbody>
      </table>

      <!-- 磚塊檢視 -->
      <div v-else class="od-grid">
        <div v-for="f in shown" :key="f.id" class="tile" :class="{ sel: isSel(f) }" :title="f.file_name" @click="toggle(f)" @dblclick="open(f)">
          <el-checkbox class="tile-check" :model-value="isSel(f)" @click.stop @change="toggle(f)" />
          <div class="tile-art">
            <img v-if="thumbs[f.id]" :src="thumbs[f.id]" alt="" loading="lazy" draggable="false" />
            <FileIcon v-else :kind="kindOf(f.file_name)" :size="64" />
          </div>
          <a class="tile-name" @click.stop="open(f)">{{ f.file_name }}</a>
          <div class="tile-meta">{{ fromNow(f.created_at, now) }}・{{ fmtSize(f.size) }}</div>
        </div>
      </div>
    </div>

    <!-- 拖曳上傳的遮罩 -->
    <div v-if="dragging" class="drop-mask">
      <div class="drop-box"><el-icon :size="40"><UploadFilled /></el-icon><div>放開即可上傳到暫存放置區</div></div>
    </div>

    <!-- 上傳進度（右下角） -->
    <div v-if="queue.length" class="up-panel">
      <div class="up-head">
        <span>{{ uploadingCount ? `正在上傳 ${uploadingCount} 個項目` : `已完成上傳（${queue.filter((q) => q.status === 'done').length}/${queue.length}）` }}</span>
        <button v-if="!uploadingCount" title="關閉" @click="queue = []"><el-icon><Close /></el-icon></button>
      </div>
      <div class="up-list">
        <div v-for="q in queue" :key="q.key" class="up-item">
          <FileIcon :kind="kindOf(q.name)" :size="22" />
          <div class="up-main">
            <div class="up-name" :title="q.name">{{ q.name }}</div>
            <el-progress v-if="q.status === 'uploading' || q.status === 'waiting'" :percentage="Math.round(q.progress * 100)" :stroke-width="4" :show-text="false" />
            <div v-else-if="q.status === 'error'" class="up-err">{{ q.error }}</div>
          </div>
          <el-icon v-if="q.status === 'done'" class="ok"><CircleCheckFilled /></el-icon>
          <el-icon v-else-if="q.status === 'error'" class="bad"><CircleCloseFilled /></el-icon>
          <span v-else class="up-pct">{{ Math.round(q.progress * 100) }}%</span>
        </div>
      </div>
    </div>

    <!-- 圖片預覽 -->
    <el-image-viewer v-if="viewer.show" :url-list="viewer.urls" :initial-index="viewer.index" hide-on-click-modal teleported @close="viewer.show = false" />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import FileIcon from '@/components/FileIcon.vue'
import { api } from '@/api'
import { auth, displayName } from '@/lib/auth'
import { nextCutoff, lastCutoff, purgeVersion } from '@/lib/purge'
import { ACCEPT, KINDS, MAX_SIZE, checkFile, fmtDateTime, fmtSize, fromNow, kindOf, uniqueName } from '@/lib/tempFiles'

const FILTER_KINDS = ['word', 'excel', 'ppt', 'pdf', 'image']

const files = ref([])
const loading = ref(true)
const thumbs = ref({}) // { id: 圖片網址 }

async function load() {
  try {
    // 還沒清除到的過期檔案（例如網頁關著時過了 18:00）先不顯示，清除會在背景完成
    const cut = lastCutoff().getTime()
    files.value = (await api.listTempFiles()).filter((f) => Date.parse(f.created_at) >= cut)
    const imgs = files.value.filter((f) => kindOf(f.file_name) === 'image' && !/\.(heic|heif|tiff?)$/i.test(f.file_name) && !thumbs.value[f.id])
    if (imgs.length) thumbs.value = { ...thumbs.value, ...(await api.tempFileUrls(imgs).catch(() => ({}))) }
    selected.value = selected.value.filter((id) => files.value.some((f) => f.id === id))
  } catch (e) {
    ElMessage.error('讀取暫存檔案失敗：' + e.message)
  } finally {
    loading.value = false
  }
}

// 其他電腦上傳的檔案：切回分頁或每分鐘自動更新；18:00 清除後也重新載入
const now = ref(Date.now())
let timer
const onVisible = () => { if (document.visibilityState === 'visible') load() }
onMounted(() => {
  load()
  document.addEventListener('visibilitychange', onVisible)
  timer = setInterval(() => {
    now.value = Date.now()
    if (new Date(now.value).getSeconds() < 30) load()
  }, 30 * 1000)
})
onBeforeUnmount(() => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) })
watch(purgeVersion, load)

// ---------- 自動清除倒數 ----------
const cutoffIso = computed(() => nextCutoff(new Date(now.value)).toISOString())
const cutoffLabel = computed(() => (new Date(cutoffIso.value).getDate() === new Date(now.value).getDate() ? '今天 18:00' : '明天 18:00'))
const countdown = computed(() => {
  const m = Math.max(0, Math.ceil((Date.parse(cutoffIso.value) - now.value) / 60000))
  return m >= 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m} 分鐘`
})

// ---------- 篩選、排序、選取 ----------
const keyword = ref('')
const kindFilter = ref('')
const view = ref(localStorage.getItem('temp-files-view') || 'list')
watch(view, (v) => localStorage.setItem('temp-files-view', v))
const sort = reactive({ key: 'time', asc: false })
function sortBy(key) {
  if (sort.key === key) sort.asc = !sort.asc
  else Object.assign(sort, { key, asc: key === 'name' })
}
const totalSize = computed(() => files.value.reduce((s, f) => s + (f.size || 0), 0))
const shown = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  const list = files.value.filter((f) => (!kindFilter.value || kindOf(f.file_name) === kindFilter.value) && (!k || f.file_name.toLowerCase().includes(k)))
  const cmp = {
    name: (a, b) => a.file_name.localeCompare(b.file_name, 'zh-Hant', { numeric: true }),
    time: (a, b) => a.created_at.localeCompare(b.created_at),
    size: (a, b) => (a.size || 0) - (b.size || 0)
  }[sort.key]
  return list.sort((a, b) => (sort.asc ? cmp(a, b) : -cmp(a, b)))
})

const selected = ref([])
const isSel = (f) => selected.value.includes(f.id)
const toggle = (f) => { selected.value = isSel(f) ? selected.value.filter((id) => id !== f.id) : [...selected.value, f.id] }
const selectedRecs = computed(() => files.value.filter((f) => selected.value.includes(f.id)))
const allChecked = computed(() => shown.value.length > 0 && shown.value.every(isSel))
const someChecked = computed(() => !allChecked.value && shown.value.some(isSel))
const toggleAll = () => { selected.value = allChecked.value ? [] : shown.value.map((f) => f.id) }

// ---------- 開啟、下載、刪除 ----------
function open(f) {
  const imgs = shown.value.filter((x) => thumbs.value[x.id])
  const i = imgs.findIndex((x) => x.id === f.id)
  if (i >= 0) Object.assign(viewer, { show: true, urls: imgs.map((x) => thumbs.value[x.id]), index: i })
  else download(f)
}
const viewer = reactive({ show: false, urls: [], index: 0 })

async function download(f) {
  try { await api.downloadTempFile(f) } catch (e) { ElMessage.error(`下載「${f.file_name}」失敗：${e.message}`) }
}
async function downloadSelected() {
  for (const f of selectedRecs.value) {
    await download(f)
    await new Promise((r) => setTimeout(r, 400)) // 間隔一下，避免瀏覽器擋掉連續下載
  }
  if (selectedRecs.value.length > 1) ElMessage.success(`已下載 ${selectedRecs.value.length} 個檔案（瀏覽器若詢問「是否允許下載多個檔案」請按允許）`)
}
async function removeSelected(recs) {
  if (!recs.length) return
  try {
    await ElMessageBox.confirm(recs.length === 1 ? `確定要刪除「${recs[0].file_name}」？` : `確定要刪除選取的 ${recs.length} 個檔案？`, '刪除檔案', {
      type: 'warning', confirmButtonText: '刪除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger'
    })
  } catch { return }
  try {
    await api.removeTempFiles(recs)
    const ids = new Set(recs.map((r) => r.id))
    files.value = files.value.filter((f) => !ids.has(f.id))
    selected.value = selected.value.filter((id) => !ids.has(id))
    ElMessage.success('已刪除')
  } catch (e) {
    ElMessage.error('刪除失敗：' + e.message)
  }
}

// ---------- 上傳 ----------
const fileInput = ref()
const pickFiles = () => fileInput.value?.click()
function onPicked(e) {
  enqueue([...e.target.files])
  e.target.value = '' // 同一個檔案可以再選一次
}

const dragging = ref(false)
let dragDepth = 0
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files')
function onDragEnter(e) { if (hasFiles(e)) { dragDepth++; dragging.value = true } }
function onDragLeave() { if (dragDepth > 0 && --dragDepth === 0) dragging.value = false }
function onDrop(e) {
  dragDepth = 0
  dragging.value = false
  enqueue([...(e.dataTransfer?.files || [])])
}

const queue = ref([])
const uploadingCount = computed(() => queue.value.filter((q) => q.status === 'waiting' || q.status === 'uploading').length)
let seq = 0
function enqueue(list) {
  if (!list.length) return
  const bad = []
  const taken = new Set([...files.value.map((f) => f.file_name), ...queue.value.filter((q) => q.status !== 'error').map((q) => q.name)])
  for (const file of list) {
    const err = checkFile(file)
    if (err) { bad.push(`${file.name}（${err}）`); continue }
    const name = uniqueName(file.name, taken) // 同名檔案兩個都保留
    taken.add(name)
    queue.value.push(reactive({ key: ++seq, file, name, progress: 0, status: 'waiting', error: '' }))
  }
  if (bad.length) {
    ElMessageBox.alert(`<p>以下檔案沒有上傳：</p><ul style="padding-left:18px;margin:6px 0">${bad.map((b) => `<li>${b.replace(/</g, '&lt;')}</li>`).join('')}</ul><p style="color:#888">只能上傳圖片、Word、Excel、PowerPoint、PDF、CSV、TXT，單檔最大 ${fmtSize(MAX_SIZE)}。</p>`,
      '部分檔案無法上傳', { dangerouslyUseHTMLString: true, confirmButtonText: '知道了' }).catch(() => {})
  }
  pump()
}
// 同時最多上傳 3 個
let active = 0
function pump() {
  while (active < 3) {
    const q = queue.value.find((x) => x.status === 'waiting')
    if (!q) break
    active++
    q.status = 'uploading'
    api.uploadTempFile(q.file, { fileName: q.name, uploadedBy: displayName(auth.user), onProgress: (p) => { q.progress = p } })
      .then((rec) => {
        q.status = 'done'
        q.progress = 1
        files.value = [rec, ...files.value.filter((f) => f.id !== rec.id)]
        if (kindOf(rec.file_name) === 'image') api.tempFileUrls([rec]).then((u) => { thumbs.value = { ...thumbs.value, ...u } }).catch(() => {})
      })
      .catch((e) => { q.status = 'error'; q.error = friendlyError(e.message) })
      .finally(() => { active--; q.file = null; pump() })
  }
}
function friendlyError(msg) {
  if (/temp_files|relation|schema cache/i.test(msg)) return '資料庫尚未建立 temp_files 資料表，請先在 Supabase 執行設定 SQL'
  if (/bucket not found/i.test(msg)) return 'Storage 尚未建立 temp-files 空間，請先在 Supabase 執行設定 SQL'
  if (/mime|invalid_mime/i.test(msg)) return '不支援的檔案類型'
  if (/exceeded|too large|payload/i.test(msg)) return `檔案太大（最大 ${fmtSize(MAX_SIZE)}）`
  return msg
}
</script>

<style scoped>
.od { position: relative; background: #fff; border-radius: 8px; padding: 18px 22px 28px; min-height: calc(100vh - 120px); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  font-family: 'Segoe UI', -apple-system, 'Microsoft JhengHei', 'PingFang TC', sans-serif; color: #242424; }
.od-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.od-title { margin: 0; font-size: 22px; font-weight: 600; }
.od-sub { color: #616161; font-size: 13px; margin-top: 2px; }
.purge-pill { display: inline-flex; align-items: center; gap: 6px; background: #fff4ce; color: #6b4e00; border: 1px solid #f3d36b; border-radius: 999px; padding: 5px 14px; font-size: 13px; }

.od-bar { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; padding: 6px 0 10px; border-bottom: 1px solid #edebe9; }
.cmd { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: none; background: transparent; border-radius: 4px; font-size: 14px; color: #242424; cursor: pointer; }
.cmd:hover:not(:disabled) { background: #f3f2f1; }
.cmd:disabled { color: #bdbdbd; cursor: default; }
.cmd.primary { background: #0f6cbd; color: #fff; font-weight: 600; }
.cmd.primary:hover { background: #115ea3; }
.cmd.ghost { color: #0f6cbd; }
.sep { width: 1px; height: 20px; background: #e0e0e0; margin: 0 6px; }
.spacer { flex: 1; }
.od-search { width: 220px; }
.view-toggle { display: inline-flex; border: 1px solid #d1d1d1; border-radius: 4px; overflow: hidden; margin-left: 6px; }
.view-toggle button { border: none; background: #fff; width: 32px; height: 28px; cursor: pointer; color: #616161; display: inline-flex; align-items: center; justify-content: center; }
.view-toggle button.on { background: #ebf3fc; color: #0f6cbd; }

.od-filters { display: flex; align-items: center; gap: 10px; padding: 12px 0 6px; flex-wrap: wrap; }
.fchip { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 52px; height: 44px; padding: 0 12px; border-radius: 999px; border: 1px solid #e0e0e0;
  background: #f5f5f5; cursor: pointer; color: #424242; transition: background 0.12s; }
.fchip:hover { background: #ebebeb; }
.fchip.on { background: #ebf3fc; border-color: #0f6cbd; color: #0f6cbd; }
.fchip-label { font-size: 13px; font-weight: 600; }

.od-body { min-height: 300px; }
.od-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.od-table th { text-align: left; font-weight: 600; color: #424242; padding: 10px 8px; border-bottom: 1px solid #edebe9; white-space: nowrap; user-select: none; }
.od-table th.sortable { cursor: pointer; }
.od-table th.sortable:hover { background: #faf9f8; }
.od-table th .el-icon { vertical-align: -2px; margin-left: 2px; }
.od-table th .dim { color: #a19f9d; }
.od-table td { padding: 6px 8px; border-bottom: 1px solid #f3f2f1; vertical-align: middle; }
.od-table tbody tr { cursor: default; }
.od-table tbody tr:hover { background: #f5f5f5; }
.od-table tbody tr.sel { background: #ebf3fc; }
.c-check { width: 36px; }
.c-icon { width: 44px; }
.c-time { width: 170px; color: #424242; white-space: nowrap; }
.c-user { width: 180px; color: #424242; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; }
.c-size { width: 110px; color: #424242; white-space: nowrap; }
.c-name { position: relative; max-width: 0; }
.fname { display: inline-block; max-width: calc(100% - 80px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #242424; cursor: pointer; vertical-align: middle; }
.fname:hover { color: #0f6cbd; text-decoration: underline; }
.row-actions { display: none; position: absolute; right: 6px; top: 50%; transform: translateY(-50%); gap: 2px; }
tr:hover .row-actions { display: inline-flex; }
.row-actions button { border: none; background: transparent; width: 30px; height: 30px; border-radius: 4px; cursor: pointer; color: #424242; display: inline-flex; align-items: center; justify-content: center; }
.row-actions button:hover { background: #e1dfdd; color: #0f6cbd; }
tr:not(:hover):not(.sel) .c-check :deep(.el-checkbox__input:not(.is-checked)) { opacity: 0.35; }

.od-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px; padding-top: 12px; }
.tile { position: relative; border: 1px solid #edebe9; border-radius: 8px; padding: 10px; cursor: default; background: #fff; transition: box-shadow 0.12s; }
.tile:hover { box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); }
.tile.sel { border-color: #0f6cbd; background: #ebf3fc; }
.tile-check { position: absolute; top: 4px; left: 8px; z-index: 1; }
.tile-art { height: 120px; display: flex; align-items: center; justify-content: center; background: #faf9f8; border-radius: 6px; overflow: hidden; margin-bottom: 8px; }
.tile-art img { width: 100%; height: 100%; object-fit: cover; }
.tile-name { display: block; font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #242424; cursor: pointer; }
.tile-name:hover { color: #0f6cbd; }
.tile-meta { font-size: 12px; color: #616161; margin-top: 2px; }

.od-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 70px 20px; border: 2px dashed #c7e0f4; border-radius: 12px; margin-top: 16px; cursor: pointer; text-align: center; }
.od-empty:hover { background: #f7fbff; }
.od-empty.small { border: none; color: #616161; cursor: default; padding: 50px 0; }
.empty-title { font-size: 18px; font-weight: 600; }
.empty-sub { color: #616161; font-size: 13px; }
.empty-sub.warn { color: #9a6700; }

.drop-mask { position: absolute; inset: 0; background: rgba(15, 108, 189, 0.08); border: 3px dashed #0f6cbd; border-radius: 8px; display: flex; align-items: center; justify-content: center; z-index: 20; pointer-events: none; }
.drop-box { background: #fff; color: #0f6cbd; padding: 24px 36px; border-radius: 12px; font-size: 16px; font-weight: 600; text-align: center; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12); display: flex; flex-direction: column; align-items: center; gap: 8px; }

.up-panel { position: fixed; right: 24px; bottom: 24px; width: 340px; background: #fff; border-radius: 8px; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.22); z-index: 2000; overflow: hidden; }
.up-head { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: #0f6cbd; color: #fff; font-size: 14px; font-weight: 600; }
.up-head button { border: none; background: transparent; color: #fff; cursor: pointer; display: inline-flex; }
.up-list { max-height: 260px; overflow-y: auto; }
.up-item { display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid #f3f2f1; }
.up-main { flex: 1; min-width: 0; }
.up-name { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-bottom: 3px; }
.up-err { font-size: 12px; color: #c50f1f; }
.up-pct { font-size: 12px; color: #616161; width: 34px; text-align: right; }
.ok { color: #107c10; font-size: 18px; }
.bad { color: #c50f1f; font-size: 18px; }

@media (max-width: 768px) {
  .c-user, .c-size { display: none; }
  .od-search { width: 100%; order: 10; }
}
</style>
