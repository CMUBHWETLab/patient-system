<template>
  <div class="page-card">
    <div class="toolbar">
      <el-input v-model="keyword" placeholder="搜尋編號" clearable :prefix-icon="Search" size="small" style="width: 160px" />
      <el-select v-model="timeFilter" placeholder="全部時間點" clearable size="small" style="width: 150px">
        <el-option v-for="t in timeOptions" :key="t" :label="t" :value="t" />
      </el-select>
      <span v-if="sheet" class="muted">共 {{ shownRows.length }} 筆</span>
      <div class="spacer" />
      <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx,.xls" :on-change="onPick">
        <el-button type="success" :icon="Upload" :loading="parsing">上傳量表 Excel</el-button>
      </el-upload>
      <el-button :icon="Download" :disabled="!data" :loading="downloading" @click="download">下載 Excel</el-button>
      <el-button :icon="DataAnalysis" :disabled="!data" @click="router.push('/scale-analysis')">量表分析</el-button>
      <el-button type="danger" plain :icon="Delete" :disabled="!data" @click="removeAll">刪除全部</el-button>
    </div>

    <div v-if="loading" v-loading="true" class="empty" />
    <el-empty v-else-if="!data" description="還沒有量表資料。請上傳量表 Excel（工作表名稱含 PSQI、NPI、HAMD，例如 AD-PSQI、LLD-HAMD）" />

    <template v-else>
      <el-tabs v-model="active" class="tabs">
        <el-tab-pane v-for="s in data.sheets" :key="s.name" :name="s.name">
          <template #label>
            {{ s.name }}
            <el-badge :value="subjectCount(s)" type="info" class="tab-badge" />
          </template>
        </el-tab-pane>
      </el-tabs>

      <div v-if="sheet" class="summary">
        <span class="chip"><strong>{{ SCALES[sheet.scale]?.full }}</strong>・{{ sheet.group }}</span>
        <span class="chip">{{ summary.subjects }} 位受試者</span>
        <span v-for="t in summary.times" :key="t.t" class="chip">{{ t.t }}：{{ t.n }} 位<template v-if="t.day != null">（距 baseline 中位數 {{ t.day }} 天）</template></span>
        <span v-if="summary.extra" class="chip warn" :title="summary.extraText">{{ summary.extra }} 筆補測／其他標記（不納入分析）</span>
        <span v-if="summary.empty" class="chip warn">{{ summary.empty }} 筆沒有分數</span>
        <span v-if="summary.noData.length" class="chip warn" :title="summary.noData.join('、')">{{ summary.noData.length }} 位完全沒有分數（不比較）</span>
        <span v-if="summary.dup.length" class="chip warn" :title="summary.dup.join('、')">{{ summary.dup.length }} 位同一時間點有兩筆（分析取第一筆）</span>
        <span v-if="mismatch.length" class="chip bad" :title="mismatch.map((m) => `${m.id} ${m.time}：Excel ${m.excel}，加總 ${m.calc}`).join('\n')">{{ mismatch.length }} 筆總分與分項加總不一致</span>
      </div>

      <el-table :data="shownRows" size="small" border stripe height="calc(100vh - 330px)" :row-class-name="({ row }) => (stdTime(row.time) ? '' : 'extra-row')" empty-text="沒有符合的資料">
        <el-table-column prop="id" label="編號" width="96" fixed sortable />
        <el-table-column label="時間點" width="120" fixed>
          <template #default="{ row }">
            <el-tag v-if="stdTime(row.time)" size="small" :type="TAG[stdTime(row.time)]" disable-transitions>{{ row.time }}</el-tag>
            <span v-else class="muted">{{ row.time }}</span>
          </template>
        </el-table-column>
        <el-table-column label="距 baseline" width="92" align="right">
          <template #default="{ row }">{{ row.day == null ? '—' : `${row.day} 天` }}</template>
        </el-table-column>
        <el-table-column v-for="c in totalCols" :key="c" :label="c" min-width="110" align="right" class-name="total-col" label-class-name="total-col">
          <template #default="{ row }"><strong>{{ row.v[c] ?? '—' }}</strong></template>
        </el-table-column>
        <el-table-column v-for="c in itemCols" :key="c" :label="c" :min-width="Math.max(70, Math.min(170, c.length * 8))" align="right" show-overflow-tooltip>
          <template #default="{ row }">{{ cellText(c, row.v[c]) }}</template>
        </el-table-column>
      </el-table>
      <p class="muted hint">
        檔案：{{ data.fileName }}・上傳：{{ uploadedText }}。只保存編號、時間點、距 baseline 天數與量表分數；日期、備註等文字欄不保存，原始檔案也不保存。灰字列為補測／換腕動儀等非標準時間點。
      </p>
    </template>
  </div>
</template>

<script setup>
// 受試者量表：上傳量表 Excel（AD-PSQI、LLD-PSQI、AD-NPIQ、LLD-HAMD…）→ 檢視、下載；分析在「受試者量表分析」
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { DataAnalysis, Delete, Download, Search, Upload } from '@element-plus/icons-vue'
import { api } from '@/api'
import { saveBlob } from '@/lib/download'
import { HAMD_TOTAL, NPI_SEV, PSQI_TOTAL, SCALES, buildScaleWorkbook, canon, checkTotals, isTimeCol, parseScaleWorkbook, seriesOf, stdTime, TIMES } from '@/lib/scales'

const KEY = 'scale_data'
const TAG = { baseline: 'info', 'T1-4W': 'warning', 'T1-E': 'success' }
const TOTAL_RE = /^(psqiscore|severitytotal|burdentotal|total)$/
const router = useRouter()

const loading = ref(true)
const parsing = ref(false)
const downloading = ref(false)
const data = ref(null)
const active = ref('')
const keyword = ref('')
const timeFilter = ref('')

async function load() {
  loading.value = true
  try {
    const v = await api.getSetting(KEY)
    data.value = v ? JSON.parse(v) : null
  } catch (e) {
    data.value = null
    if (!/app_settings/.test(e.message)) ElMessage.error('讀取失敗：' + e.message)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(data, (d) => { if (d && !d.sheets.some((s) => s.name === active.value)) active.value = d.sheets[0]?.name || '' })

async function onPick(f) {
  parsing.value = true
  try {
    const XLSX = await import('xlsx')
    const parsed = parseScaleWorkbook(XLSX, XLSX.read(await f.raw.arrayBuffer()))
    if (data.value) {
      await ElMessageBox.confirm('上傳後會取代目前的量表資料，確定嗎？', '取代資料', { type: 'warning', confirmButtonText: '取代', cancelButtonText: '取消' })
    }
    const next = { fileName: f.name, uploadedAt: new Date().toISOString(), ...parsed }
    await api.setSetting(KEY, JSON.stringify(next))
    data.value = next
    ElMessage.success(`已讀取 ${parsed.sheets.length} 個量表工作表：${parsed.sheets.map((s) => `${s.name}（${s.rows.length} 筆）`).join('、')}`)
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message || String(e))
  } finally {
    parsing.value = false
  }
}

async function removeAll() {
  try {
    await ElMessageBox.confirm('確定刪除全部量表資料嗎？（可再重新上傳）', '刪除全部', { type: 'warning', confirmButtonText: '刪除', cancelButtonText: '取消' })
    await api.setSetting(KEY, '')
    data.value = null
    ElMessage.success('已刪除')
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message || String(e))
  }
}

async function download() {
  downloading.value = true
  try {
    const XLSX = await import('xlsx')
    const out = XLSX.write(buildScaleWorkbook(XLSX, data.value), { bookType: 'xlsx', type: 'array' })
    const d = new Date()
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    saveBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `受試者量表_${ymd}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}

const uploadedText = computed(() => {
  const d = new Date(data.value?.uploadedAt)
  return isNaN(d) ? '—' : d.toLocaleString('zh-TW', { hour12: false })
})
const sheet = computed(() => data.value?.sheets.find((s) => s.name === active.value))
const subjectCount = (s) => new Set(s.rows.map((r) => r.id)).size
const totalCols = computed(() => (sheet.value?.cols || []).filter((c) => TOTAL_RE.test(canon(c))))
const itemCols = computed(() => (sheet.value?.cols || []).filter((c) => !TOTAL_RE.test(canon(c))))
const timeOptions = computed(() => [...new Set((sheet.value?.rows || []).map((r) => r.time))])
watch(active, () => { timeFilter.value = '' })
const shownRows = computed(() => {
  const k = keyword.value.trim().toUpperCase()
  return (sheet.value?.rows || []).filter((r) => (!k || r.id.includes(k)) && (!timeFilter.value || r.time === timeFilter.value))
})

const totalOf = { psqi: PSQI_TOTAL.get, npiq: NPI_SEV.get, hamd: HAMD_TOTAL.get }
const summary = computed(() => {
  const s = sheet.value
  if (!s) return {}
  const r = seriesOf(s, totalOf[s.scale] || (() => 0))
  const med = (a) => {
    const v = a.filter((x) => x != null).sort((x, y) => x - y)
    return v.length ? v[Math.floor((v.length - 1) / 2)] : null
  }
  const extraN = Object.values(r.extra).reduce((a, b) => a + b, 0)
  return {
    subjects: r.subjects.length,
    times: TIMES.map((t) => ({ t, n: r.subjects.filter((x) => x.t[t]).length, day: t === 'baseline' ? null : med(r.subjects.map((x) => x.day[t])) })).filter((x) => x.n),
    extra: extraN,
    extraText: Object.entries(r.extra).map(([k, n]) => `${k}：${n} 筆`).join('\n'),
    empty: r.empty,
    noData: r.noData,
    dup: r.dup
  }
})
const mismatch = computed(() => checkTotals(sheet.value))
// 顯示：PSQI 第 1、3 題是 Excel 時間（一天的比例）→ 時:分；其他小數最多 3 位
function cellText(col, v) {
  if (v == null) return ''
  if (isTimeCol(sheet.value, col) && v >= 0 && v < 1) {
    const m = Math.round(v * 1440) % 1440
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  }
  return Number.isInteger(v) ? v : Number(v.toFixed(3))
}
</script>

<style scoped>
.empty { min-height: 220px; }
.toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
.toolbar .spacer { flex: 1; }
.tabs { margin-top: 4px; }
.tab-badge { margin-left: 4px; }
.summary { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
.chip { padding: 2px 10px; border-radius: 12px; background: #f1f5f9; color: #334155; font-size: 12px; line-height: 22px; }
.chip.warn { background: #fffbeb; color: #92400e; cursor: help; }
.chip.bad { background: #fef2f2; color: #b91c1c; cursor: help; }
.hint { margin: 8px 0 0; font-size: 12px; }
:deep(.extra-row td) { color: #94a3b8; }
:deep(.total-col) { background: #eef2ff !important; }
</style>
