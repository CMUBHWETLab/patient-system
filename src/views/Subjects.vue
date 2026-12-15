<template>
  <div class="page-card">
    <!-- 組別切換 -->
    <el-tabs v-model="group" class="tabs">
      <el-tab-pane v-for="g in GROUPS" :key="g" :name="g">
        <template #label>
          {{ g }}
          <el-badge :value="countOf(g)" :hidden="!countOf(g)" type="info" class="tab-badge" />
        </template>
      </el-tab-pane>
    </el-tabs>

    <div class="toolbar">
      <el-input v-model="keyword" placeholder="搜尋編號 / 姓名" clearable :prefix-icon="Search" size="small" style="width: 180px" />
      <el-select v-model="tagFilter" placeholder="依註記篩選" clearable size="small" style="width: 160px">
        <el-option :value="HL" label="黃色標示" />
        <el-option v-for="t in TAGS" :key="t.label" :label="t.label" :value="t.label" />
      </el-select>
      <span class="muted">共 {{ shownRows.length }} 位</span>
      <div class="spacer" />
      <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx,.xls" :on-change="onPickFile">
        <el-button type="success" :icon="Upload" :loading="parsing">匯入 Excel</el-button>
      </el-upload>
      <el-button :icon="Download" :disabled="!rows.length" :loading="downloading" @click="downloadExcel">下載 Excel</el-button>
      <el-button :icon="Link" :disabled="!rows.length" @click="openBulk">批次加入報告</el-button>
      <el-button type="primary" :icon="Plus" @click="openDialog()">新增受試者</el-button>
      <el-button type="danger" plain :icon="Delete" :disabled="!countOf(group)" @click="removeAll">刪除全部</el-button>
    </div>

    <el-table v-loading="loading" :data="shownRows" :row-class-name="({ row }) => (row.highlight ? 'hl-row' : '')" empty-text="這個組別還沒有名單，可以匯入 Excel 或手動新增">
      <el-table-column prop="subject_code" label="受試者編號" width="130" sortable />
      <el-table-column prop="name" label="姓名" min-width="110" />
      <el-table-column prop="age" label="年齡" width="80" align="center" sortable />
      <el-table-column label="註記" min-width="200">
        <template #default="{ row }">
          <el-tag v-for="t in tagList(row.tags)" :key="t.label" :type="t.type" size="small" class="flag">{{ t.label }}</el-tag>
          <el-popover trigger="click" placement="bottom-start" :width="190">
            <template #reference>
              <el-button link size="small" :icon="EditPen" class="tag-edit" title="編輯註記" />
            </template>
            <el-checkbox-group :model-value="row.tags || []" class="tag-checks" @change="(v) => setTags(row, v)">
              <el-checkbox v-for="t in TAGS" :key="t.label" :value="t.label">{{ t.label }}</el-checkbox>
            </el-checkbox-group>
          </el-popover>
        </template>
      </el-table-column>
      <el-table-column prop="note" label="備註" width="120" show-overflow-tooltip />
      <el-table-column label="操作" width="170" fixed="right">
        <template #default="{ row }">
          <el-button link type="warning" @click="toggleHighlight(row)">{{ row.highlight ? '取消標示' : '標示' }}</el-button>
          <el-button link type="primary" @click="openDialog(row)">編輯</el-button>
          <el-button link type="danger" @click="remove(row)">刪除</el-button>
        </template>
      </el-table-column>
      <el-table-column label="報告" width="130" fixed="right">
        <template #default="{ row }">
          <div class="reports">
            <span v-for="(u, i) in reportsOf(row)" :key="i" class="rep-btn">
              <a :href="u" target="_blank" rel="noopener noreferrer" :title="u">報告{{ i + 1 }}</a>
              <button type="button" title="刪除這個報告連結" @click="removeReport(row, i)"><el-icon><Close /></el-icon></button>
            </span>
            <el-button link type="primary" size="small" :icon="Plus" :title="'新增報告連結'" @click="addReport(row)">{{ reportsOf(row).length ? '' : '新增連結' }}</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>
    <p class="muted hint">黃底 = 黃色標示，按「標示」切換</p>

    <!-- 匯入預覽 -->
    <el-dialog v-model="preview.show" title="確認匯入受試者名單" width="min(640px, 96vw)">
      <p class="muted">勾選要匯入的組別。匯入會<b>取代</b>該組別的現有名單；已標的註記、黃色標示、備註和報告連結會依受試者編號保留。</p>
      <el-alert v-if="preview.ignored.length" type="info" :closable="false" show-icon class="mb"
        :title="`這些工作表名稱不是 ${GROUPS.join(' / ')}，不會匯入：${preview.ignored.join('、')}`" />
      <div v-for="g in preview.groups" :key="g.group" class="pv-group">
        <el-checkbox v-model="g.selected" :disabled="!g.rows.length">
          <b>{{ g.group }}</b>　{{ g.rows.length }} 人
          <span class="muted">（工作表：{{ g.sheet }}，目前 {{ countOf(g.group) }} 人）</span>
        </el-checkbox>
        <ul v-if="g.warnings.length" class="warns">
          <li v-for="w in g.warnings" :key="w">
            <el-icon><WarningFilled /></el-icon> {{ w }}
          </li>
        </ul>
      </div>
      <template #footer>
        <el-button @click="preview.show = false">取消</el-button>
        <el-button type="primary" :loading="importing" :disabled="!preview.groups.some((g) => g.selected)" @click="confirmImport">匯入</el-button>
      </template>
    </el-dialog>

    <!-- 批次加入報告連結 -->
    <el-dialog v-model="bulk.show" title="批次加入報告連結" width="min(860px, 96vw)" top="6vh">
      <p class="muted bulk-help">
        一行一個連結，同一行要有<b>受試者編號</b>（或含編號的檔名，例如 活動與睡眠健康報告_PBMLLD001A.pdf）。編號結尾沒有字母 = 報告1、A = 報告2、B = 報告3，貼上的順序不重要。可以直接從 Google 試算表複製「檔名、連結」兩欄貼上，三組可以混在一起。
        已經有的連結會略過，新的連結接在原有報告後面（例如原本有報告1，新加的就是報告2）。
      </p>
      <el-input v-model="bulk.text" type="textarea" :rows="8" class="mono-input"
        placeholder="活動與睡眠健康報告_PBMLLD001.pdf	https://drive.google.com/file/d/…/view&#10;活動與睡眠健康報告_PBMLLD001A.pdf	https://drive.google.com/file/d/…/view&#10;LLD002 https://drive.google.com/file/d/…/view" />
      <details class="bulk-how">
        <summary>怎麼一次取得 Google 雲端硬碟資料夾裡全部檔案的連結？</summary>
        <ol>
          <li>報告檔名要包含受試者編號，例如 <code>活動與睡眠健康報告_PBMLLD001.pdf</code>（報告1）、<code>活動與睡眠健康報告_PBMLLD001A.pdf</code>（報告2）；編號結尾的 A、B… 代表第 2、3 次。</li>
          <li>開一個新的 Google 試算表 →「擴充功能」→「Apps Script」，貼上下面的程式。</li>
          <li>把 <code>資料夾ID</code> 換成報告資料夾網址最後那一串（<code>drive.google.com/drive/folders/</code> 後面），按「執行」並同意授權。</li>
          <li>試算表會列出「檔名、連結」，全選這兩欄複製，貼到上面的框。</li>
        </ol>
        <pre class="code">{{ APPS_SCRIPT }}</pre>
        <el-button size="small" @click="copyScript">複製程式</el-button>
      </details>

      <template v-if="bulkResult.items.length">
        <div class="bulk-sum">
          <el-tag type="success">新增 {{ bulkAdd }} 個連結（{{ bulkResult.plan.size }} 位受試者）</el-tag>
          <el-tag v-if="bulkCount('dup')" type="info">已存在略過 {{ bulkCount('dup') }}</el-tag>
          <el-tag v-if="bulkCount('no-subject')" type="warning">名單沒有這個編號 {{ bulkCount('no-subject') }}</el-tag>
          <el-tag v-if="bulkCount('no-code') + bulkCount('no-url')" type="danger">看不懂 {{ bulkCount('no-code') + bulkCount('no-url') }}</el-tag>
        </div>
        <el-table :data="bulkResult.items" size="small" max-height="260" class="bulk-table">
          <el-table-column prop="no" label="行" width="50" />
          <el-table-column label="受試者" width="150">
            <template #default="{ row: it }">{{ it.subject ? `${it.subject.subject_code} ${it.subject.name}` : it.code || '—' }}</template>
          </el-table-column>
          <el-table-column label="結果" width="180">
            <template #default="{ row: it }"><span :class="'st-' + it.status">{{ it.status === 'add' ? `✓ 新增為報告${it.reportNo}` : STATUS_TEXT[it.status] }}</span></template>
          </el-table-column>
          <el-table-column prop="text" label="內容" show-overflow-tooltip />
        </el-table>
      </template>
      <template #footer>
        <el-button @click="bulk.show = false">取消</el-button>
        <el-button type="primary" :loading="bulk.saving" :disabled="!bulkAdd" @click="saveBulk">加入 {{ bulkAdd }} 個連結</el-button>
      </template>
    </el-dialog>

    <!-- 新增 / 編輯 -->
    <el-dialog v-model="dialog" :title="form.id ? '編輯受試者' : '新增受試者'" width="min(480px, 94vw)">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="組別">
          <el-radio-group v-model="form.group_name">
            <el-radio-button v-for="g in GROUPS" :key="g" :value="g">{{ g }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="受試者編號" prop="subject_code"><el-input v-model="form.subject_code" /></el-form-item>
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="年齡"><el-input-number v-model="form.age" :min="0" :max="130" :precision="0" /></el-form-item>
        <el-form-item label="註記">
          <el-checkbox-group v-model="form.tags">
            <el-checkbox v-for="t in TAGS" :key="t.label" :value="t.label">{{ t.label }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="黃色標示"><el-switch v-model="form.highlight" /></el-form-item>
        <el-form-item label="備註"><el-input v-model="form.note" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">儲存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Close, Delete, Download, EditPen, Link, Plus, Search, Upload } from '@element-plus/icons-vue'
import { api } from '@/api'
import { GROUPS, buildSubjectWorkbook } from '@/lib/subjects'
import { readSubjectExcel } from '@/lib/readSubjectExcel'
import { TAGS, tagList } from '@/lib/tags'
import { fmtDate } from '@/lib/dates'
import { parseReportLines, safeUrl } from '@/lib/reportLinks'
import { saveBlob } from '@/lib/download'

const TABLE = 'subjects'
const HL = '__highlight__' // 篩選選單裡代表「黃色標示」的值
const rows = ref([])
const loading = ref(false)
const group = ref(GROUPS[0])
const keyword = ref('')
const tagFilter = ref('')

const countOf = (g) => rows.value.filter((r) => r.group_name === g).length

/** 下載目前的受試者名單（三組各一個工作表，可修改後再匯入） */
const downloading = ref(false)
async function downloadExcel() {
  downloading.value = true
  try {
    const XLSX = await import('xlsx') // 用到時才下載
    const data = buildSubjectWorkbook(XLSX, rows.value)
    saveBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `受試者名單_${fmtDate(new Date()).replaceAll('-', '')}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}
const codeSort = (a, b) => (a.subject_code || '').localeCompare(b.subject_code || '', undefined, { numeric: true })

const shownRows = computed(() => {
  const k = keyword.value.trim().toUpperCase()
  return rows.value
    .filter(
      (r) =>
        r.group_name === group.value &&
        (!tagFilter.value || (tagFilter.value === HL ? r.highlight : (r.tags || []).includes(tagFilter.value))) &&
        (!k || (r.subject_code || '').toUpperCase().includes(k) || r.name.includes(keyword.value.trim()))
    )
    .sort(codeSort)
})

async function load() {
  loading.value = true
  try { rows.value = await api.list(TABLE) } catch (e) { ElMessage.error(e.message) } finally { loading.value = false }
}

async function setTags(row, tags) {
  const old = row.tags
  row.tags = tags
  try {
    await api.update(TABLE, row.id, { tags })
  } catch (e) {
    row.tags = old
    ElMessage.error(e.message)
  }
}

// ---------- 報告連結（例如 Google 雲端硬碟），只接受 http／https 網址 ----------
const URL_HINT = '請貼上 http:// 或 https:// 開頭的網址'
/** 這位受試者的報告連結（只列出合法網址） */
const reportsOf = (row) => (row.report_urls || []).map(safeUrl).filter(Boolean)
const NO_COLUMN = '資料庫還沒有「報告」欄位，請先在 Supabase 執行 subject_reports.sql'

async function saveReports(row, urls, okText) {
  const old = row.report_urls
  row.report_urls = urls
  try {
    await api.update(TABLE, row.id, { report_urls: urls })
    ElMessage.success(okText)
  } catch (e) {
    row.report_urls = old
    ElMessage.error(/report_urls/.test(e.message) ? NO_COLUMN : e.message)
  }
}

async function addReport(row) {
  let value
  try {
    ;({ value } = await ElMessageBox.prompt(`貼上 ${row.subject_code || ''} ${row.name} 的報告連結（例如 Google 雲端硬碟的分享連結）`, `新增報告${reportsOf(row).length + 1}`, {
      inputPlaceholder: 'https://drive.google.com/…',
      inputValidator: (v) => !!safeUrl(v) || URL_HINT,
      confirmButtonText: '新增',
      cancelButtonText: '取消'
    }))
  } catch { return }
  await saveReports(row, [...reportsOf(row), safeUrl(value)], `已新增報告${reportsOf(row).length + 1}`)
}

async function removeReport(row, i) {
  try {
    await ElMessageBox.confirm(`確定刪除 ${row.subject_code || ''} ${row.name} 的「報告${i + 1}」連結？（Google 雲端硬碟上的檔案不會被刪除）`, '刪除報告連結', {
      type: 'warning', confirmButtonText: '刪除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger'
    })
  } catch { return }
  await saveReports(row, reportsOf(row).filter((_, j) => j !== i), '已刪除報告連結')
}

// ---------- 批次加入報告連結 ----------
const bulk = reactive({ show: false, text: '', saving: false })
const bulkResult = computed(() => parseReportLines(bulk.text, rows.value))
const bulkAdd = computed(() => [...bulkResult.value.plan.values()].reduce((n, p) => n + p.add.length, 0))
const bulkCount = (st) => bulkResult.value.items.filter((i) => i.status === st).length
const STATUS_TEXT = { add: '✓ 新增', dup: '已經有這個連結', 'no-subject': '名單裡沒有這個編號', 'no-code': '找不到受試者編號', 'no-url': '找不到網址' }
function openBulk() {
  bulk.text = ''
  bulk.show = true
}
async function saveBulk() {
  bulk.saving = true
  let done = 0
  try {
    for (const { subject, add } of bulkResult.value.plan.values()) {
      const urls = [...reportsOf(subject), ...add]
      await api.update(TABLE, subject.id, { report_urls: urls })
      subject.report_urls = urls
      done += add.length
    }
    ElMessage.success(`已加入 ${done} 個報告連結`)
    bulk.show = false
  } catch (e) {
    ElMessage.error(`加入失敗（已完成 ${done} 個）：${/report_urls/.test(e.message) ? NO_COLUMN : e.message}`)
    load()
  } finally {
    bulk.saving = false
  }
}
const APPS_SCRIPT = `function listReports() {
  const folder = DriveApp.getFolderById('資料夾ID')
  const sheet = SpreadsheetApp.getActiveSheet()
  const rows = [['檔名', '連結']]
  const walk = (f) => {
    const files = f.getFiles()
    while (files.hasNext()) { const x = files.next(); rows.push([x.getName(), x.getUrl()]) }
    const subs = f.getFolders()
    while (subs.hasNext()) walk(subs.next())
  }
  walk(folder)
  rows.splice(1, rows.length, ...rows.slice(1).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })))
  sheet.clear()
  sheet.getRange(1, 1, rows.length, 2).setValues(rows)
}`
async function copyScript() {
  try { await navigator.clipboard.writeText(APPS_SCRIPT); ElMessage.success('已複製') } catch { ElMessage.error('複製失敗，請手動選取') }
}

async function toggleHighlight(row) {
  row.highlight = !row.highlight
  try {
    await api.update(TABLE, row.id, { highlight: row.highlight })
  } catch (e) {
    row.highlight = !row.highlight
    ElMessage.error(e.message)
  }
}

/** 刪除目前組別的全部受試者 */
async function removeAll() {
  const g = group.value
  const n = countOf(g)
  try {
    await ElMessageBox.confirm(`確定刪除 ${g} 組全部受試者（共 ${n} 位）？此動作無法復原。`, '刪除全部', {
      type: 'warning', confirmButtonText: `刪除 ${n} 位`, confirmButtonClass: 'el-button--danger'
    })
  } catch { return }
  try {
    await api.removeWhere(TABLE, { group_name: g })
    ElMessage.success(`已刪除 ${g} 組 ${n} 位`)
    load()
  } catch (e) {
    ElMessage.error(e.message)
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(`確定刪除受試者「${row.subject_code || ''} ${row.name}」？`, '刪除受試者', { type: 'warning' })
  } catch { return }
  try { await api.remove(TABLE, row.id); ElMessage.success('已刪除'); load() } catch (e) { ElMessage.error(e.message) }
}

// ---------- 匯入 Excel ----------
const parsing = ref(false)
const importing = ref(false)
const preview = reactive({ show: false, groups: [], ignored: [] })

async function onPickFile(uploadFile) {
  const file = uploadFile.raw
  if (!file) return
  parsing.value = true
  try {
    const res = await readSubjectExcel(file)
    if (!res.groups.length) {
      ElMessage.error(`找不到名稱為 ${GROUPS.join(' / ')} 的工作表`)
      return
    }
    preview.groups = res.groups.map((g) => ({ ...g, selected: g.rows.length > 0 }))
    preview.ignored = res.ignored
    preview.show = true
  } catch (e) {
    ElMessage.error('Excel 讀取失敗：' + e.message)
  } finally {
    parsing.value = false
  }
}

async function confirmImport() {
  importing.value = true
  const done = []
  try {
    for (const g of preview.groups.filter((x) => x.selected)) {
      const n = await api.importSubjects(g.group, g.rows)
      done.push(`${g.group} ${n} 人`)
    }
    ElMessage.success('已匯入：' + done.join('、'))
    preview.show = false
    if (done.length) group.value = preview.groups.find((x) => x.selected).group
    await load()
  } catch (e) {
    ElMessage.error(`匯入失敗${done.length ? `（已完成：${done.join('、')}）` : ''}：${e.message}`)
    load()
  } finally {
    importing.value = false
  }
}

// ---------- 新增 / 編輯 ----------
const dialog = ref(false)
const saving = ref(false)
const formRef = ref()
const empty = () => ({ id: null, group_name: group.value, subject_code: '', name: '', age: null, tags: [], highlight: false, note: '', report_urls: [] })
const form = ref(empty())
const rules = {
  subject_code: [{ required: true, message: '請輸入受試者編號', trigger: 'blur' }],
  name: [{ required: true, message: '請輸入姓名', trigger: 'blur' }]
}

function openDialog(row) {
  form.value = row ? { ...row, tags: [...(row.tags || [])] } : empty()
  dialog.value = true
  formRef.value?.clearValidate()
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  const { id, created_at, ...data } = form.value
  data.subject_code = data.subject_code.trim().toUpperCase()
  data.name = data.name.trim()
  try {
    if (id) await api.update(TABLE, id, data)
    else await api.create(TABLE, data)
    ElMessage.success('已儲存')
    dialog.value = false
    group.value = data.group_name
    load()
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.tabs :deep(.el-tabs__item) { font-size: 16px; }
.tab-badge { margin-left: 6px; vertical-align: 1px; }
.muted { color: #898781; font-size: 13px; }
.mb { margin-bottom: 12px; }
.flag { margin: 2px 4px 2px 0; }
.tag-edit { vertical-align: middle; }
.tag-checks { display: flex; flex-direction: column; align-items: flex-start; }
:deep(.hl-row) td.el-table__cell { background: #fff3b0 !important; }
.hint { margin: 8px 0 0; }
.bulk-help { margin: 0 0 10px; line-height: 1.7; }
.mono-input :deep(textarea) { font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; }
.bulk-how { margin: 10px 0; font-size: 13px; color: #606266; }
.bulk-how summary { cursor: pointer; color: #409eff; }
.bulk-how ol { margin: 8px 0; padding-left: 20px; line-height: 1.8; }
.bulk-how code { background: #f4f4f5; padding: 0 4px; border-radius: 3px; }
.code { background: #f7f8fa; border: 1px solid #ebeef5; border-radius: 6px; padding: 10px 12px; font-size: 12px; overflow-x: auto; margin: 6px 0 8px; }
.bulk-sum { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0 8px; }
.st-add { color: #67c23a; font-weight: 600; }
.st-dup { color: #909399; }
.st-no-subject { color: #e6a23c; }
.st-no-code, .st-no-url { color: #f56c6c; }
.reports { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 2px 0; }
.rep-btn { display: inline-flex; align-items: center; border: 1px solid #a0cfff; background: #ecf5ff; border-radius: 4px; font-size: 12px; overflow: hidden; }
.rep-btn a { color: #409eff; text-decoration: none; padding: 2px 6px 2px 8px; }
.rep-btn a:hover { background: #d9ecff; }
.rep-btn button { border: none; border-left: 1px solid #a0cfff; background: transparent; color: #909399; cursor: pointer; padding: 3px 4px; display: inline-flex; }
.rep-btn button:hover { background: #fef0f0; color: #f56c6c; }
.pv-group { padding: 10px 0; border-bottom: 1px solid #ebeef5; }
.pv-group:last-of-type { border-bottom: none; }
.warns { margin: 6px 0 0 24px; padding: 0; list-style: none; color: #b88230; font-size: 13px; }
.warns li { display: flex; align-items: center; gap: 4px; }
</style>
