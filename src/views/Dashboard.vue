<template>
  <div class="dash">
    <!-- 標題與上傳 -->
    <div class="page-card head">
      <div>
        <h1>腕動儀儀表板</h1>
        <p class="muted">每個工作表是一組（例如 LLD、MOHWB）。</p>
      </div>
      <div class="head-actions">
        <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx,.xls" multiple :on-change="onPickFile">
          <el-button type="success" :icon="Upload" :loading="parsing">上傳 Excel</el-button>
        </el-upload>
        <el-button v-if="datasets.length" :icon="Download" :loading="downloadingTable" @click="downloadCurrentTable">下載當前表格</el-button>
        <el-button v-if="datasets.length" type="danger" plain :icon="Delete" @click="clearAll">清除資料</el-button>
      </div>
    </div>

    <div v-if="loadingData" v-loading="true" class="page-card empty" />
    <div v-else-if="!datasets.length" class="page-card empty">
      <el-empty description="還沒有資料。請上傳腕動儀分析結果 Excel（可一次選多個檔案）。" />
    </div>

    <template v-else>
      <!-- 篩選 -->
      <div class="page-card filters">
        <div class="filter">
          <span class="flabel">資料組</span>
          <el-checkbox-group v-model="selected">
            <el-checkbox v-for="ds in datasets" :key="ds.name" :value="ds.name">
              <span class="swatch" :style="{ background: colorOf(ds) }" />{{ ds.name }}
            </el-checkbox>
          </el-checkbox-group>
        </div>
        <div class="filter right">
          <el-dropdown trigger="click" @command="removeDataset">
            <el-button size="small" text>移除單一資料組 <el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="ds in datasets" :key="ds.name" :command="ds.name">{{ ds.name }}（{{ ds.file }}）</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>

      <!-- 各組摘要 -->
      <div class="tiles">
        <div v-for="ds in shown" :key="ds.name" class="page-card tile">
          <div class="tile-name"><span class="swatch" :style="{ background: colorOf(ds) }" />{{ ds.name }}</div>
          <div class="tile-grid">
            <div><div class="tile-value">{{ ds.best.length }}</div><div class="muted">分析人數</div></div>
            <div><div class="tile-value">{{ ds.rows.length }}</div><div class="muted">量測筆數</div></div>
            <div><div class="tile-value">{{ pairCount(ds) }}</div><div class="muted">有前後測的人數</div></div>
            <div class="wide"><div class="tile-range">{{ dateRange(ds.rows) }}</div><div class="muted">量測期間</div></div>
          </div>
          <div v-if="emptyCount(ds)" class="muted note">{{ emptyCount(ds) }} 筆量測完全沒有數值（退出或沒資料），不列入分析</div>
        </div>
      </div>

      <!-- 描述性統計 -->
      <div class="page-card">
        <div class="sec-head">
          <h3 class="sec">描述性統計</h3>
          <div class="spacer" />
          <el-button size="small" :icon="Document" :loading="exportingDoc === 'current'" @click="exportDocx('current')">匯出當前表格</el-button>
          <el-button size="small" type="primary" plain :icon="Document" :loading="exportingDoc === 'paper'" @click="exportDocx('paper')">匯出論文格式</el-button>
        </div>
        <p class="muted sec-note">每位受試者只取一次量測：缺值最少的一次；一樣多時取量測天數較長的一次。</p>
        <el-table :data="descRows" size="small" border class="stat-table">
          <el-table-column label="指標" fixed width="200">
            <template #default="{ row }"><MetricName :m="row.metric" /></template>
          </el-table-column>
          <el-table-column v-for="ds in shown" :key="ds.name" :label="ds.name" align="center">
            <el-table-column label="N" width="56" align="right">
              <template #default="{ row }"><span class="num">{{ row.stats[ds.name]?.n || '—' }}</span></template>
            </el-table-column>
            <el-table-column label="平均 ± SD" min-width="130" align="right">
              <template #default="{ row }"><span class="num">{{ meanSd(row.stats[ds.name], row.metric.digits) }}</span></template>
            </el-table-column>
            <el-table-column label="中位數 [Q1–Q3]" min-width="160" align="right">
              <template #default="{ row }"><span class="num">{{ medIqr(row.stats[ds.name], row.metric.digits) }}</span></template>
            </el-table-column>
            <el-table-column label="最小–最大" min-width="120" align="right">
              <template #default="{ row }"><span class="num">{{ minMax(row.stats[ds.name], row.metric.digits) }}</span></template>
            </el-table-column>
          </el-table-column>
        </el-table>
      </div>

      <!-- t 檢定 -->
      <div class="page-card">
        <h3 class="sec">t 檢定</h3>
        <el-tabs v-model="testTab">
          <el-tab-pane label="組間比較（Welch 獨立樣本 t 檢定）" name="group">
            <div v-if="shown.length < 2" class="muted pad">請至少勾選兩個資料組。</div>
            <template v-else>
              <div class="pick">
                <el-select v-model="groupA" size="small" style="width: 130px"><el-option v-for="ds in shown" :key="ds.name" :label="ds.name" :value="ds.name" /></el-select>
                <span>vs</span>
                <el-select v-model="groupB" size="small" style="width: 130px"><el-option v-for="ds in shown" :key="ds.name" :label="ds.name" :value="ds.name" /></el-select>
                <span class="muted">每人取一次量測；不假設兩組變異數相等。差異 = {{ groupA }} − {{ groupB }}</span>
              </div>
              <el-table :data="welchRows" size="small" border class="stat-table">
                <el-table-column label="指標" fixed width="200">
                  <template #default="{ row }"><MetricName :m="row.metric" /></template>
                </el-table-column>
                <el-table-column :label="`${groupA} 平均 ± SD (n)`" min-width="150" align="right">
                  <template #default="{ row }"><span class="num">{{ row.r ? `${fx(row.r.m1, row.d)} ± ${fx(row.r.sd1, row.d)} (${row.r.n1})` : '—' }}</span></template>
                </el-table-column>
                <el-table-column :label="`${groupB} 平均 ± SD (n)`" min-width="150" align="right">
                  <template #default="{ row }"><span class="num">{{ row.r ? `${fx(row.r.m2, row.d)} ± ${fx(row.r.sd2, row.d)} (${row.r.n2})` : '—' }}</span></template>
                </el-table-column>
                <el-table-column label="差異 [95% CI]" min-width="170" align="right">
                  <template #default="{ row }"><span class="num">{{ row.r ? `${fx(row.r.diff, row.d)} [${fx(row.r.ciLow, row.d)}, ${fx(row.r.ciHigh, row.d)}]` : '—' }}</span></template>
                </el-table-column>
                <el-table-column label="t" width="76" align="right">
                  <template #default="{ row }"><span class="num">{{ row.r ? row.r.t.toFixed(2) : '—' }}</span></template>
                </el-table-column>
                <el-table-column label="df" width="64" align="right">
                  <template #default="{ row }"><span class="num">{{ row.r ? row.r.df.toFixed(1) : '—' }}</span></template>
                </el-table-column>
                <el-table-column label="p" width="72" align="right">
                  <template #default="{ row }"><span class="num" :class="{ sig: row.r && row.r.p < 0.05 }">{{ row.r ? fmtP(row.r.p) : '—' }}</span></template>
                </el-table-column>
                <el-table-column label="Cohen's d" width="88" align="right">
                  <template #default="{ row }"><span class="num">{{ row.r ? row.r.d.toFixed(2) : '—' }}</span></template>
                </el-table-column>
              </el-table>
            </template>
          </el-tab-pane>

          <el-tab-pane label="前後測比較（成對 t 檢定）" name="paired">
            <div class="pick">
              <el-radio-group v-model="pairedGroup" size="small">
                <el-radio-button v-for="ds in shown" :key="ds.name" :value="ds.name">{{ ds.name }}</el-radio-button>
              </el-radio-group>
              <span class="muted">只用有第 1 次與第 2 次量測的人。差異 = 第 2 次 − 第 1 次</span>
            </div>
            <el-alert v-if="pairedDs && pairCount(pairedDs) < 5" type="warning" :closable="false" show-icon class="mb"
              :title="`${pairedDs.name} 只有 ${pairCount(pairedDs)} 人有前後測，成對 t 檢定結果不具參考價值。`" />
            <el-table :data="pairedRows" size="small" border class="stat-table">
              <el-table-column label="指標" fixed width="200">
                <template #default="{ row }"><MetricName :m="row.metric" /></template>
              </el-table-column>
              <el-table-column label="n" width="56" align="right">
                <template #default="{ row }"><span class="num">{{ row.r?.n ?? row.n ?? '—' }}</span></template>
              </el-table-column>
              <el-table-column label="第 1 次 平均 ± SD" min-width="140" align="right">
                <template #default="{ row }"><span class="num">{{ row.r ? `${fx(row.r.m1, row.d)} ± ${fx(row.r.sd1, row.d)}` : '—' }}</span></template>
              </el-table-column>
              <el-table-column label="第 2 次 平均 ± SD" min-width="140" align="right">
                <template #default="{ row }"><span class="num">{{ row.r ? `${fx(row.r.m2, row.d)} ± ${fx(row.r.sd2, row.d)}` : '—' }}</span></template>
              </el-table-column>
              <el-table-column label="差異 [95% CI]" min-width="170" align="right">
                <template #default="{ row }"><span class="num">{{ row.r ? `${fx(row.r.diff, row.d)} [${fx(row.r.ciLow, row.d)}, ${fx(row.r.ciHigh, row.d)}]` : '—' }}</span></template>
              </el-table-column>
              <el-table-column label="t" width="76" align="right">
                <template #default="{ row }"><span class="num">{{ row.r ? row.r.t.toFixed(2) : '—' }}</span></template>
              </el-table-column>
              <el-table-column label="df" width="56" align="right">
                <template #default="{ row }"><span class="num">{{ row.r ? row.r.df : '—' }}</span></template>
              </el-table-column>
              <el-table-column label="p" width="72" align="right">
                <template #default="{ row }"><span class="num" :class="{ sig: row.r && row.r.p < 0.05 }">{{ row.r ? fmtP(row.r.p) : '—' }}</span></template>
              </el-table-column>
              <el-table-column label="dz" width="70" align="right">
                <template #default="{ row }"><span class="num">{{ row.r ? row.r.dz.toFixed(2) : '—' }}</span></template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
        <p class="muted foot">p &lt; .05 以粗體表示。17 個指標各自檢定，未做多重比較校正。</p>
      </div>

      <!-- 圖表 -->
      <div class="page-card chart-card">
        <div class="chart-head">
          <el-radio-group v-model="figTab">
            <el-radio-button value="box">組間比較（箱形圖）</el-radio-button>
            <el-radio-button value="paired">前後測（配對圖）</el-radio-button>
            <el-radio-button value="trend">時間趨勢</el-radio-button>
          </el-radio-group>
          <el-radio-group v-if="figTab === 'paired'" v-model="pairedGroup" size="small">
            <el-radio-button v-for="ds in shown" :key="ds.name" :value="ds.name">{{ ds.name }}</el-radio-button>
          </el-radio-group>
          <el-radio-group v-if="figTab === 'trend'" v-model="unit" size="small">
            <el-radio-button value="day">日</el-radio-button>
            <el-radio-button value="week">週</el-radio-button>
            <el-radio-button value="month">月</el-radio-button>
          </el-radio-group>
          <div class="spacer" />
          <el-input v-model="dpiText" size="small" class="dpi-input" :placeholder="String(EXPORT_DPI)" clearable title="下載 PNG 的解析度；不填＝ 500 dpi">
            <template #prepend>解析度</template>
            <template #append>dpi</template>
          </el-input>
          <el-dropdown trigger="click" max-height="420px" @command="download">
            <el-button size="small" type="primary" plain :icon="Download" :loading="exporting">
              下載 PNG<el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="all"><b>全部指標（一張圖）</b></el-dropdown-item>
                <el-dropdown-item command="each"><b>全部指標（每個指標各一張）</b></el-dropdown-item>
                <el-dropdown-item v-for="(m, i) in METRICS" :key="m.key" :command="m.key" :divided="i === 0">{{ panelTitle(m) }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>

        <GroupBoxChart v-if="figTab === 'box'" ref="chartRef" title="組間比較"
          :subtitle="`每人取一次量測｜右上角為 Welch t 檢定 p 值（${groupA} vs ${groupB}）`" :panels="boxPanels" :legend="legend" />
        <PairedChart v-else-if="figTab === 'paired' && pairedDs" ref="chartRef" :title="`前後測比較｜${pairedDs.name}`"
          subtitle="細線：每位受試者　粗線：平均｜右上角為成對 t 檢定 p 值" :panels="pairedPanels" :color="colorOf(pairedDs)" :group-name="pairedDs.name" />
        <SmallMultiplesChart v-else-if="figTab === 'trend'" ref="chartRef" title="時間趨勢"
          :subtitle="`依量測開始日期${UNIT_TEXT[unit]}平均｜全部量測`" :panels="trendPanels" :legend="legend" :unit="unit" />
      </div>

      <!-- 平均折線圖（儀表板最下方） -->
      <div class="page-card chart-card">
        <div class="chart-head">
          <h3 class="sec inline">平均折線圖</h3>
          <el-radio-group v-model="errType" size="small">
            <el-radio-button value="SE">± SE</el-radio-button>
            <el-radio-button value="SD">± SD</el-radio-button>
            <el-radio-button value="CI">95% CI</el-radio-button>
          </el-radio-group>
          <div class="spacer" />
          <el-input v-model="dpiText" size="small" class="dpi-input" :placeholder="String(EXPORT_DPI)" clearable title="下載 PNG 的解析度；不填＝ 500 dpi">
            <template #prepend>解析度</template>
            <template #append>dpi</template>
          </el-input>
          <el-dropdown trigger="click" max-height="420px" @command="(c) => download(c, 'line')">
            <el-button size="small" type="primary" plain :icon="Download" :loading="exporting">
              下載 PNG<el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="all"><b>全部指標（一張圖）</b></el-dropdown-item>
                <el-dropdown-item command="each"><b>全部指標（每個指標各一張）</b></el-dropdown-item>
                <el-dropdown-item v-for="(m, i) in METRICS" :key="m.key" :command="m.key" :divided="i === 0">{{ panelTitle(m) }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <MeanLineChart ref="lineRef" title="平均折線圖"
          :subtitle="`平均 ${ERR_TEXT[errType]}｜各次量測的所有可用資料`" :panels="linePanels" :legend="legend" :err-label="ERR_TEXT[errType].replace('± ', '')" />
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, Delete, Document, Download, Upload } from '@element-plus/icons-vue'
import SmallMultiplesChart from '@/components/SmallMultiplesChart.vue'
import GroupBoxChart from '@/components/GroupBoxChart.vue'
import PairedChart from '@/components/PairedChart.vue'
import MeanLineChart from '@/components/MeanLineChart.vue'
import { DPI_MAX, DPI_MIN, EXPORT_DPI } from '@/composables/useSmallMultiples'
import { METRICS, bestPerSubject, describe, pairsOf, subjectOf, trendOf } from '@/lib/watchStats'
import { fmtP, pairedTTest, tCritical, welchTTest } from '@/lib/ttest'
import { readWatchExcel } from '@/lib/readWatchExcel'
import { saveBlob } from '@/lib/download'
import { api } from '@/api'

/** 指標名稱＋單位（el-table 建立欄位時會先用空的 row 呼叫一次，所以要容許 m 是 undefined） */
const MetricName = (props) =>
  props.m ? [h('b', props.m.label), props.m.unit ? h('span', { style: 'color:#898781' }, `（${props.m.unit}）`) : null] : null
MetricName.props = ['m']

// 資料組顏色：依加入順序固定一個色槽，篩選時不會換色
const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
const UNIT_TEXT = { day: '依日', week: '依週', month: '依月' }

// 資料存在後端（Supabase；示範模式為這個瀏覽器），多台電腦共用：任一台上傳，其他台重新整理就看得到
const datasets = ref([])
const selected = ref([])
const loadingData = ref(true)

async function loadDatasets() {
  try {
    const list = await api.listWatchDatasets()
    const before = new Set(datasets.value.map((d) => d.name))
    datasets.value = list.map((d) => ({ ...d, file: d.file_name, uploadedAt: d.uploaded_at, rows: d.rows || [], found: d.found || [] }))
    // 保留原本的勾選；新出現的資料組預設勾選
    const names = datasets.value.map((d) => d.name)
    selected.value = [...selected.value.filter((n) => names.includes(n)), ...names.filter((n) => !before.has(n) && !selected.value.includes(n))]
  } catch (e) {
    ElMessage.error('讀取腕動儀資料失敗：' + e.message)
  } finally {
    loadingData.value = false
  }
}

// 切回這個分頁時自動更新（其他電腦可能剛上傳新資料）
const onVisible = () => { if (document.visibilityState === 'visible') loadDatasets() }
onMounted(() => { loadDatasets(); document.addEventListener('visibilitychange', onVisible) })
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))

/**
 * 下載當前表格（Excel）：
 *   「描述性統計」工作表 = 畫面上的統計表（目前勾選的資料組）
 *   每組一個工作表 = 系統裡目前的資料（編號、第幾次量測、量測開始日期、天數、17 個指標）
 */
const downloadingTable = ref(false)
async function downloadCurrentTable() {
  downloadingTable.value = true
  try {
    const XLSX = await import('xlsx') // 用到時才下載
    const wb = XLSX.utils.book_new()
    const label = (m) => (m.unit ? `${m.label}（${m.unit}）` : m.label)

    const sub = ['N', '平均 ± SD', '中位數 [Q1–Q3]', '最小–最大']
    const head1 = ['指標', ...shown.value.flatMap((ds) => [ds.name, '', '', ''])]
    const head2 = ['', ...shown.value.flatMap(() => sub)]
    const body = descRows.value.map((row) => [
      label(row.metric),
      ...shown.value.flatMap((ds) => {
        const s = row.stats[ds.name]
        const d = row.metric.digits
        return [s?.n || '—', meanSd(s, d), medIqr(s, d), minMax(s, d)]
      })
    ])
    const desc = XLSX.utils.aoa_to_sheet([head1, head2, ...body, [], ['每位受試者只取一次量測：缺值最少的一次；一樣多時取量測天數較長的一次。']])
    desc['!merges'] = shown.value.map((_, i) => ({ s: { r: 0, c: 1 + i * 4 }, e: { r: 0, c: 4 + i * 4 } }))
    desc['!cols'] = [{ wch: 24 }, ...shown.value.flatMap(() => [{ wch: 5 }, { wch: 16 }, { wch: 22 }, { wch: 16 }])]
    XLSX.utils.book_append_sheet(wb, desc, '描述性統計')

    for (const ds of shown.value) {
      const metrics = METRICS.filter((m) => ds.found.includes(m.key))
      const aoa = [
        ['編號', '第幾次量測', '量測開始日期', '量測天數', ...metrics.map(label)],
        ...ds.rows.map((r) => [r.code, r.visit, r.start ? r.start.replaceAll('-', '/') : '', r.days ?? '', ...metrics.map((m) => r.values[m.key] ?? '')])
      ]
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = [{ wch: 13 }, { wch: 10 }, { wch: 13 }, { wch: 9 }, ...metrics.map(() => ({ wch: 14 }))]
      XLSX.utils.book_append_sheet(wb, ws, ds.name.replace(/[\\/?*[\]:]/g, '_').slice(0, 31))
    }
    const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    saveBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `腕動儀_當前表格_${shown.value.map((d) => d.name).join('_')}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloadingTable.value = false
  }
}
const unit = ref('month')
const parsing = ref(false)
const chartRef = ref()
const lineRef = ref()
const exportingDoc = ref('')
const testTab = ref('group')
const figTab = ref('box')
const errType = ref('SE')
const exporting = ref(false)
const ERR_TEXT = { SE: '± SE', SD: '± SD', CI: '± 95% CI' }

const colorOf = (ds) => PALETTE[ds.slot % PALETTE.length]

/** 勾選的資料組；best = 每人取最好的一次 */
const shown = computed(() =>
  datasets.value.filter((d) => selected.value.includes(d.name)).map((d) => ({ ...d, best: bestPerSubject(d.rows) }))
)
const byName = (name) => shown.value.find((d) => d.name === name)
const legend = computed(() => shown.value.map((ds) => ({ name: ds.name, color: colorOf(ds) })))

// 比較的兩組、前後測的組：勾選改變時自動修正
const groupA = ref('')
const groupB = ref('')
const pairedGroup = ref('')
watch(shown, (list) => {
  const names = list.map((d) => d.name)
  if (!names.includes(groupA.value)) groupA.value = names[0] || ''
  if (!names.includes(groupB.value) || groupB.value === groupA.value) groupB.value = names.find((n) => n !== groupA.value) || ''
  if (!names.includes(pairedGroup.value)) {
    // 預設選前後測人數最多的一組
    pairedGroup.value = [...list].sort((a, b) => pairCount(b) - pairCount(a))[0]?.name || ''
  }
}, { immediate: true })
const pairedDs = computed(() => byName(pairedGroup.value))

// ---------- 摘要 ----------
function filled(r) {
  return Object.values(r.values).some((v) => v != null)
}
const emptyCount = (ds) => ds.rows.filter((r) => !filled(r)).length
function pairCount(ds) {
  const visits = new Map()
  for (const r of ds.rows) {
    if (!filled(r)) continue
    const id = subjectOf(r.code)
    if (!visits.has(id)) visits.set(id, new Set())
    visits.get(id).add(r.visit)
  }
  return [...visits.values()].filter((s) => s.has(1) && s.has(2)).length
}
function dateRange(rows) {
  const ds = rows.map((r) => r.start).filter(Boolean).sort()
  return ds.length ? `${ds[0].replaceAll('-', '/')} – ${ds[ds.length - 1].replaceAll('-', '/')}` : '—'
}

// ---------- 表格 ----------
const fx = (v, d) => (v == null ? '—' : Number(v).toFixed(d))
const meanSd = (s, d) => (!s || !s.n ? '—' : s.sd == null ? fx(s.mean, d) : `${fx(s.mean, d)} ± ${fx(s.sd, d)}`)
const medIqr = (s, d) => (!s || !s.n ? '—' : `${fx(s.median, d)} [${fx(s.q1, d)}–${fx(s.q3, d)}]`)
const minMax = (s, d) => (!s || !s.n ? '—' : `${fx(s.min, d)}–${fx(s.max, d)}`)

const descRows = computed(() =>
  METRICS.map((metric) => ({
    metric,
    stats: Object.fromEntries(shown.value.map((ds) => [ds.name, ds.found.includes(metric.key) ? describe(ds.best.map((r) => r.values[metric.key])) : null]))
  }))
)

const valuesOf = (ds, key) => (ds && ds.found.includes(key) ? ds.best.map((r) => r.values[key]) : [])

const welchRows = computed(() => {
  const A = byName(groupA.value)
  const B = byName(groupB.value)
  return METRICS.map((metric) => ({
    metric,
    d: metric.digits,
    r: A && B && A !== B ? welchTTest(valuesOf(A, metric.key), valuesOf(B, metric.key)) : null
  }))
})

const pairedRows = computed(() =>
  METRICS.map((metric) => {
    const pairs = pairedDs.value ? pairsOf(pairedDs.value.rows, metric.key) : []
    return { metric, d: metric.digits, n: pairs.length, pairs, r: pairedTTest(pairs.map((p) => [p.first, p.second])) }
  })
)

// ---------- 圖表 ----------
const panelTitle = (m) => (m.unit ? `${m.label}（${m.unit}）` : m.label)
const pNote = (r) => (r ? `p ${r.p < 0.001 ? '< .001' : '= ' + r.p.toFixed(3)}` : '')

const boxPanels = computed(() =>
  METRICS.map((m, i) => ({
    key: m.key,
    title: panelTitle(m),
    digits: m.digits,
    note: pNote(welchRows.value[i].r),
    groups: shown.value.map((ds) => ({
      name: ds.name,
      color: colorOf(ds),
      points: ds.found.includes(m.key) ? ds.best.filter((r) => r.values[m.key] != null).map((r) => ({ id: r.code, v: r.values[m.key] })) : []
    }))
  }))
)

const pairedPanels = computed(() =>
  METRICS.map((m, i) => {
    const row = pairedRows.value[i]
    return { key: m.key, title: panelTitle(m), digits: m.digits, note: row.r ? `n = ${row.n}　${pNote(row.r)}` : '', pairs: row.pairs }
  })
)

const trendPanels = computed(() =>
  METRICS.map((m) => ({
    key: m.key,
    title: panelTitle(m),
    digits: m.digits,
    series: shown.value
      .filter((ds) => ds.found.includes(m.key))
      .map((ds) => ({ name: ds.name, color: colorOf(ds), points: trendOf(ds.rows, m.key, unit.value) }))
      .filter((s) => s.points.length)
  }))
)

/** 平均折線圖：每組在第 1、2 次量測的平均與誤差（各次所有可用資料） */
const linePanels = computed(() =>
  METRICS.map((m) => ({
    key: m.key,
    title: panelTitle(m),
    digits: m.digits,
    groups: shown.value.map((ds) => ({
      name: ds.name,
      color: colorOf(ds),
      points: !ds.found.includes(m.key) ? [] : [1, 2].map((v) => {
        const s = describe(ds.rows.filter((r) => r.visit === v).map((r) => r.values[m.key]))
        if (!s.n) return null
        const err = s.n < 2 ? null : errType.value === 'SD' ? s.sd : errType.value === 'SE' ? s.sd / Math.sqrt(s.n) : (tCritical(s.n - 1) * s.sd) / Math.sqrt(s.n)
        return { x: v - 1, mean: s.mean, n: s.n, err, lo: err == null ? null : s.mean - err, hi: err == null ? null : s.mean + err }
      }).filter(Boolean)
    }))
  }))
)

const FIG_NAME = computed(() => ({
  box: `組間比較_${groupA.value}_vs_${groupB.value}`,
  paired: `前後測_${pairedGroup.value}`,
  trend: `時間趨勢_${UNIT_TEXT[unit.value]}`
}[figTab.value]))
const safe = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '_')

/** 使用者輸入的解析度：空白 = 預設 500 dpi；不合法回傳 null */
const dpiText = ref('')
function currentDpi() {
  const t = String(dpiText.value ?? '').trim()
  if (!t) return EXPORT_DPI
  const n = Number(t)
  if (!Number.isFinite(n) || n < DPI_MIN || n > DPI_MAX) return null
  return Math.round(n)
}

/**
 * 下載 PNG（解析度依輸入框，預設 500 dpi）：all = 全部一張、each = 每個指標各一張、其他 = 單一指標
 * which：'fig' = 上方分頁中的圖；'line' = 最下方的平均折線圖
 */
async function download(cmd, which = 'fig') {
  const chart = which === 'line' ? lineRef.value : chartRef.value
  if (!chart) return
  const dpi = currentDpi()
  if (dpi == null) {
    ElMessage.error(`解析度請輸入 ${DPI_MIN}～${DPI_MAX} 之間的數字（不填＝ ${EXPORT_DPI} dpi）`)
    return
  }
  const FIG = which === 'line' ? `平均折線圖_${errType.value}` : FIG_NAME.value
  exporting.value = true
  await new Promise((r) => setTimeout(r, 30)) // 讓「下載中」先顯示
  try {
    if (cmd === 'all') {
      chart.exportPng(`腕動儀_${FIG}_全部指標_${dpi}dpi.png`, null, dpi)
    } else if (cmd === 'each') {
      for (const m of METRICS) {
        chart.exportPng(`腕動儀_${FIG}_${safe(m.label)}_${dpi}dpi.png`, [m.key], dpi)
        await new Promise((r) => setTimeout(r, 350)) // 間隔一下，避免瀏覽器擋掉連續下載
      }
      ElMessage.success(`已下載 ${METRICS.length} 張圖（瀏覽器若詢問「是否允許下載多個檔案」請按允許）`)
    } else {
      const m = METRICS.find((x) => x.key === cmd)
      chart.exportPng(`腕動儀_${FIG}_${safe(m.label)}_${dpi}dpi.png`, [cmd], dpi)
    }
  } catch (e) {
    ElMessage.error('圖片產生失敗：' + e.message)
  } finally {
    exporting.value = false
  }
}

// ---------- 匯出 Word ----------
/**
 * current：與畫面上的描述性統計表相同
 * paper：論文格式（依 GGIR_Patient_Statistics_Week0_Week1.docx 範本）
 */
async function exportDocx(kind) {
  if (!shown.value.length) return
  exportingDoc.value = kind
  try {
    const [D, X] = await Promise.all([import('docx'), import('@/lib/exportDocx')]) // 用到時才下載
    const groups = shown.value.map((ds) => ({ name: ds.name, n: ds.best.length }))
    const names = groups.map((g) => g.name).join('_')
    let doc
    if (kind === 'paper') {
      doc = X.buildPaperDoc(D, { groups, rows: descRows.value })
    } else {
      const rows = descRows.value.map((row) => ({
        label: row.metric.unit ? `${row.metric.label}（${row.metric.unit}）` : row.metric.label,
        cells: Object.fromEntries(shown.value.map((ds) => {
          const s = row.stats[ds.name]
          const d = row.metric.digits
          return [ds.name, [s?.n || '—', meanSd(s, d), medIqr(s, d), minMax(s, d)]]
        }))
      }))
      doc = X.buildCurrentTableDoc(D, { groups, rows, note: '每位受試者只取一次量測：缺值最少的一次；一樣多時取量測天數較長的一次。' })
    }
    saveBlob(await D.Packer.toBlob(doc), `腕動儀_描述性統計_${kind === 'paper' ? '論文格式' : '當前表格'}_${names}.docx`)
  } catch (e) {
    ElMessage.error('Word 匯出失敗：' + e.message)
  } finally {
    exportingDoc.value = ''
  }
}

// ---------- 上傳 / 移除 ----------
async function onPickFile(uploadFile) {
  const file = uploadFile.raw
  if (!file) return
  parsing.value = true
  try {
    const { datasets: parsed, skipped } = await readWatchExcel(file)
    if (!parsed.length) {
      ElMessage.error(`「${file.name}」找不到任何指標欄位（例如 SPT、SE、ENMO）`)
      return
    }
    // 顏色色槽：同名資料組沿用原本的，新的取第一個沒用過的
    await loadDatasets() // 先取最新狀態（別台電腦可能剛上傳過）
    const used = new Set(datasets.value.map((d) => d.slot))
    const records = parsed.map((p) => {
      const old = datasets.value.find((d) => d.name === p.name)
      let slot = old ? old.slot : 0
      if (!old) { while (used.has(slot)) slot++; used.add(slot) }
      return { name: p.name, slot, rows: p.rows, found: p.found }
    })
    await api.saveWatchDatasets(records) // 不保存原始 Excel（原始檔含姓名）
    for (const p of parsed) if (!selected.value.includes(p.name)) selected.value.push(p.name)
    await loadDatasets()
    const missing = parsed.filter((p) => p.missing.length).map((p) => `${p.name} 缺少 ${p.missing.length} 個指標`)
    ElMessage.success(`已載入 ${parsed.map((p) => `${p.name}（${p.rows.length} 筆）`).join('、')}${missing.length ? '；' + missing.join('、') : ''}${skipped.length ? `；略過工作表：${skipped.join('、')}` : ''}`)
  } catch (e) {
    ElMessage.error(`「${file.name}」讀取失敗：${e.message}`)
  } finally {
    parsing.value = false
  }
}

async function removeDataset(name) {
  try {
    await ElMessageBox.confirm(`移除資料組「${name}」？`, '移除資料組', { type: 'warning' })
  } catch { return }
  try {
    await api.removeWatchDataset(name)
    selected.value = selected.value.filter((n) => n !== name)
    await loadDatasets()
  } catch (e) {
    ElMessage.error('移除失敗：' + e.message)
  }
}

async function clearAll() {
  try {
    await ElMessageBox.confirm('清除所有已上傳的腕動儀資料（含原始 Excel）？所有電腦都會看不到這些資料。', '清除資料', { type: 'warning', confirmButtonClass: 'el-button--danger' })
  } catch { return }
  try {
    await api.clearWatchDatasets()
    selected.value = []
    await loadDatasets()
  } catch (e) {
    ElMessage.error('清除失敗：' + e.message)
  }
}
</script>

<style scoped>
.dash { display: flex; flex-direction: column; gap: 16px; }
.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
.head h1 { margin: 0 0 4px; font-size: 24px; font-weight: 600; }
.head p { margin: 0; }
.head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.muted { color: #898781; font-size: 13px; }
.empty { padding: 40px 0; }
.pad { padding: 12px 0; }
.mb { margin-bottom: 10px; }

.filters { display: flex; flex-wrap: wrap; gap: 12px 28px; align-items: center; }
.filter { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.filter.right { margin-left: auto; }
.flabel { font-size: 13px; color: #52514e; font-weight: 600; }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: 0; }

.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
.tile-name { font-weight: 600; font-size: 16px; margin-bottom: 10px; }
.tile-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.tile-grid .wide { grid-column: 1 / -1; }
.tile-value { font-size: 28px; font-weight: 600; color: #0b0b0b; }
.tile-range { font-size: 16px; font-weight: 600; color: #0b0b0b; }
.note { margin-top: 8px; }

.sec { margin: 0 0 4px; font-size: 16px; }
.sec-note { margin: 0 0 12px; }
.sec-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.sec.inline { margin: 0; }
.foot { margin: 10px 0 0; }
.pick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 10px; }
.stat-table :deep(.cell) { white-space: nowrap; }
.sig { font-weight: 700; color: #0b0b0b; }

.chart-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 16px; }
.spacer { flex: 1; }
.dpi-input { width: 190px; }
</style>
