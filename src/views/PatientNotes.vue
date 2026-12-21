<template>
  <div class="page-card">
    <div class="toolbar">
      <el-input v-model="keyword" placeholder="搜尋姓名 / 註記" clearable :prefix-icon="Search" size="small" style="width: 200px" />
      <span class="muted">共 {{ shownRows.length }} 位</span>
      <div class="spacer" />
      <el-button :icon="Download" :loading="exporting" :disabled="!rows.length" title="下載全部患者備註為 Excel" @click="exportCurrent">下載當前資料</el-button>
      <el-button type="primary" :icon="Plus" @click="openDialog()">新增患者</el-button>
    </div>

    <p class="muted hint">這裡的註記會自動顯示在「門診患者管理」同名患者的備註欄（性別、年齡不符的同名者不會帶入）。</p>

    <el-alert v-if="missingTable" type="warning" :closable="false" show-icon class="mb"
      title="資料庫還沒有「門診患者備註」資料表，請先在 Supabase 的 SQL Editor 執行 supabase/outpatient_notes.sql" />

    <el-table v-loading="loading" :data="shownRows" empty-text="還沒有患者，按「新增患者」開始">
      <el-table-column prop="name" label="姓名" min-width="110" sortable />
      <el-table-column prop="gender" label="性別" width="70" align="center" />
      <el-table-column prop="age" label="年齡" width="80" align="center" sortable />
      <el-table-column label="註記" min-width="300">
        <template #default="{ row }"><div class="note">{{ row.note }}</div></template>
      </el-table-column>
      <el-table-column label="操作" width="120">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDialog(row)">編輯</el-button>
          <el-button link type="danger" @click="remove(row)">刪除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialog" :title="form.id ? '編輯患者' : '新增患者'" width="480px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="60px" @submit.prevent @keydown.enter="onEnter">
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="性別">
          <el-radio-group v-model="form.gender">
            <el-radio-button value="男">男</el-radio-button>
            <el-radio-button value="女">女</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="年齡"><el-input-number v-model="form.age" :min="0" :max="130" :precision="0" /></el-form-item>
        <el-form-item label="註記"><el-input v-model="form.note" type="textarea" :autosize="{ minRows: 3, maxRows: 10 }" placeholder="Enter 儲存，Shift + Enter 換行" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">儲存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
// 門診患者備註：自己新增的患者（姓名、性別、年齡、註記），永久保留，不受每週一、四 18:00 的自動清除影響
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Download, Plus, Search } from '@element-plus/icons-vue'
import { api } from '@/api'
import { fmtDate } from '@/lib/dates'
import { saveBlob } from '@/lib/download'

const TABLE = 'outpatient_notes'
const rows = ref([])
const loading = ref(false)
const missingTable = ref(false)
const keyword = ref('')

async function load() {
  loading.value = true
  try {
    rows.value = await api.list(TABLE)
    missingTable.value = false
  } catch (e) {
    if (/outpatient_notes/.test(e.message)) missingTable.value = true
    else ElMessage.error('讀取失敗：' + e.message)
  } finally {
    loading.value = false
  }
}

const shownRows = computed(() => {
  const k = keyword.value.trim()
  return rows.value.filter((r) => !k || (r.name || '').includes(k) || (r.note || '').includes(k))
})

// ---------- 新增／編輯 ----------
const dialog = ref(false)
const saving = ref(false)
const formRef = ref()
const empty = () => ({ id: null, name: '', gender: '', age: null, note: '' })
const form = ref(empty())
const rules = { name: [{ required: true, message: '請輸入姓名', trigger: 'blur' }] }

function openDialog(row) {
  form.value = row ? { ...row } : empty()
  dialog.value = true
  formRef.value?.clearValidate()
}

/** Enter = 儲存；Shift + Enter 在註記換行；中文輸入法選字時的 Enter 不算 */
function onEnter(e) {
  if (e.isComposing || e.keyCode === 229 || e.shiftKey) return
  e.preventDefault()
  if (!saving.value) submit()
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  const { id, created_at, ...data } = form.value
  data.name = data.name.trim()
  data.gender = data.gender || null
  data.note = (data.note || '').trim() || null
  try {
    if (id) await api.update(TABLE, id, data)
    else await api.create(TABLE, data)
    ElMessage.success('已儲存')
    dialog.value = false
    load()
  } catch (e) {
    ElMessage.error(/outpatient_notes/.test(e.message) ? '資料庫還沒有「門診患者備註」資料表，請先在 Supabase 執行 supabase/outpatient_notes.sql' : e.message)
  } finally {
    saving.value = false
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(`確定刪除「${row.name}」？`, '刪除患者', { type: 'warning' })
  } catch { return }
  try {
    await api.remove(TABLE, row.id)
    ElMessage.success('已刪除')
    load()
  } catch (e) {
    ElMessage.error(e.message)
  }
}

// ---------- 下載當前資料 ----------
const exporting = ref(false)
async function exportCurrent() {
  exporting.value = true
  try {
    const XLSX = await import('xlsx') // 用到時才下載
    const aoa = [['姓名', '性別', '年齡', '註記'], ...rows.value.map((r) => [r.name || '', r.gender || '', r.age ?? '', r.note || ''])]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [12, 6, 6, 60].map((wch) => ({ wch }))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, '門診患者備註')
    const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    saveBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `門診患者備註_${fmtDate(new Date()).replaceAll('-', '')}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    exporting.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.spacer { flex: 1; }
.mb { margin-bottom: 12px; }
.hint { margin: -4px 0 10px; font-size: 12px; }
.note { white-space: pre-wrap; word-break: break-word; }
</style>
