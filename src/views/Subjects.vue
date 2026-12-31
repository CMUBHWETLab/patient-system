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

    <!-- 下載原始表單、下載患者清單：開啟自己設定的 Google 雲端連結（放在「刪除全部」正上方） -->
    <div class="form-row">
      <el-button-group v-for="l in LINKS" :key="l.key">
        <el-button :icon="Link" :title="linkUrls[l.key] || '還沒有設定連結，按下去貼上 Google 雲端連結'" @click="openLink(l)">{{ l.label }}</el-button>
        <el-button :icon="EditPen" :title="`設定／更改「${l.label}」的 Google 雲端連結`" @click="editLink(l)" />
      </el-button-group>
    </div>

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
      <el-button type="primary" :icon="Plus" @click="openDialog()">新增受試者</el-button>
      <el-button type="danger" plain :icon="Delete" :disabled="!countOf(group)" @click="removeAll">刪除全部</el-button>
    </div>

    <el-table v-loading="loading" :data="shownRows" :row-class-name="({ row }) => (row.highlight ? 'hl-row' : '')" empty-text="這個組別還沒有名單，可以匯入 Excel 或手動新增">
      <el-table-column prop="subject_code" label="受試者編號" width="125" sortable />
      <el-table-column prop="name" label="姓名" min-width="80" />
      <el-table-column prop="age" label="年齡" width="85" align="center" sortable />
      <el-table-column label="註記" min-width="150">
        <template #default="{ row }">
          <el-tag v-for="t in tagList(row.tags)" :key="t.label" :type="t.type" size="small" class="flag">{{ t.label }}</el-tag>
          <el-popover trigger="click" placement="bottom-start" :width="230">
            <template #reference>
              <el-button link size="small" :icon="EditPen" class="tag-edit" title="編輯註記" />
            </template>
            <el-checkbox-group :model-value="row.tags || []" class="tag-checks" @change="(v) => setTags(row, v)">
              <el-checkbox v-for="t in tagOptions(row.tags)" :key="t" :value="t">{{ t }}</el-checkbox>
            </el-checkbox-group>
          </el-popover>
        </template>
      </el-table-column>
      <el-table-column label="備註" min-width="200">
        <template #default="{ row }"><div class="note">{{ row.note }}</div></template>
      </el-table-column>
      <el-table-column label="操作" width="190">
        <template #default="{ row }">
          <el-button link type="warning" @click="toggleHighlight(row)">{{ row.highlight ? '取消標示' : '標示' }}</el-button>
          <el-button link type="primary" @click="openDialog(row)">編輯</el-button>
          <el-button link type="danger" @click="remove(row)">刪除</el-button>
        </template>
      </el-table-column>
      <el-table-column label="報告" width="115">
        <template #default="{ row }">
          <div class="reports">
            <div v-for="(u, i) in reportsOf(row)" :key="i" class="rep-line">
              <span class="rep-btn">
                <a :href="u" target="_blank" rel="noopener noreferrer" :title="u">報告{{ i + 1 }}</a>
                <button type="button" title="刪除這個報告連結" @click="removeReport(row, i)"><el-icon><Close /></el-icon></button>
              </span>
              <button v-if="i === reportsOf(row).length - 1" type="button" class="rep-add" title="新增報告連結" @click="addReport(row)"><el-icon><Plus /></el-icon></button>
            </div>
            <el-button v-if="!reportsOf(row).length" link type="primary" size="small" :icon="Plus" @click="addReport(row)">新增連結</el-button>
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

    <!-- 新增 / 編輯 -->
    <el-dialog v-model="dialog" :title="form.id ? '編輯受試者' : '新增受試者'" width="min(480px, 94vw)">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px" @submit.prevent @keydown.enter="onEnter">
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
            <el-checkbox v-for="t in tagOptions(form.tags)" :key="t" :value="t">{{ t }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="黃色標示"><el-switch v-model="form.highlight" /></el-form-item>
        <el-form-item label="備註"><el-input v-model="form.note" type="textarea" :autosize="{ minRows: 2, maxRows: 8 }" placeholder="按 Enter 儲存，Shift + Enter 換行" /></el-form-item>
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
import { TAGS, tagList, tagOptions } from '@/lib/tags'
import { fmtDate } from '@/lib/dates'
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
function safeUrl(v) {
  const t = String(v || '').trim()
  if (!t) return ''
  try {
    const u = new URL(t)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch {
    return ''
  }
}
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

// ---------- 下載原始表單、下載患者清單（Google 雲端連結存在資料庫 app_settings，每台電腦都一樣） ----------
const LINKS = [
  { key: 'subject_form_url', label: '下載原始表單' },
  { key: 'patient_list_url', label: '下載患者清單' }
]
const linkUrls = ref({})

async function loadFormUrl() {
  const urls = {}
  for (const l of LINKS) {
    try {
      urls[l.key] = safeUrl(await api.getSetting(l.key))
    } catch {
      urls[l.key] = '' // 還沒建立 app_settings 資料表：按按鈕時再提示
    }
  }
  linkUrls.value = urls
}

async function editLink(l) {
  const name = l.label.replace(/^下載/, '')
  let value
  try {
    ;({ value } = await ElMessageBox.prompt(`貼上${name}的 Google 雲端連結（例如共用的 Excel 或 Google 試算表）。清空後按儲存＝移除連結。`, `設定${name}連結`, {
      inputValue: linkUrls.value[l.key] || '',
      inputPlaceholder: 'https://drive.google.com/…',
      inputValidator: (v) => !String(v || '').trim() || !!safeUrl(v) || URL_HINT,
      confirmButtonText: '儲存',
      cancelButtonText: '取消'
    }))
  } catch { return false }
  const url = safeUrl(value)
  try {
    await api.setSetting(l.key, url)
    linkUrls.value = { ...linkUrls.value, [l.key]: url }
    ElMessage.success(url ? `已儲存${name}連結` : `已移除${name}連結`)
    return !!url
  } catch (e) {
    ElMessage.error(e.message)
    return false
  }
}

/** 有連結就在新分頁開啟；還沒設定就先請使用者貼上連結（儲存後再按一次開啟，避免新分頁被瀏覽器擋掉） */
function openLink(l) {
  const url = linkUrls.value[l.key]
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
  else editLink(l)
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

/** Enter = 儲存；Shift + Enter 在備註換行；中文輸入法選字時的 Enter 不算 */
function onEnter(e) {
  if (e.isComposing || e.keyCode === 229 || e.shiftKey) return
  e.preventDefault()
  if (!saving.value) submit()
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

onMounted(() => { load(); loadFormUrl() })
</script>

<style scoped>
.tabs :deep(.el-tabs__item) { font-size: 16px; }
.tab-badge { margin-left: 6px; vertical-align: 1px; }
.muted { color: var(--c-text-light); font-size: 13px; }
.mb { margin-bottom: 12px; }
.flag { margin: 2px 4px 2px 0; }
.tag-edit { vertical-align: middle; }
.tag-checks { display: flex; flex-direction: column; align-items: flex-start; }
/* 黃色標示列：整列（含儲存格之間的縫隙）都設成黃色，滑過時也一樣，在 125%／150% 縮放的螢幕上才不會出現線條 */
:deep(.el-table__body tr.hl-row) { --el-table-tr-bg-color: #fff3b0; --el-table-row-hover-bg-color: #fff3b0; background-color: #fff3b0; }
:deep(.el-table__body tr.hl-row > td.el-table__cell) { background-color: #fff3b0 !important; }
/* 滑鼠滑過時顏色直接切換，不要 0.25 秒的漸變（漸變途中在部分螢幕上會短暫閃出線條） */
:deep(.el-table__body td.el-table__cell) { transition: none; }
.hint { margin: 8px 0 0; }
.form-row { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
.form-row .el-button-group { margin-left: 0; }
.note { white-space: pre-wrap; word-break: break-word; line-height: 1.5; }
.reports { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 2px 0; }
.rep-btn { display: inline-flex; align-items: center; border: 1px solid #bbcaf3; background: var(--c-accent-soft); border-radius: 4px; font-size: 12px; overflow: hidden; }
.rep-btn a { color: var(--c-accent); text-decoration: none; padding: 2px 6px 2px 8px; }
.rep-btn a:hover { background: #d2dcf7; }
.rep-btn button { border: none; border-left: 1px solid #bbcaf3; background: transparent; color: #909399; cursor: pointer; padding: 3px 4px; display: inline-flex; }
.rep-btn button:hover { background: #fef0f0; color: var(--c-danger); }
.rep-line { display: inline-flex; align-items: center; gap: 4px; }
.rep-add { border: none; background: transparent; color: var(--c-accent); cursor: pointer; padding: 2px; display: inline-flex; border-radius: 4px; opacity: 0; transition: opacity 0.12s; }
.rep-add:hover { background: var(--c-accent-soft); }
:deep(.el-table__row:hover) .rep-add, .rep-add:focus-visible { opacity: 1; }
.pv-group { padding: 10px 0; border-bottom: 1px solid #ebeef5; }
.pv-group:last-of-type { border-bottom: none; }
.warns { margin: 6px 0 0 24px; padding: 0; list-style: none; color: #b88230; font-size: 13px; }
.warns li { display: flex; align-items: center; gap: 4px; }
</style>
