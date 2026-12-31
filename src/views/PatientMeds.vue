<template>
  <div class="page-card">
    <div class="toolbar">
      <el-radio-group v-model="group" size="small">
        <el-radio-button value="">全部 {{ rows.length }}</el-radio-button>
        <el-radio-button v-for="g in groupTabs" :key="g" :value="g">{{ g }} {{ countOf(g) }}</el-radio-button>
      </el-radio-group>
      <el-input v-model="keyword" placeholder="搜尋編號 / 姓名 / 藥名（可打中文商品名）" clearable :prefix-icon="Search" size="small" style="width: 260px" />
      <div class="spacer" />
      <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx,.xls" :on-change="onPickFile">
        <el-button type="success" :icon="Upload" :loading="parsing">匯入 Excel</el-button>
      </el-upload>
      <el-button :icon="Download" :disabled="!rows.length" :loading="downloading" @click="downloadExcel">下載 Excel</el-button>
      <el-button type="primary" :icon="Plus" @click="openDialog()">新增受試者</el-button>
      <el-button type="danger" plain :icon="Delete" :disabled="!shownRows.length" @click="removeAll">刪除全部</el-button>
    </div>

    <div v-if="brandMissing && !shownRows.length" class="brand-hint miss">
      <el-icon><InfoFilled /></el-icon>食藥署藥品外觀資料中查不到「{{ keyword.trim() }}」這個商品名，請改用英文成分名搜尋（例如 diltiazem）
    </div>
    <div v-if="brandText || brandLoading" class="brand-hint">
      <el-icon><InfoFilled /></el-icon>
      <span v-if="brandLoading && !brandText">查詢中文商品名…</span>
      <span v-else>{{ brandText }}，找到 {{ shownRows.length }} 位有使用這個成分的受試者（依食藥署許可證資料）</span>
    </div>
    <el-table v-loading="loading" :data="shownRows" empty-text="還沒有資料，可以匯入 Excel 或手動新增">
      <el-table-column prop="subject_code" label="受試者編號" width="120" sortable :sort-method="codeSort" />
      <el-table-column prop="name" label="姓名" width="100" />
      <el-table-column prop="gender" label="性別" width="64" align="center" />
      <el-table-column prop="age" label="年齡" width="70" align="center" sortable />
      <el-table-column label="使用藥物" min-width="420">
        <template #default="{ row }">
          <span v-if="!row.meds?.length" class="muted">（無）</span>
          <template v-else>
            <el-tag v-for="(m, i) in row.meds" :key="i" size="small" type="info" effect="plain" class="med" :class="{ hit: hitMed(m), has: hasChoice(m) }"
              title="點一下查看藥品外觀" @click="openDrug(m)">
              <el-icon v-if="hasChoice(m)" class="pic"><Picture /></el-icon>{{ m }}
            </el-tag>
            <span class="med-count">（{{ row.meds.length }}種）</span>
          </template>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="110" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDialog(row)">編輯</el-button>
          <el-button link type="danger" @click="remove(row)">刪除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增 / 編輯 -->
    <el-dialog v-model="dialog" :title="form.id ? '編輯受試者用藥' : '新增受試者'" width="min(620px, 96vw)">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="受試者編號" prop="subject_code">
          <el-input v-model="form.subject_code" placeholder="例如 LLD001" style="width: 200px" @blur="fillFromSubject" />
        </el-form-item>
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" style="width: 200px" /></el-form-item>
        <el-form-item label="性別">
          <el-radio-group v-model="form.gender">
            <el-radio value="男">男</el-radio>
            <el-radio value="女">女</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="年齡"><el-input-number v-model="form.age" :min="0" :max="130" :precision="0" /></el-form-item>
        <el-form-item label="使用藥物">
          <div class="med-list">
            <div v-for="(m, i) in form.meds" :key="i" class="med-row">
              <span class="med-no">{{ i + 1 }}.</span>
              <el-autocomplete v-model="form.meds[i]" :fetch-suggestions="suggestMeds" placeholder="例如 zopiclone 7.5mg 1# hs" class="med-input" />
              <el-button link type="danger" :icon="Delete" title="移除這種藥" @click="form.meds.splice(i, 1)" />
            </div>
            <div class="med-actions">
              <el-button size="small" :icon="Plus" @click="form.meds.push('')">新增一種藥</el-button>
              <el-button size="small" link type="primary" @click="bulk.show = !bulk.show">整批貼上</el-button>
            </div>
            <div v-if="bulk.show" class="bulk">
              <el-input v-model="bulk.text" type="textarea" :rows="5" placeholder="一行一種藥，例如：&#10;zopiclone 7.5mg 1# hs&#10;trazodone 25mg 1# hs" />
              <el-button size="small" type="primary" class="mt6" @click="applyBulk">加入</el-button>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">儲存</el-button>
      </template>
    </el-dialog>

    <!-- 匯入預覽 -->
    <el-dialog v-model="preview.show" title="確認匯入用藥資料" width="min(640px, 96vw)">
      <p class="muted">
        勾選要匯入的工作表。相同受試者編號會<b>更新</b>姓名與用藥（用藥以檔案為準）；檔案沒有的性別、年齡會保留原本的，
        年齡空白時會從「受試者名單」依編號帶入。<b>身分證字號不會匯入。</b>
      </p>
      <div v-for="s in preview.sheets" :key="s.sheet" class="pv-group">
        <el-checkbox v-model="s.selected" :disabled="!s.rows.length">
          <b>{{ s.sheet }}</b>　{{ s.rows.length }} 人，共 {{ s.rows.reduce((n, r) => n + r.meds.length, 0) }} 筆用藥
          <span class="muted">（新增 {{ s.rows.filter((r) => !byCode.has(r.subject_code)).length }}、更新 {{ s.rows.filter((r) => byCode.has(r.subject_code)).length }}）</span>
        </el-checkbox>
        <div v-if="s.droppedIdColumn" class="muted note">已略過身分證字號欄位</div>
        <ul v-if="s.warnings.length" class="warns">
          <li v-for="w in s.warnings" :key="w"><el-icon><WarningFilled /></el-icon> {{ w }}</li>
        </ul>
      </div>
      <p v-if="preview.ignored.length" class="muted">略過的工作表：{{ preview.ignored.map((i) => `${i.sheet}（${i.reason}）`).join('、') }}</p>
      <template #footer>
        <el-button @click="preview.show = false">取消</el-button>
        <el-button type="primary" :loading="importing" :disabled="!preview.sheets.some((s) => s.selected)" @click="confirmImport">匯入</el-button>
      </template>
    </el-dialog>

    <!-- 藥品外觀（點用藥標籤開啟） -->
    <DrugInfoDialog v-model="drug.show" :med="drug.med" :choices="choiceMap" @changed="loadChoices" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Download, Picture, Plus, Search, Upload } from '@element-plus/icons-vue'
import { api } from '@/api'
import DrugInfoDialog from '@/components/DrugInfoDialog.vue'
import { medKey } from '@/lib/drugMatch'
import { brandLookup, hasCJK, loadDrugIndex, medMatchesBrand } from '@/lib/drugIndex'
import { GROUPS } from '@/lib/subjects'
import { buildMedWorkbook, groupOfCode, parseMedWorkbook } from '@/lib/meds'
import { fmtDate } from '@/lib/dates'
import { saveBlob } from '@/lib/download'

const TABLE = 'patient_meds'
const rows = ref([])
const subjects = ref([]) // 用來依編號帶入年齡

// ---------- 藥品外觀：本系統使用的廠牌（全系統共用） ----------
const choices = ref([])
const choiceMap = computed(() => new Map(choices.value.map((c) => [c.med_key, c])))
const hasChoice = (m) => choiceMap.value.has(medKey(m))
const drug = reactive({ show: false, med: '' })
function openDrug(m) {
  drug.med = m
  drug.show = true
}
async function loadChoices() {
  choices.value = await api.list('drug_choices').catch(() => []) // 尚未建立資料表時不影響其他功能
}
const loading = ref(false)
const group = ref('')
const keyword = ref('')

const codeSort = (a, b) => String(a.subject_code).localeCompare(String(b.subject_code), undefined, { numeric: true })
const countOf = (g) => rows.value.filter((r) => groupOfCode(r.subject_code) === g).length
const groupTabs = computed(() => [...GROUPS, ...(countOf('其他') ? ['其他'] : [])])
const byCode = computed(() => new Map(rows.value.map((r) => [r.subject_code, r])))
const subjectByCode = computed(() => new Map(subjects.value.filter((s) => s.subject_code).map((s) => [s.subject_code.toUpperCase(), s])))

const kw = computed(() => keyword.value.trim().toLowerCase())

// 中文商品名搜尋：打「迪心贊」→ 依食藥署許可證資料找出成分 diltiazem，再找有吃這個成分的受試者
const brand = ref(null) // { names, ingredients, brands }
const brandLoading = ref(false)
const brandMissing = ref(false) // 打了中文但查不到商品名
let brandTimer
watch(kw, (k) => {
  clearTimeout(brandTimer)
  brand.value = null
  brandMissing.value = false
  if (!hasCJK(k)) return
  brandTimer = setTimeout(async () => {
    brandLoading.value = true
    try {
      const index = await loadDrugIndex()
      if (kw.value === k) { brand.value = brandLookup(index, k); brandMissing.value = !brand.value }
    } catch {
      // 外觀資料載入失敗時，只用一般文字搜尋
    } finally {
      brandLoading.value = false
    }
  }, 250)
})
const brandText = computed(() => {
  const b = brand.value
  if (!b) return ''
  const names = b.names.slice(0, 3).join('、') + (b.names.length > 3 ? ` 等 ${b.names.length} 個品項` : '')
  return `「${keyword.value.trim()}」＝ ${[...b.ingredients].join(' + ')}（${names}）`
})

const textHit = (v) => String(v || '').toLowerCase().includes(kw.value)
const hitMed = (m) => !!kw.value && (textHit(m) || medMatchesBrand(m, brand.value))
const shownRows = computed(() =>
  rows.value
    .filter((r) => !group.value || groupOfCode(r.subject_code) === group.value)
    .filter((r) => !kw.value || [r.subject_code, r.name].some(textHit) || (r.meds || []).some(hitMed))
    .sort(codeSort)
)

async function load() {
  loading.value = true
  try {
    ;[rows.value, subjects.value] = await Promise.all([api.list(TABLE), api.list('subjects').catch(() => [])])
  } catch (e) {
    ElMessage.error('讀取失敗：' + e.message)
  } finally {
    loading.value = false
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(`確定刪除「${row.subject_code} ${row.name || ''}」的用藥資料？`, '刪除', { type: 'warning' })
  } catch { return }
  try { await api.remove(TABLE, row.id); ElMessage.success('已刪除'); load() } catch (e) { ElMessage.error(e.message) }
}

/** 刪除目前篩選組別的全部資料（「全部」時刪除全部） */
async function removeAll() {
  const list = rows.value.filter((r) => !group.value || groupOfCode(r.subject_code) === group.value)
  const label = group.value ? `${group.value} 組` : '全部'
  try {
    await ElMessageBox.confirm(`確定刪除${label}受試者的用藥資料（共 ${list.length} 位）？此動作無法復原。`, '刪除全部', {
      type: 'warning', confirmButtonText: `刪除 ${list.length} 位`, confirmButtonClass: 'el-button--danger'
    })
  } catch { return }
  try {
    if (!group.value) await api.removeWhere(TABLE)
    else for (const r of list) await api.remove(TABLE, r.id)
    ElMessage.success(`已刪除 ${list.length} 位`)
    load()
  } catch (e) {
    ElMessage.error(e.message)
  }
}

// ---------- 新增 / 編輯 ----------
const dialog = ref(false)
const saving = ref(false)
const formRef = ref()
const empty = () => ({ id: null, subject_code: '', name: '', gender: '', age: null, meds: [''] })
const form = ref(empty())
const bulk = reactive({ show: false, text: '' })
const rules = {
  subject_code: [{ required: true, message: '請輸入受試者編號', trigger: 'blur' }],
  name: [{ required: true, message: '請輸入姓名', trigger: 'blur' }]
}

function openDialog(row) {
  form.value = row ? { ...row, meds: (row.meds || []).length ? [...row.meds] : [''] } : empty()
  bulk.show = false
  bulk.text = ''
  dialog.value = true
  formRef.value?.clearValidate()
}

/** 輸入編號後，若受試者名單有這個人，自動帶入姓名與年齡（只補空白的欄位） */
function fillFromSubject() {
  const s = subjectByCode.value.get(form.value.subject_code.trim().toUpperCase())
  if (!s) return
  if (!form.value.name) form.value.name = s.name
  if (form.value.age == null && s.age != null) form.value.age = s.age
}

const allMeds = computed(() => [...new Set(rows.value.flatMap((r) => r.meds || []))].sort((a, b) => a.localeCompare(b)))
function suggestMeds(q, cb) {
  const k = (q || '').trim().toLowerCase()
  cb(k ? allMeds.value.filter((m) => m.toLowerCase().includes(k)).slice(0, 12).map((value) => ({ value })) : [])
}

function applyBulk() {
  const lines = bulk.text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  form.value.meds = [...form.value.meds.filter((m) => m.trim()), ...lines]
  if (!form.value.meds.length) form.value.meds = ['']
  bulk.text = ''
  bulk.show = false
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  const { id, created_at, updated_at, ...rest } = form.value
  const data = {
    ...rest,
    subject_code: rest.subject_code.trim().toUpperCase(),
    name: rest.name.trim(),
    meds: [...new Set(rest.meds.map((m) => m.trim().replace(/\s+/g, ' ')).filter(Boolean))]
  }
  try {
    if (id) await api.update(TABLE, id, data)
    else await api.create(TABLE, data)
    ElMessage.success('已儲存')
    dialog.value = false
    load()
  } catch (e) {
    ElMessage.error(/duplicate/i.test(e.message) ? '這個受試者編號已經存在，請改用「編輯」' : e.message)
  } finally {
    saving.value = false
  }
}

// ---------- 匯入 / 下載 Excel ----------
const parsing = ref(false)
const importing = ref(false)
const downloading = ref(false)
const preview = reactive({ show: false, sheets: [], ignored: [] })

async function onPickFile(uploadFile) {
  const file = uploadFile.raw
  if (!file) return
  parsing.value = true
  try {
    const XLSX = await import('xlsx') // 用到時才下載
    const res = parseMedWorkbook(XLSX, new Uint8Array(await file.arrayBuffer()))
    if (!res.sheets.length) {
      ElMessage.error('這個檔案找不到用藥工作表（需要有受試者編號、姓名與用藥欄位）')
      return
    }
    preview.sheets = res.sheets.map((s) => ({ ...s, selected: s.rows.length > 0 }))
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
  try {
    const incoming = new Map()
    for (const s of preview.sheets.filter((x) => x.selected)) for (const r of s.rows) incoming.set(r.subject_code, r)
    // 合併舊資料：用藥以檔案為準；檔案沒有的性別、年齡保留原本的，年齡再空白就從受試者名單帶入
    const records = [...incoming.values()].map((r) => {
      const old = byCode.value.get(r.subject_code)
      const subj = subjectByCode.value.get(r.subject_code)
      return {
        subject_code: r.subject_code,
        name: r.name || old?.name || subj?.name || '',
        gender: r.gender || old?.gender || '',
        age: r.age ?? old?.age ?? subj?.age ?? null,
        meds: r.meds
      }
    })
    for (let i = 0; i < records.length; i += 500) await api.upsertMeds(records.slice(i, i + 500))
    ElMessage.success(`已匯入 ${records.length} 位受試者的用藥資料`)
    preview.show = false
    await load()
  } catch (e) {
    ElMessage.error('匯入失敗：' + e.message)
  } finally {
    importing.value = false
  }
}

async function downloadExcel() {
  downloading.value = true
  try {
    const XLSX = await import('xlsx')
    const data = buildMedWorkbook(XLSX, rows.value)
    saveBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `受試者用藥_${fmtDate(new Date()).replaceAll('-', '')}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}

onMounted(() => { load(); loadChoices() })
</script>

<style scoped>
.brand-hint { display: flex; align-items: center; gap: 6px; margin: -4px 0 10px; padding: 6px 12px; border-radius: 6px; background: var(--c-accent-soft); color: #2b5d9b; font-size: 13px; }
.brand-hint.miss { background: #fdf6ec; color: #8a5a00; }
.muted { color: var(--c-text-light); font-size: 13px; }
.med-count { font-size: 12px; color: #52514e; white-space: nowrap; }
.med { margin: 2px 4px 2px 0; cursor: pointer; }
.med:hover { border-color: var(--c-accent); color: var(--c-accent); }
.med.has { border-color: #95d475; }
.pic { margin-right: 3px; vertical-align: -2px; color: #529b2e; }
.med.hit { border-color: var(--c-accent); color: var(--c-accent); background: var(--c-accent-soft); }
.med-list { width: 100%; }
.med-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.med-no { width: 22px; text-align: right; color: var(--c-text-light); font-size: 13px; }
.med-input { flex: 1; }
.med-actions { display: flex; align-items: center; gap: 10px; }
.bulk { margin-top: 8px; }
.mt6 { margin-top: 6px; }
.pv-group { padding: 10px 0; border-bottom: 1px solid #ebeef5; }
.pv-group:last-of-type { border-bottom: none; }
.note { margin: 4px 0 0 24px; }
.warns { margin: 6px 0 0 24px; padding: 0; list-style: none; color: #b88230; font-size: 13px; }
.warns li { display: flex; align-items: center; gap: 4px; }
</style>
