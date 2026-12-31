<template>
  <div class="page-card">
    <!-- 時鐘與日期 -->
    <div class="clock-bar">
      <div class="clock">
        <span class="date">{{ isoToRoc(nowDate) }}（{{ weekdayOf(nowDate) }}）</span>
        <span class="time num">{{ nowTime }}</span>
        <el-tag effect="light">目前時段：{{ nowSession }}</el-tag>
      </div>
      <div class="viewing">
        <span class="muted">檢視日期</span>
        <el-date-picker v-model="date" type="date" value-format="YYYY-MM-DD" :clearable="false" style="width: 150px" @change="onPickDate" />
        <el-button v-if="!follow" type="primary" plain :icon="Clock" @click="backToNow">回到目前名單</el-button>
        <el-tag v-else type="success" effect="plain">自動顯示目前名單</el-tag>
      </div>
    </div>
    <div class="list-dates">
      <template v-if="listDates.length">
        <span class="muted">有名單的日期：</span>
        <el-check-tag v-for="d in listDates" :key="d" :checked="d === date" class="date-chip" @change="pickListDate(d)">
          {{ isoToRoc(d) }}（{{ weekdayOf(d).replace('星期', '') }}）
        </el-check-tag>
      </template>
      <span v-else class="muted">目前沒有名單。</span>
    </div>

    <!-- 時段切換 -->
    <el-tabs v-model="session" class="tabs" @tab-change="onPickSession">
      <el-tab-pane v-for="s in tabs" :key="s" :name="s">
        <template #label>
          {{ s }}
          <el-badge :value="countOf(s)" :hidden="!countOf(s)" type="info" class="tab-badge" />
        </template>
      </el-tab-pane>
    </el-tabs>

    <div v-if="metaLine" class="meta muted">{{ metaLine }}</div>

    <div class="toolbar">
      <el-radio-group v-model="statusFilter" size="small">
        <el-radio-button value="">全部 {{ sessionRows.length }}</el-radio-button>
        <el-radio-button v-for="s in STATUSES" :key="s" :value="s">{{ s }} {{ sessionRows.filter((r) => r.status === s).length }}</el-radio-button>
      </el-radio-group>
      <el-input v-model="keyword" placeholder="搜尋姓名 / 病歷號" clearable :prefix-icon="Search" size="small" style="width: 180px" />
      <el-select v-model="tagFilter" placeholder="依註記篩選" clearable size="small" style="width: 160px">
        <el-option :value="HL" label="黃色標示" />
        <el-option v-for="t in TAGS" :key="t.label" :label="t.label" :value="t.label" />
      </el-select>
      <div class="spacer" />
      <el-upload :auto-upload="false" :show-file-list="false" accept=".pdf,application/pdf" :on-change="onPickFile">
        <el-button type="success" :icon="Upload" :loading="parsing">上傳掛號名單</el-button>
      </el-upload>
      <el-dropdown trigger="click" :disabled="!scheduleFiles.length" @command="downloadFile">
        <el-button :icon="Download" :loading="downloading" :disabled="!scheduleFiles.length">
          下載掛號名單<el-icon class="el-icon--right"><ArrowDown /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item v-for="f in scheduleFiles" :key="f.id" :command="f">
              {{ f.session }}{{ f.room ? `（診間 ${f.room}）` : '' }}｜{{ f.file_name }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <!-- 下載當前資料：這一天全部時段（含備註、註記、狀態），名單每週一、四 18:00 會被清除，可先存一份 -->
      <el-button :icon="Download" :loading="exporting" :disabled="!visits.length" title="下載這一天全部時段的名單（含備註、註記、狀態）為 Excel" @click="exportCurrent">下載當前資料</el-button>
      <!-- 列印：用瀏覽器（Chrome）新分頁開啟這個時段的原始掛號名單，再按列印 -->
      <el-button v-if="sessionFiles.length <= 1" :icon="Printer" :disabled="!sessionFiles.length" @click="printFile(sessionFiles[0])">列印</el-button>
      <el-dropdown v-else trigger="click" @command="printFile">
        <el-button :icon="Printer">列印<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item v-for="f in sessionFiles" :key="f.id" :command="f">{{ f.room ? `診間 ${f.room}` : f.session }}｜{{ f.file_name }}</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button type="primary" :icon="Plus" @click="openDialog()">新增患者</el-button>
      <el-button type="danger" plain :icon="Delete" :disabled="!sessionRows.length" @click="removeAll">刪除全部</el-button>
    </div>

    <el-table v-loading="loading" :data="shownRows" :row-class-name="({ row }) => (row.highlight ? 'hl-row' : '')" empty-text="這個時段還沒有名單，可以上傳掛號名單或手動新增">
      <el-table-column prop="clinic_no" label="診號" width="60" align="center" />
      <el-table-column label="姓名" min-width="100">
        <template #default="{ row }">
          <span v-if="row.name">{{ row.name }}</span>
          <span v-else class="muted">（未報到）</span>
          <el-tooltip v-for="s in subjectsOf(row)" :key="s.id" :content="`受試者 ${s.group_name}（依姓名與年齡比對）`" placement="top">
            <el-tag size="small" type="success" effect="plain" class="ml">{{ s.subject_code || s.group_name }}</el-tag>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column prop="gender" label="性別" width="56" align="center" />
      <el-table-column label="年齡" width="60" align="center">
        <template #default="{ row }">{{ row.age ?? '' }}</template>
      </el-table-column>
      <el-table-column prop="chart_no" label="病歷號碼" width="100" />
      <el-table-column label="註記" min-width="130">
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
      <el-table-column label="狀態" width="120">
        <template #default="{ row }">
          <el-select :model-value="row.status" size="small" class="status-select" :class="'st-' + row.status" @change="(v) => setStatus(row, v)">
            <el-option v-for="s in STATUSES" :key="s" :label="s" :value="s" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="備註" min-width="160">
        <template #default="{ row }">
          <div class="note">{{ noteText(row) }}</div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="warning" @click="toggleHighlight(row)">{{ row.highlight ? '取消標示' : '標示' }}</el-button>
          <el-button link type="primary" @click="openDialog(row)">編輯</el-button>
          <el-button link type="danger" @click="remove(row)">刪除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 上傳 PDF 預覽 -->
    <el-dialog v-model="preview.show" title="確認匯入掛號名單" width="min(720px, 96vw)">
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="看診日期">
          <el-date-picker v-model="preview.date" type="date" value-format="YYYY-MM-DD" :clearable="false" size="small" style="width: 140px" />
        </el-descriptions-item>
        <el-descriptions-item label="時段">
          <el-select v-model="preview.session" size="small" style="width: 100px">
            <el-option v-for="s in SESSIONS" :key="s" :label="s" :value="s" />
          </el-select>
        </el-descriptions-item>
        <el-descriptions-item label="診間">{{ preview.room || '—' }}</el-descriptions-item>
        <el-descriptions-item label="醫師">{{ preview.doctor || '—' }}</el-descriptions-item>
        <el-descriptions-item label="科別">{{ preview.department || '—' }}</el-descriptions-item>
        <el-descriptions-item label="列印日期">{{ preview.printedAt || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-alert v-if="!preview.detected" type="warning" :closable="false" show-icon class="mt"
        title="掛號名單裡找不到看診日期或時段，請確認上方的日期和時段是否正確。" />
      <el-alert v-else-if="preview.date !== todayStr()" type="info" :closable="false" show-icon class="mt"
        :title="`這份名單是 ${isoToRoc(preview.date)}（不是今天），匯入後會切換到那一天。`" />
      <p class="muted mt">
        共 {{ preview.rows.length }} 筆。會取代 {{ isoToRoc(preview.date) }} {{ preview.session }}
        {{ preview.room ? `診間 ${preview.room} ` : '' }}的現有名單；已改過的報到狀態、註記和備註會依病歷號保留。
      </p>
      <el-table :data="preview.rows" size="small" max-height="300" :row-class-name="({ row }) => (row.highlight ? 'hl-row' : '')">
        <el-table-column prop="clinic_no" label="診號" width="60" />
        <el-table-column label="姓名" width="110">
          <template #default="{ row }">{{ row.name || '（未報到）' }}</template>
        </el-table-column>
        <el-table-column prop="gender" label="性別" width="56" />
        <el-table-column label="年齡" width="60">
          <template #default="{ row }">{{ row.age ?? '' }}</template>
        </el-table-column>
        <el-table-column prop="chart_no" label="病歷號碼" width="100" />
      </el-table>
      <template #footer>
        <el-button @click="preview.show = false">取消</el-button>
        <el-button type="primary" :loading="importing" :disabled="!preview.rows.length" @click="confirmImport">匯入</el-button>
      </template>
    </el-dialog>

    <!-- 新增 / 編輯 -->
    <el-dialog v-model="dialog" :title="form.id ? '編輯患者' : `新增患者（${isoToRoc(date)}）`" width="min(520px, 94vw)">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="時段" prop="session">
          <el-radio-group v-model="form.session">
            <el-radio-button v-for="s in SESSIONS" :key="s" :value="s">{{ s }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="診號"><el-input-number v-model="form.clinic_no" :min="1" :precision="0" /></el-form-item>
        <el-form-item label="病歷號碼">
          <el-autocomplete v-model="form.chart_no" :fetch-suggestions="suggestPatients" placeholder="輸入病歷號或姓名可帶入既有患者" style="width: 100%" @select="pickPatient">
            <template #default="{ item }">{{ item.chart_no }}　{{ item.name }}</template>
          </el-autocomplete>
        </el-form-item>
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="性別">
          <el-radio-group v-model="form.gender">
            <el-radio value="男">男</el-radio>
            <el-radio value="女">女</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="年齡"><el-input-number v-model="form.age" :min="0" :max="130" :precision="0" /></el-form-item>
        <el-form-item label="註記">
          <el-checkbox-group v-model="form.tags">
            <el-checkbox v-for="t in tagOptions(form.tags)" :key="t" :value="t">{{ t }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="黃色標示"><el-switch v-model="form.highlight" /></el-form-item>
        <el-form-item label="狀態">
          <el-select v-model="form.status" style="width: 140px">
            <el-option v-for="s in STATUSES" :key="s" :label="s" :value="s" />
          </el-select>
        </el-form-item>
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
import { computed, markRaw, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, Clock, Delete, Download, EditPen, Plus, Printer, Search, Upload } from '@element-plus/icons-vue'
import { api } from '@/api'
import { SESSIONS, fmtDate, isoToRoc, pad2, sessionOf, todayStr, weekdayOf } from '@/lib/dates'
import { TAGS, tagList, tagOptions } from '@/lib/tags'
import { indexSubjectsByName, matchSubjects } from '@/lib/subjects'
import { readSchedulePdf } from '@/lib/readSchedulePdf'
import { saveBlob } from '@/lib/download'
import { purgeVersion } from '@/lib/purge'

const STATUSES = ['預約', '已報到', '已看診', '未報到']
const HL = '__highlight__' // 篩選選單裡代表「黃色標示」的值

// ---------- 時鐘：每秒更新，跨時段 / 跨日時自動切換 ----------
const now = ref(new Date())
const nowDate = computed(() => fmtDate(now.value))
const nowTime = computed(() => [now.value.getHours(), now.value.getMinutes(), now.value.getSeconds()].map(pad2).join(':'))
const nowSession = computed(() => sessionOf(now.value))

const follow = ref(true) // true = 自動顯示目前的名單（日期與時段自動選）
const date = ref(nowDate.value)
const session = ref('上午')
const listDates = ref([]) // 目前有名單的日期（名單保留到看診日之後的週一／週四 18:00 自動清除）

const visits = ref([])
const patients = ref([])
const loading = ref(false)
const keyword = ref('')
const statusFilter = ref('')
const tagFilter = ref('')

const patientByChart = computed(() => new Map(patients.value.filter((p) => p.chart_no).map((p) => [p.chart_no, p])))

/** 60 歲以上（含）的患者自動黃色標示（匯入掛號名單、新增患者時） */
const SENIOR_AGE = 60
const isSenior = (age) => age !== null && age !== '' && Number(age) >= SENIOR_AGE

// 受試者比對：姓名相同、年齡差 1 歲以內
const subjects = ref([])
const subjectIndex = computed(() => indexSubjectsByName(subjects.value))
const subjectsOf = (row) => (row.name ? matchSubjects(subjectIndex.value, row.name, row.age) : [])

// 門診患者備註：依姓名（再用性別、年齡排除同名）自動帶到備註欄；只顯示、不寫進這次看診，所以自動清除不影響
const outNotes = ref([])
const normName = (n) => String(n || '').replace(/\s+/g, '')
const outNoteIndex = computed(() => {
  const map = new Map()
  for (const n of outNotes.value) {
    if (!n.name || !String(n.note || '').trim()) continue
    const k = normName(n.name)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(n)
  }
  return map
})
/** 備註欄顯示：門診患者備註＋這次看診的備註；內容相同（或已包含）的只顯示一次 */
function noteText(row) {
  const own = String(row.note || '').trim()
  const linked = [...new Set(linkedNotesOf(row).map((n) => n.note.trim()))].filter((t) => !own.includes(t))
  return [...linked, own].filter(Boolean).join('\n')
}
const YEAR_MS = 365.25 * 24 * 3600 * 1000
function linkedNotesOf(row) {
  if (!row.name) return []
  return (outNoteIndex.value.get(normName(row.name)) || []).filter((n) => {
    if (n.gender && row.gender && n.gender !== row.gender) return false
    if (n.age == null || row.age == null) return true
    // 備註裡的年齡是建立當時的年齡：加上經過的年數再比，誤差 1 歲內算同一人
    const years = n.created_at && row.visit_date ? (new Date(row.visit_date) - new Date(n.created_at)) / YEAR_MS : 0
    return Math.abs(row.age - (n.age + Math.max(0, years))) <= 1.5
  })
}

/** 註記只屬於這次看診 */
async function setTags(row, tags) {
  const old = row.tags
  row.tags = tags
  try {
    await api.update('visits', row.id, { tags })
  } catch (e) {
    row.tags = old
    ElMessage.error(e.message)
  }
}

const countOf = (s) => visits.value.filter((v) => v.session === s).length
// 晚上有名單（或現在是晚上）才顯示晚上分頁
const tabs = computed(() => (countOf('晚上') || session.value === '晚上' ? SESSIONS : ['上午', '下午']))

/** 自動模式要顯示的日期：今天有名單看今天；否則看最近的未來日期；再否則看最近一個有名單的日期 */
function autoDate() {
  const d = listDates.value
  const t = nowDate.value
  if (!d.length || d.includes(t)) return t
  return d.find((x) => x > t) || d[d.length - 1]
}

/** 自動模式要顯示的時段：目前時段有名單就看目前時段，否則看有名單的時段 */
function autoSession() {
  const s = nowSession.value
  if (countOf(s)) return s
  const later = SESSIONS.slice(SESSIONS.indexOf(s)).find((x) => countOf(x))
  return later || SESSIONS.find((x) => countOf(x)) || (s === '晚上' ? '下午' : s)
}

/** 重新取得有名單的日期，並自動選日期與時段 */
async function applyAuto() {
  listDates.value = await api.listVisitDates().catch(() => [])
  date.value = autoDate()
  await load()
  session.value = autoSession()
}

let timer
function tick() {
  const prevDate = nowDate.value
  const prevSession = nowSession.value
  now.value = new Date()
  if (!follow.value) return
  if (nowDate.value !== prevDate) applyAuto()
  else if (nowSession.value !== prevSession) session.value = autoSession()
}

function onPickDate() {
  follow.value = false
  load()
}
function pickListDate(d) {
  date.value = d
  onPickDate()
}
function onPickSession() {
  follow.value = false
}
async function backToNow() {
  follow.value = true
  await applyAuto()
}

// 週一／週四 18:00 自動清除名單後，重新整理畫面
watch(purgeVersion, () => (follow.value ? applyAuto() : api.listVisitDates().then((d) => { listDates.value = d; load() })))

// ---------- 資料 ----------
const sessionRows = computed(() => visits.value.filter((v) => v.session === session.value))
const shownRows = computed(() => {
  const k = keyword.value.trim()
  return sessionRows.value.filter(
    (r) =>
      (!statusFilter.value || r.status === statusFilter.value) &&
      (!tagFilter.value || (tagFilter.value === HL ? r.highlight : (r.tags || []).includes(tagFilter.value))) &&
      (!k || (r.name || '').includes(k) || (r.chart_no || '').includes(k))
  )
})
/** 下載當前資料：檢視日期的全部時段，依時段、診號排序 */
const exporting = ref(false)
async function exportCurrent() {
  exporting.value = true
  try {
    const XLSX = await import('xlsx') // 用到時才下載
    const rows = [...visits.value].sort((a, b) => SESSIONS.indexOf(a.session) - SESSIONS.indexOf(b.session) || (a.clinic_no || 9999) - (b.clinic_no || 9999))
    const aoa = [
      ['看診日期', '時段', '診間', '醫師', '診號', '姓名', '性別', '年齡', '病歷號碼', '受試者', '註記', '黃色標示', '狀態', '門診患者備註', '備註'],
      ...rows.map((r) => [
        r.visit_date ? r.visit_date.replaceAll('-', '/') : '',
        r.session || '',
        r.room || '',
        r.doctor || '',
        r.clinic_no ?? '',
        r.name || '',
        r.gender || '',
        r.age ?? '',
        r.chart_no || '',
        subjectsOf(r).map((s) => s.subject_code || s.group_name).join('、'),
        tagList(r.tags).map((t) => t.label).join('、'),
        r.highlight ? '是' : '',
        r.status || '',
        linkedNotesOf(r).map((n) => n.note).join('\n'),
        r.note || ''
      ])
    ]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [12, 6, 8, 10, 6, 10, 6, 6, 12, 14, 30, 8, 8, 40, 50].map((wch) => ({ wch }))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, '門診名單')
    const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    saveBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `門診名單_${date.value.replaceAll('-', '')}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    exporting.value = false
  }
}

const metaLine = computed(() => {
  const r = sessionRows.value.find((x) => x.room || x.doctor || x.department)
  if (!r) return ''
  return [r.room && `診間 ${r.room}`, r.doctor && `醫師 ${r.doctor}`, r.department && `科別 ${r.department}`].filter(Boolean).join('　｜　')
})

async function load() {
  loading.value = true
  try {
    ;[visits.value, patients.value, subjects.value, outNotes.value, scheduleFiles.value] = await Promise.all([
      api.listVisits(date.value),
      api.list('patients'),
      api.list('subjects').catch(() => []), // 尚未建立受試者資料表時不影響門診名單
      api.list('outpatient_notes').catch(() => []), // 尚未建立門診患者備註資料表時不影響門診名單
      api.listScheduleFiles(date.value).catch(() => [])
    ])
  } catch (e) {
    ElMessage.error('讀取名單失敗：' + e.message)
  } finally {
    loading.value = false
  }
}

async function setStatus(row, status) {
  const old = row.status
  row.status = status
  try {
    await api.update('visits', row.id, { status })
  } catch (e) {
    row.status = old
    ElMessage.error(e.message)
  }
}

async function toggleHighlight(row) {
  row.highlight = !row.highlight
  try {
    await api.update('visits', row.id, { highlight: row.highlight })
  } catch (e) {
    row.highlight = !row.highlight
    ElMessage.error(e.message)
  }
}

/** 刪除目前日期＋時段的整份名單（患者資料保留） */
async function removeAll() {
  const n = sessionRows.value.length
  try {
    await ElMessageBox.confirm(
      `確定刪除 ${isoToRoc(date.value)} ${session.value} 的整份名單（共 ${n} 筆）與原始掛號名單？患者資料不會被刪除。此動作無法復原。`,
      '刪除全部',
      { type: 'warning', confirmButtonText: `刪除 ${n} 筆`, confirmButtonClass: 'el-button--danger' }
    )
  } catch { return }
  try {
    await api.removeWhere('visits', { visit_date: date.value, session: session.value })
    await api.removeScheduleFiles(date.value, session.value).catch((e) => ElMessage.warning('名單已刪除，但原始掛號名單檔案刪除失敗：' + e.message))
    ElMessage.success(`已刪除 ${n} 筆`)
    listDates.value = await api.listVisitDates().catch(() => listDates.value)
    load()
  } catch (e) {
    ElMessage.error(e.message)
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(`確定從名單刪除「${row.name || '診號 ' + row.clinic_no}」？患者資料不會被刪除。`, '刪除', { type: 'warning' })
  } catch { return }
  try { await api.remove('visits', row.id); ElMessage.success('已刪除'); load() } catch (e) { ElMessage.error(e.message) }
}

// ---------- 上傳 PDF ----------
const parsing = ref(false)
const importing = ref(false)
const preview = reactive({ show: false, detected: true, date: '', session: '上午', room: '', doctor: '', department: '', printedAt: '', rows: [], file: null })

// ---------- 掛號名單下載與列印 ----------
const scheduleFiles = ref([])
const downloading = ref(false)
async function downloadFile(rec) {
  downloading.value = true
  try {
    saveBlob(await api.downloadScheduleFile(rec), rec.file_name)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}

/** 目前時段的掛號名單（可能有多個診間） */
const sessionFiles = computed(() => scheduleFiles.value.filter((f) => f.session === session.value))

/**
 * 列印：在瀏覽器新分頁開啟原始掛號名單（Chrome 內建的 PDF 檢視器），再按右上角的列印或 Ctrl+P。
 * 新分頁要在點擊當下先開，否則會被瀏覽器當成彈出式視窗擋掉。
 */
async function printFile(rec) {
  if (!rec) return
  const win = window.open('', '_blank')
  if (!win) return ElMessage.warning('瀏覽器擋住了新分頁，請允許這個網站開啟彈出式視窗後再試一次')
  win.document.title = '掛號名單載入中…'
  win.document.body.innerHTML = '<p style="font:16px sans-serif;color:#666;padding:24px">掛號名單載入中…</p>'
  try {
    const blob = await api.downloadScheduleFile(rec)
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
    win.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000)
    ElMessage.success('已在新分頁開啟掛號名單，請按右上角的列印圖示（或 Ctrl+P）列印')
  } catch (e) {
    win.close()
    ElMessage.error('開啟掛號名單失敗：' + e.message)
  }
}

async function onPickFile(uploadFile) {
  const file = uploadFile.raw
  if (!file) return
  parsing.value = true
  try {
    const res = await readSchedulePdf(file)
    if (!res.rows.length) {
      ElMessage.error('這份檔案讀不到任何患者，請確認是「預約掛號名單」格式')
      return
    }
    res.rows = res.rows.map((r) => (isSenior(r.age) ? { ...r, highlight: true } : r))
    Object.assign(preview, res, {
      file: markRaw(file), // 原始檔案，匯入時一起存起來供下載（markRaw：不要被 Vue 包成 Proxy）
      show: true,
      detected: !!(res.date && res.session),
      date: res.date || date.value,
      session: res.session || session.value
    })
  } catch (e) {
    ElMessage.error('掛號名單讀取失敗：' + e.message)
  } finally {
    parsing.value = false
  }
}

async function confirmImport() {
  importing.value = true
  try {
    const meta = { room: preview.room, doctor: preview.doctor, department: preview.department }
    const n = await api.importVisits(preview.date, preview.session, meta, preview.rows)
    let fileNote = ''
    if (preview.file) {
      try {
        await api.saveScheduleFile({ visit_date: preview.date, session: preview.session, room: preview.room }, preview.file)
      } catch (e) {
        fileNote = `（原始掛號名單儲存失敗：${e.message}）`
      }
    }
    ElMessage[fileNote ? 'warning' : 'success'](`已匯入 ${n} 筆（${isoToRoc(preview.date)} ${preview.session}）${fileNote}`)
    preview.show = false
    // 切到剛匯入的名單；名單會一直保留，直到手動刪除或週一／週四 18:00 自動清除
    listDates.value = await api.listVisitDates().catch(() => listDates.value)
    date.value = preview.date
    session.value = preview.session
    await load()
    follow.value = date.value === autoDate() && session.value === autoSession()
  } catch (e) {
    ElMessage.error('匯入失敗：' + e.message)
  } finally {
    importing.value = false
  }
}

// ---------- 新增 / 編輯 ----------
const dialog = ref(false)
const saving = ref(false)
const formRef = ref()
const empty = () => ({ id: null, session: session.value, clinic_no: nextClinicNo(), chart_no: '', name: '', gender: '', age: null, tags: [], highlight: false, status: '預約', note: '' })
const form = ref(empty())
const rules = { name: [{ required: true, message: '請輸入姓名', trigger: 'blur' }] }

function nextClinicNo() {
  const nos = sessionRows.value.map((r) => r.clinic_no || 0)
  return nos.length ? Math.max(...nos) + 1 : 1
}

function openDialog(row) {
  form.value = row ? { ...row, tags: [...(row.tags || [])] } : empty()
  dialog.value = true
  formRef.value?.clearValidate()
}

function suggestPatients(q, cb) {
  const k = (q || '').trim()
  cb(k ? patients.value.filter((p) => (p.chart_no || '').includes(k) || p.name.includes(k)).slice(0, 10).map((p) => ({ ...p, value: p.chart_no })) : [])
}
function pickPatient(p) {
  Object.assign(form.value, { chart_no: p.chart_no, name: p.name, gender: p.gender || '', age: p.age })
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  const { id, created_at, ...rest } = form.value
  const data = { ...rest, chart_no: rest.chart_no || null, visit_date: id ? rest.visit_date : date.value }
  if (!id && isSenior(data.age)) data.highlight = true
  try {
    if (id) await api.update('visits', id, data)
    else {
      const sameMeta = sessionRows.value.find((r) => r.room || r.doctor) || {}
      await api.create('visits', { ...data, flags: '', room: sameMeta.room || null, doctor: sameMeta.doctor || null, department: sameMeta.department || null })
    }
    // 新的病歷號自動建立患者資料
    if (data.chart_no && !patientByChart.value.has(data.chart_no)) {
      await api.create('patients', { chart_no: data.chart_no, name: data.name, gender: data.gender || null, age: data.age, last_visit: data.visit_date })
    }
    ElMessage.success('已儲存')
    dialog.value = false
    session.value = data.session
    load()
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await applyAuto()
  timer = setInterval(tick, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.clock-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.clock { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.clock .date { font-size: 18px; font-weight: 600; }
.clock .time { font-size: 26px; font-weight: 600; letter-spacing: 1px; }
.viewing { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.list-dates { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; margin-top: 10px; }
.date-chip { font-weight: 500; }
.muted { color: var(--c-text-light); font-size: 13px; }
.tabs { margin-top: 8px; }
.tabs :deep(.el-tabs__item) { font-size: 16px; }
.tab-badge { margin-left: 6px; vertical-align: 1px; }
.meta { margin: -6px 0 12px; }
.ml { margin-left: 6px; }
.mt { margin-top: 12px; }
.flag { margin: 2px 4px 2px 0; }
.tag-edit { vertical-align: middle; }
.tag-checks { display: flex; flex-direction: column; align-items: flex-start; }
/* 黃色標示列：整列（含儲存格之間的縫隙）都設成黃色，滑過時也一樣，在 125%／150% 縮放的螢幕上才不會出現線條 */
:deep(.el-table__body tr.hl-row) { --el-table-tr-bg-color: #fff3b0; --el-table-row-hover-bg-color: #fff3b0; background-color: #fff3b0; }
:deep(.el-table__body tr.hl-row > td.el-table__cell) { background-color: #fff3b0 !important; }
/* 滑鼠滑過時顏色直接切換，不要 0.25 秒的漸變（漸變途中在部分螢幕上會短暫閃出線條） */
:deep(.el-table__body td.el-table__cell) { transition: none; }
.note { white-space: pre-wrap; word-break: break-word; line-height: 1.5; }
.status-select { width: 96px; }
.st-已報到 :deep(.el-select__wrapper) { box-shadow: 0 0 0 1px var(--c-accent) inset; }
.st-已看診 :deep(.el-select__wrapper) { box-shadow: 0 0 0 1px var(--c-ok) inset; }
.st-未報到 :deep(.el-select__wrapper) { box-shadow: 0 0 0 1px var(--c-danger) inset; }
</style>
