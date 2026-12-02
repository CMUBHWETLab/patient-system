<template>
  <div class="page-card">
    <div class="toolbar">
      <el-input v-model="keyword" placeholder="搜尋姓名 / 病歷號 / 電話" clearable :prefix-icon="Search" style="width: 240px" />      <span class="muted">共 {{ filtered.length }} 位</span>
      <div class="spacer" />
      <el-button type="primary" :icon="Plus" @click="openDialog()">新增患者</el-button>
      <el-button type="danger" plain :icon="Delete" :disabled="!rows.length" @click="removeAll">刪除全部</el-button>
    </div>

    <el-table v-loading="loading" :data="paged" stripe>
      <el-table-column prop="chart_no" label="病歷號碼" width="110" sortable />
      <el-table-column prop="name" label="姓名" min-width="100" />
      <el-table-column prop="gender" label="性別" width="64" align="center" />
      <el-table-column prop="age" label="年齡" width="80" align="center" sortable />
      <el-table-column prop="phone" label="電話" width="130" />
      <el-table-column label="最近看診" width="120" sortable :sort-method="(a, b) => (a.last_visit || '').localeCompare(b.last_visit || '')">
        <template #default="{ row }">{{ row.last_visit ? isoToRoc(row.last_visit) : '—' }}</template>
      </el-table-column>
      <el-table-column prop="note" label="備註" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" :disabled="!row.chart_no" @click="openHistory(row)">看診紀錄</el-button>
          <el-button link type="primary" @click="openDialog(row)">編輯</el-button>
          <el-button link type="danger" @click="remove(row)">刪除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination v-if="filtered.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="filtered.length" layout="prev, pager, next" class="pager" />

    <!-- 新增 / 編輯 -->
    <el-dialog v-model="dialog" :title="form.id ? '編輯患者' : '新增患者'" width="min(520px, 94vw)">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="病歷號碼" prop="chart_no"><el-input v-model="form.chart_no" /></el-form-item>
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="性別">
          <el-radio-group v-model="form.gender">
            <el-radio value="男">男</el-radio>
            <el-radio value="女">女</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="年齡"><el-input-number v-model="form.age" :min="0" :max="130" :precision="0" /></el-form-item>
        <el-form-item label="電話"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="地址"><el-input v-model="form.address" /></el-form-item>
        <el-form-item label="備註"><el-input v-model="form.note" type="textarea" :rows="3" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">儲存</el-button>
      </template>
    </el-dialog>

    <!-- 看診紀錄 -->
    <el-dialog v-model="history.show" :title="`看診紀錄：${history.name}（${history.chart_no}）`" width="min(640px, 96vw)">
      <el-table v-loading="history.loading" :data="history.rows" size="small" max-height="420" empty-text="沒有看診紀錄">
        <el-table-column label="日期" width="110">
          <template #default="{ row }">{{ isoToRoc(row.visit_date) }}</template>
        </el-table-column>
        <el-table-column prop="session" label="時段" width="64" />
        <el-table-column prop="clinic_no" label="診號" width="60" />
        <el-table-column label="註記" min-width="160">
          <template #default="{ row }">
            <el-tag v-for="t in tagList(row.tags)" :key="t.label" :type="t.type" size="small" class="tag">{{ t.label }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="狀態" width="80" />
        <el-table-column prop="note" label="備註" min-width="120" show-overflow-tooltip />
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Plus, Search } from '@element-plus/icons-vue'
import { api } from '@/api'
import { isoToRoc } from '@/lib/dates'
import { tagList } from '@/lib/tags'

const TABLE = 'patients'
const empty = () => ({ id: null, chart_no: '', name: '', gender: '', age: null, phone: '', address: '', note: '' })

const rows = ref([])
const loading = ref(false)
const keyword = ref('')
const page = ref(1)
const pageSize = 50
const dialog = ref(false)
const saving = ref(false)
const formRef = ref()
const form = ref(empty())
const rules = {
  chart_no: [{ required: true, message: '請輸入病歷號碼', trigger: 'blur' }],
  name: [{ required: true, message: '請輸入姓名', trigger: 'blur' }]
}

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return rows.value
  return rows.value.filter((r) => [r.name, r.chart_no, r.phone].some((v) => (v || '').toLowerCase().includes(k)))
})
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(keyword, () => { page.value = 1 })

async function load() {
  loading.value = true
  try { rows.value = await api.list(TABLE) } catch (e) { ElMessage.error(e.message) } finally { loading.value = false }
}

function openDialog(row) {
  form.value = row ? { ...row } : empty()
  dialog.value = true
  formRef.value?.clearValidate()
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  const { id, created_at, ...data } = form.value
  try {
    if (id) await api.update(TABLE, id, data)
    else await api.create(TABLE, data)
    ElMessage.success('已儲存')
    dialog.value = false
    load()
  } catch (e) {
    ElMessage.error(e.message.includes('duplicate') ? '病歷號碼已存在' : e.message)
  } finally {
    saving.value = false
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(`確定刪除患者「${row.name}」？過去的看診名單會保留。`, '刪除患者', { type: 'warning' })
  } catch { return }
  try { await api.remove(TABLE, row.id); ElMessage.success('已刪除'); load() } catch (e) { ElMessage.error(e.message) }
}

/** 刪除全部患者資料（看診名單保留） */
async function removeAll() {
  const n = rows.value.length
  try {
    await ElMessageBox.confirm(`確定刪除全部患者資料（共 ${n} 位）？已匯入的看診名單會保留。此動作無法復原。`, '刪除全部', {
      type: 'warning', confirmButtonText: `刪除 ${n} 位`, confirmButtonClass: 'el-button--danger'
    })
  } catch { return }
  try {
    await api.removeWhere(TABLE)
    ElMessage.success(`已刪除 ${n} 位`)
    load()
  } catch (e) {
    ElMessage.error(e.message)
  }
}

const history = reactive({ show: false, loading: false, name: '', chart_no: '', rows: [] })
async function openHistory(row) {
  Object.assign(history, { show: true, loading: true, name: row.name, chart_no: row.chart_no, rows: [] })
  try { history.rows = await api.listVisitsByChart(row.chart_no) } catch (e) { ElMessage.error(e.message) } finally { history.loading = false }
}

onMounted(load)
</script>

<style scoped>
.muted { color: #898781; font-size: 13px; }
.pager { margin-top: 12px; justify-content: flex-end; }
.tag { margin: 2px 4px 2px 0; }
</style>
