<template>
  <div class="rpt">
    <!-- ================= HERO ================= -->
    <section class="hero">
      <div class="hero-top">
        <div class="hero-text">
          <div class="hero-kicker">ICOPE · APOE · Blood Biomarkers</div>
          <h1>受試者指標分析</h1>
          <p v-if="data" class="hero-sub">
            {{ tp }} 共 <strong>{{ list.length }} 位受試者</strong>：ICOPE 六大領域篩檢（{{ withIcope.length }} 位）、APOE 基因型（{{ withGeno.length }} 位）、{{ markers.length }} 項血液生物標記（{{ withBlood.length }} 位）
          </p>
        </div>
        <div class="hero-actions">
          <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx,.xls" :on-change="onPick">
            <button class="hbtn primary" :disabled="parsing"><el-icon><Upload /></el-icon>{{ parsing ? '讀取中…' : '上傳 Excel' }}</button>
          </el-upload>
          <button v-if="data" class="hbtn" :disabled="downloading" @click="downloadExcel"><el-icon><Download /></el-icon>下載分析結果</button>
          <button v-if="data" class="hbtn" @click="removeData"><el-icon><Delete /></el-icon>刪除資料</button>
        </div>
      </div>
      <div v-if="data" class="hero-meta">
        <span class="hero-pill">檔案：{{ data.fileName }}</span>
        <span class="hero-pill">上傳：{{ uploadedText }}</span>
        <span class="hero-pill">統計：Mann–Whitney U（BH-FDR）・Spearman ρ（BH-FDR）・rank-biserial r</span>
      </div>
    </section>

    <div v-if="loading" v-loading="true" class="card empty" />
    <div v-else-if="!data" class="card empty">
      <el-empty description="還沒有資料" />
    </div>

    <template v-else>
      <div class="navbar">
        <div v-if="tpList.length > 1" class="nav-groups">
          <span class="nav-label">時間點</span>
          <div class="seg-control">
            <button v-for="t in tpList" :key="t" class="seg-btn" :class="{ active: tp === t }" @click="tp = t">{{ t }}</button>
          </div>
        </div>
        <nav class="nav-links">
          <a v-for="[id, text] in SECTIONS" :key="id" @click="scrollTo(id)">{{ text }}</a>
        </nav>
      </div>

      <!-- KPI -->
      <div class="kpi-grid">
        <div v-for="k in kpis" :key="k.label" class="kpi-card">
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-val" :style="{ color: k.color }">{{ k.val }}</div>
          <div class="kpi-sub">{{ k.sub }}</div>
        </div>
      </div>

      <!-- ================= 1. 樣本概況 ================= -->
      <section id="sa-overview" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">1</span>樣本概況：ICOPE 與 APOE</h2>
            <p class="section-desc">ICOPE 任一領域篩檢陽性＝ ICOPE 陽性；APOE 依基因型分為 ε2 carrier（ε2/ε2、ε2/ε3）、ε3/ε3、ε4 carrier（含 ε4）</p>
          </div>
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">ICOPE 各領域陽性率</h3>
                <p class="card-sub">n = {{ withIcope.length }}；長條為陽性人數占比</p>
              </div>
              <button class="png" @click="exportPng(domSvg, 'ICOPE各領域陽性率')">PNG</button>
            </div>
            <div class="svg-box">
              <svg ref="domSvg" :width="BAR_W" :height="domainRows.length * 34 + 20" :viewBox="`0 0 ${BAR_W} ${domainRows.length * 34 + 20}`" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, 'Segoe UI', 'Microsoft JhengHei', sans-serif">
                <rect :width="BAR_W" :height="domainRows.length * 34 + 20" fill="#fff" />
                <g v-for="(d, i) in domainRows" :key="d.en" :transform="`translate(0, ${i * 34 + 10})`">
                  <text x="0" y="17" font-size="13" font-weight="600" fill="#334155">{{ d.zh }}</text>
                  <text x="44" y="17" font-size="11" fill="#94a3b8">{{ d.en }}</text>
                  <rect x="130" y="4" :width="BAR_MAX" height="18" rx="4" fill="#f1f5f9" />
                  <rect x="130" y="4" :width="Math.max(d.n ? 3 : 0, (d.pct / maxDomainPct) * BAR_MAX)" height="18" rx="4" fill="#4f46e5" />
                  <text :x="138 + Math.max(0, (d.pct / maxDomainPct) * BAR_MAX)" y="18" font-size="12" font-family="ui-monospace, Consolas, monospace" fill="#0f172a">{{ d.n }}/{{ d.N }}（{{ d.pct.toFixed(1) }}%）</text>
                </g>
              </svg>
            </div>
            <table class="mini-table">
              <thead><tr><th>陽性領域數</th><th v-for="c in posCountDist" :key="c.k" class="num">{{ c.k }}</th></tr></thead>
              <tbody><tr><td>人數</td><td v-for="c in posCountDist" :key="c.k" class="num">{{ c.n }}</td></tr></tbody>
            </table>
            <FigCaption :text="captions.icope" />
          </div>
          <div class="card">
            <div class="card-head">
              <h3 class="card-title">APOE 基因型分布</h3>
              <TableDl :busy="dlBusy" @word="dlTable('apoe', 'word')" @excel="dlTable('apoe', 'excel')" />
            </div>
            <p class="card-sub">n = {{ withGeno.length }}（{{ list.length - withGeno.length }} 位沒有基因型資料{{ noGenoIds.length ? '：' + noGenoIds.join('、') : '' }}）</p>
            <div class="table-wrap">
              <table>
                <thead><tr><th>基因型</th><th>分組</th><th class="num">人數</th><th class="num">%</th></tr></thead>
                <tbody>
                  <tr v-for="g in genoRows" :key="g.g">
                    <td>{{ g.g }}</td>
                    <td><span class="dot" :style="{ background: APOE_COLOR[g.grp] }" /> {{ g.grp }}</td>
                    <td class="num">{{ g.n }}</td>
                    <td class="num">{{ g.pct.toFixed(1) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <FigCaption :text="captions.apoe" />
          </div>
        </div>
      </section>

      <!-- ================= 2. 生物標記描述統計 ================= -->
      <section id="sa-desc" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">2</span>血液生物標記描述統計</h2>
            <p class="section-desc">有抽血資料者 n = {{ withBlood.length }}；生物標記多為偏態分布，建議以中位數（IQR）報告</p>
          </div>
        </div>
        <div v-if="ratioCheck" class="callout warn">
          <strong>資料提醒：</strong>Excel 中的 Aβ42/40 比值與「Aβ42 ÷ Aβ40」不一致（{{ ratioCheck.bad }}/{{ ratioCheck.n }} 位相差超過 5%，例如 {{ ratioCheck.ex }}）。
          <template v-if="ratioCheck.rounded">另外 Excel 的比值只保留到小數第 3 位（多數為 0.001–0.003{{ ratioCheck.zeros ? `，有 ${ratioCheck.zeros} 位為 0` : '' }}），精度不足以區分個體差異。</template>
          目前依設定沿用 Excel 原本的比值，請與檢驗單位確認比值的計算方式與單位。
        </div>
        <div class="card">
          <div class="card-head end">
            <TableDl :busy="dlBusy" @word="dlTable('desc', 'word')" @excel="dlTable('desc', 'excel')" />
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>生物標記</th><th>單位</th><th class="num">n</th><th class="num">中位數</th><th class="num">IQR</th><th class="num">平均 ± SD</th><th class="num">最小–最大</th></tr></thead>
              <tbody>
                <tr v-for="r in descRows" :key="r.key">
                  <td><strong>{{ r.label }}</strong></td>
                  <td class="unit">{{ r.unit || '—' }}</td>
                  <td class="num">{{ r.d.n }}</td>
                  <td class="num">{{ fmtNum(r.d.median, r.dg) }}</td>
                  <td class="num">{{ fmtNum(r.d.q1, r.dg) }}–{{ fmtNum(r.d.q3, r.dg) }}</td>
                  <td class="num">{{ fmtNum(r.d.mean, r.dg) }} ± {{ fmtNum(r.d.sd, r.dg) }}</td>
                  <td class="num">{{ fmtNum(r.d.min, r.dg) }}–{{ fmtNum(r.d.max, r.dg) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="markers.some((m) => !m.unit)" class="muted foot">Excel 欄名沒有標示單位的生物標記顯示「—」。</p>
        </div>
      </section>

      <!-- ================= 3. ICOPE 陽性 vs 陰性 ================= -->
      <section id="sa-icope" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">3</span>ICOPE 陽性 vs 陰性</h2>
            <p class="section-desc">陽性 n = {{ icopePos.length }}、陰性 n = {{ icopeNeg.length }}（只計有 ICOPE 與該項生物標記者）；Mann–Whitney U，{{ markers.length }} 項以 BH-FDR 校正；r &gt; 0 代表陽性組較高</p>
          </div>
        </div>
        <div class="grid-cmp">
          <div class="card">
            <div class="card-head">
              <h3 class="card-title">ICOPE 陽性 vs 陰性：{{ markers.length }} 項生物標記</h3>
              <TableDl :busy="dlBusy" @word="dlTable('icope', 'word')" @excel="dlTable('icope', 'excel')" />
            </div>
            <CompareTable :rows="icopeCmp" a-name="陽性" b-name="陰性" :selected="icopeMarker" @pick="(k) => (icopeMarker = k)" />
            <FigCaption :text="captions.icopeCmp" />
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">{{ labelOf(icopeMarker) }}：ICOPE 陽性 vs 陰性</h3>
                <p class="card-sub">點選左表任一列可切換指標</p>
              </div>
              <button class="png" @click="exportPng(icopeBoxRef?.svg, `ICOPE_${labelOf(icopeMarker)}`)">PNG</button>
            </div>
            <BoxSwarm ref="icopeBoxRef" :groups="icopeBoxGroups" :label="labelOf(icopeMarker)" :unit="unitOf(icopeMarker)" :digits="digitsOf(icopeMarker)"
              :p-text="icopeSel?.p != null ? pText(icopeSel.p) : ''" :p-sig="icopeSel?.p < 0.05" />
            <FigCaption :text="captions.icopeBox" />
          </div>
        </div>
      </section>

      <!-- ================= 4. APOE ================= -->
      <section id="sa-apoe" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">4</span>APOE 分組與生物標記</h2>
            <p class="section-desc">各 carrier 組與 ε3/ε3 比較（兩組皆 ≥ 3 人才檢定）；Mann–Whitney U，BH-FDR 校正；r &gt; 0 代表 carrier 組較高</p>
          </div>
          <div v-if="apoeCmps.length > 1" class="seg-control">
            <button v-for="c in apoeCmps" :key="c.grp" class="seg-btn" :class="{ active: apoeSel === c.grp }" @click="apoeSel = c.grp">{{ c.grp }} vs ε3/ε3</button>
          </div>
        </div>
        <p v-for="s in apoeSkipped" :key="s" class="muted">{{ s }}</p>
        <div v-if="apoeCur" class="grid-cmp">
          <div class="card">
            <div class="card-head">
              <h3 class="card-title">{{ apoeCur.grp }} vs ε3/ε3：{{ markers.length }} 項生物標記</h3>
              <TableDl :busy="dlBusy" @word="dlTable('apoeCmp', 'word')" @excel="dlTable('apoeCmp', 'excel')" />
            </div>
            <CompareTable :rows="apoeCur.rows" :a-name="apoeCur.grp" b-name="ε3/ε3" :selected="apoeMarker" @pick="(k) => (apoeMarker = k)" />
            <FigCaption :text="captions.apoeCmp" />
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">{{ labelOf(apoeMarker) }}：APOE 分組</h3>
                <p class="card-sub">顯示全部 APOE 分組；p 值為 {{ apoeCur.grp }} vs ε3/ε3</p>
              </div>
              <button class="png" @click="exportPng(apoeBoxRef?.svg, `APOE_${labelOf(apoeMarker)}`)">PNG</button>
            </div>
            <BoxSwarm ref="apoeBoxRef" :groups="apoeBoxGroups" :label="labelOf(apoeMarker)" :unit="unitOf(apoeMarker)" :digits="digitsOf(apoeMarker)"
              :p-text="apoeRow?.p != null ? pText(apoeRow.p) : ''" :p-sig="apoeRow?.p < 0.05" />
            <FigCaption :text="captions.apoeBox" />
          </div>
        </div>
      </section>

      <!-- ================= 5. 相關 ================= -->
      <section id="sa-corr" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">5</span>生物標記相關</h2>
            <p class="section-desc">Spearman 等級相關（只用兩項都有值的人）；{{ corr.pairs.length }} 組配對以 BH-FDR 校正</p>
          </div>
        </div>
        <div class="grid-heat">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">{{ markers.length }} 項生物標記相關矩陣（Spearman ρ）</h3>
                <p class="card-sub">靛藍＝正相關、玫瑰＝負相關；顏色越深相關越強，粗體為 p &lt; .05</p>
              </div>
              <button class="png" @click="exportPng(heatRef?.svg, '生物標記相關熱圖')">PNG</button>
            </div>
            <div class="svg-box"><CorrHeatmap ref="heatRef" :labels="corr.labels" :cells="corr.cells" /></div>
            <FigCaption :text="captions.corr" />
          </div>
          <div class="card">
            <div class="card-head">
              <h3 class="card-title">FDR 校正後顯著的相關（q &lt; .05）</h3>
              <TableDl :busy="dlBusy" @word="dlTable('corr', 'word')" @excel="dlTable('corr', 'excel')" />
            </div>
            <p class="card-sub">依 |ρ| 排序；灰字為由同一指標衍生的比值（本來就相關）</p>
            <div class="table-wrap corr-list">
              <table>
                <thead><tr><th>指標</th><th class="num">n</th><th class="num">ρ</th><th class="num">q</th></tr></thead>
                <tbody>
                  <tr v-for="p in sigPairs" :key="p.a.key + p.b.key" :class="{ trivial: isTrivialPair(p.a.key, p.b.key) }">
                    <td>{{ p.a.label }} × {{ p.b.label }}</td>
                    <td class="num">{{ p.n }}</td>
                    <td class="num">{{ rhoText(p.rho) }}</td>
                    <td class="num">{{ qText(p.q) }}</td>
                  </tr>
                  <tr v-if="!sigPairs.length"><td colspan="4" class="muted">沒有 FDR 校正後顯著的相關</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <!-- ================= 6. 進階學術圖表 ================= -->
      <section id="sa-adv" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">6</span>進階學術圖表</h2>
            <p class="section-desc">小提琴圖、山脊圖、雷達圖、PCA 雙標圖、散佈圖＋邊際密度、ROC 曲線；可切換 ICOPE／APOE 分組；生物標記偏態明顯，山脊圖、雷達圖、PCA 先取 log10，每張圖附圖說、可下載 PNG（500 dpi）</p>
          </div>
        </div>
        <AcademicFigures :vars="advVars" :subjects="advSubjects" :groupings="advGroupings" :meaning="bmInfo" :trivial-pair="isTrivialPair" log-transform :file-prefix="`受試者指標分析_${tp}`" />
      </section>
    </template>
  </div>
</template>

<script setup>
// 受試者指標分析：上傳深耕格式 Excel（ICOPE／APOE／血液生物標記）→ 自動統計、圖表、圖說 → 下載分析結果
// 只保存編號與數值（app_settings: cohort_data），原始檔案不保存
import { computed, h, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import BoxSwarm from '@/components/report/BoxSwarm.vue'
import CorrHeatmap from '@/components/report/CorrHeatmap.vue'
import FigCaption from '@/components/report/FigCaption.vue'
import AcademicFigures from '@/components/report/AcademicFigures.vue'
import { api } from '@/api'
import { saveBlob } from '@/lib/download'
import { svgToPng } from '@/lib/svgPng'
import { pText, rhoText } from '@/lib/watchMeaning'
import {
  APOE_GROUPS, ICOPE_DOMAINS, apoeGroup, bmInfo, compareGroups, corrMatrix, describe, digitsFor, fmtNum, isTrivialPair, readCohortExcel
} from '@/lib/cohort'
import '@/styles/report.css'

const KEY = 'cohort_data'
const SECTIONS = [['sa-overview', '1. 樣本概況'], ['sa-desc', '2. 描述統計'], ['sa-icope', '3. ICOPE 比較'], ['sa-apoe', '4. APOE'], ['sa-corr', '5. 相關'], ['sa-adv', '6. 進階圖表']]
const APOE_COLOR = { 'ε2 carrier': '#0891b2', 'ε3/ε3': '#64748b', 'ε4 carrier': '#d97706' }
const ICOPE_COLOR = { pos: '#dc2626', neg: '#4f46e5' }
const BAR_W = 470
const BAR_MAX = 210

const loading = ref(true)
const parsing = ref(false)
const downloading = ref(false)
const data = ref(null)
const tp = ref('P1')
const domSvg = ref()
const icopeBoxRef = ref()
const apoeBoxRef = ref()
const heatRef = ref()

const qText = (q) => pText(q).replace(/^p/, 'q')

// ---------- 載入／上傳／刪除 ----------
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

async function onPick(f) {
  parsing.value = true
  try {
    const parsed = await readCohortExcel(f.raw)
    if (data.value) {
      await ElMessageBox.confirm('上傳後會取代目前的分析資料，確定嗎？', '取代資料', { type: 'warning', confirmButtonText: '取代', cancelButtonText: '取消' })
    }
    const next = { fileName: f.name, uploadedAt: new Date().toISOString(), ...parsed }
    await api.setSetting(KEY, JSON.stringify(next))
    data.value = next
    const n = Object.values(parsed.timepoints).reduce((s, l) => s + l.length, 0)
    ElMessage.success(`已讀取 ${n} 位受試者、${parsed.markers.length} 項生物標記`)
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message || String(e))
  } finally {
    parsing.value = false
  }
}

async function removeData() {
  try {
    await ElMessageBox.confirm('確定刪除受試者分析的資料嗎？（可再重新上傳）', '刪除資料', { type: 'warning', confirmButtonText: '刪除', cancelButtonText: '取消' })
    await api.setSetting(KEY, '')
    data.value = null
    ElMessage.success('已刪除')
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message || String(e))
  }
}

const uploadedText = computed(() => {
  const d = new Date(data.value?.uploadedAt)
  return isNaN(d) ? '—' : d.toLocaleString('zh-TW', { hour12: false })
})
const tpList = computed(() => Object.keys(data.value?.timepoints || {}).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })))
watch(tpList, (l) => { if (l.length && !l.includes(tp.value)) tp.value = l[0] }, { immediate: true })

// ---------- 資料 ----------
const markers = computed(() => data.value?.markers || [])
const list = computed(() => data.value?.timepoints?.[tp.value] || [])
const withIcope = computed(() => list.value.filter((s) => s.icope && s.nPos != null))
const withGeno = computed(() => list.value.filter((s) => s.genotype))
const withBlood = computed(() => list.value.filter((s) => Object.keys(s.bm || {}).length))
const icopePos = computed(() => withIcope.value.filter((s) => s.nPos > 0))
const icopeNeg = computed(() => withIcope.value.filter((s) => s.nPos === 0))
const noGenoIds = computed(() => list.value.filter((s) => !s.genotype).map((s) => s.id))
const byApoe = computed(() => Object.fromEntries(APOE_GROUPS.map((g) => [g, withGeno.value.filter((s) => apoeGroup(s.genotype) === g)])))

const mk = (key) => markers.value.find((m) => m.key === key)
const labelOf = (key) => mk(key)?.label || ''
const unitOf = (key) => mk(key)?.unit || ''
const pct = (a, b) => (b ? (a / b) * 100 : 0)

const descRows = computed(() => markers.value.map((m) => {
  const d = describe(withBlood.value.map((s) => s.bm[m.key]))
  return { ...m, d, dg: digitsFor(d.median) }
}))
const digitsOf = (key) => descRows.value.find((r) => r.key === key)?.dg ?? 2

const kpis = computed(() => {
  const e4 = byApoe.value['ε4 carrier']?.length || 0
  return [
    { label: '受試者', val: list.value.length, sub: `時間點 ${tp.value}`, color: '#0f172a' },
    { label: 'ICOPE 陽性', val: `${icopePos.value.length}`, sub: `${pct(icopePos.value.length, withIcope.value.length).toFixed(1)}%（任一領域陽性，n = ${withIcope.value.length}）`, color: ICOPE_COLOR.pos },
    { label: 'APOE ε4 carrier', val: e4, sub: `${pct(e4, withGeno.value.length).toFixed(1)}%（n = ${withGeno.value.length}）`, color: APOE_COLOR['ε4 carrier'] },
    { label: '有抽血資料', val: withBlood.value.length, sub: `${markers.value.length} 項生物標記`, color: '#0891b2' },
    { label: 'FDR 顯著相關', val: sigPairs.value.length, sub: `共 ${corr.value.pairs.length} 組配對（q < .05）`, color: '#4f46e5' }
  ]
})

// ---------- ICOPE ----------
const domainRows = computed(() => ICOPE_DOMAINS.map(([en, zh]) => {
  const valid = withIcope.value.filter((s) => s.icope[en] != null)
  const n = valid.filter((s) => s.icope[en] > 0).length
  return { en, zh, n, N: valid.length, pct: pct(n, valid.length) }
}).sort((a, b) => b.pct - a.pct))
const maxDomainPct = computed(() => Math.max(1, ...domainRows.value.map((d) => d.pct)))
const posCountDist = computed(() => {
  const max = Math.max(0, ...withIcope.value.map((s) => s.nPos))
  return Array.from({ length: max + 1 }, (_, k) => ({ k, n: withIcope.value.filter((s) => s.nPos === k).length }))
})

const genoRows = computed(() => {
  const m = {}
  withGeno.value.forEach((s) => { m[s.genotype] = (m[s.genotype] || 0) + 1 })
  return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0])).map(([g, n]) => ({ g, n, grp: apoeGroup(g), pct: pct(n, withGeno.value.length) }))
})

// ---------- 比較 ----------
const icopeCmp = computed(() => compareGroups(markers.value, icopePos.value, icopeNeg.value))
const minPKey = (rows) => [...rows].filter((r) => r.p != null).sort((a, b) => a.p - b.p)[0]?.key || rows[0]?.key
const icopeMarker = ref('')
watch(icopeCmp, (rows) => { if (!rows.some((r) => r.key === icopeMarker.value)) icopeMarker.value = minPKey(rows) }, { immediate: true })
const icopeSel = computed(() => icopeCmp.value.find((r) => r.key === icopeMarker.value))
const pts = (subs, key) => subs.filter((s) => s.bm[key] != null).map((s) => ({ id: s.id, v: s.bm[key] }))
const icopeBoxGroups = computed(() => [
  { name: `陽性（n=${pts(icopePos.value, icopeMarker.value).length}）`, color: ICOPE_COLOR.pos, points: pts(icopePos.value, icopeMarker.value) },
  { name: `陰性（n=${pts(icopeNeg.value, icopeMarker.value).length}）`, color: ICOPE_COLOR.neg, points: pts(icopeNeg.value, icopeMarker.value) }
])

const apoeCmps = computed(() => ['ε2 carrier', 'ε4 carrier']
  .filter((g) => byApoe.value[g].length >= 3 && byApoe.value['ε3/ε3'].length >= 3)
  .map((g) => ({ grp: g, n: byApoe.value[g].length, rows: compareGroups(markers.value, byApoe.value[g], byApoe.value['ε3/ε3']) })))
const apoeSkipped = computed(() => ['ε2 carrier', 'ε4 carrier']
  .filter((g) => byApoe.value[g].length < 3)
  .map((g) => `${g} 只有 ${byApoe.value[g].length} 人（少於 3 人），不做統計檢定，只在右圖顯示個別數值。`))
const apoeSel = ref('')
watch(apoeCmps, (l) => { if (!l.some((c) => c.grp === apoeSel.value)) apoeSel.value = l[0]?.grp || '' }, { immediate: true })
const apoeCur = computed(() => apoeCmps.value.find((c) => c.grp === apoeSel.value))
const apoeMarker = ref('')
watch(apoeCur, (c) => { if (c && !c.rows.some((r) => r.key === apoeMarker.value)) apoeMarker.value = minPKey(c.rows) }, { immediate: true })
const apoeRow = computed(() => apoeCur.value?.rows.find((r) => r.key === apoeMarker.value))
const apoeBoxGroups = computed(() => APOE_GROUPS.map((g) => ({ g, p: pts(byApoe.value[g], apoeMarker.value) }))
  .filter((x) => x.p.length)
  .map((x) => ({ name: `${x.g}（n=${x.p.length}）`, color: APOE_COLOR[x.g], points: x.p })))

// ---------- 進階學術圖表 ----------
const advVars = computed(() => descRows.value.map((r) => ({ key: r.key, label: r.label, unit: r.unit, digits: r.dg })))
const advSubjects = computed(() => withBlood.value.map((s) => ({ id: s.id, values: s.bm, nPos: s.nPos, genotype: s.genotype })))
const advGroupings = [
  { id: 'icope', label: 'ICOPE', groups: [{ name: '陽性', color: ICOPE_COLOR.pos }, { name: '陰性', color: ICOPE_COLOR.neg }], groupOf: (s) => (s.nPos == null ? null : s.nPos > 0 ? '陽性' : '陰性'), roc: ['陽性', '陰性'] },
  { id: 'apoe', label: 'APOE', groups: APOE_GROUPS.map((g) => ({ name: g, color: APOE_COLOR[g] })), groupOf: (s) => apoeGroup(s.genotype), roc: ['ε2 carrier', 'ε3/ε3'] }
]

// ---------- 相關 ----------
const corr = computed(() => corrMatrix(markers.value, withBlood.value))
const sigPairs = computed(() => corr.value.pairs.filter((p) => p.q < 0.05).sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho)))

// Aβ42/40：Excel 比值與 Aβ42 ÷ Aβ40 是否一致
const ratioCheck = computed(() => {
  if (!['ab140', 'ab142', 'ab4240ratio'].every((k) => mk(k))) return null
  const rows = withBlood.value.filter((s) => s.bm.ab140 && s.bm.ab142 != null && s.bm.ab4240ratio != null)
  const bad = rows.filter((s) => Math.abs(s.bm.ab4240ratio - s.bm.ab142 / s.bm.ab140) / (s.bm.ab142 / s.bm.ab140) > 0.05)
  if (!bad.length) return null
  const s = bad[0]
  const rounded = rows.every((x) => Math.abs(x.bm.ab4240ratio * 1000 - Math.round(x.bm.ab4240ratio * 1000)) < 1e-6)
  return { n: rows.length, bad: bad.length, rounded, zeros: rows.filter((x) => x.bm.ab4240ratio === 0).length, ex: `${s.id}：Excel ${fmtNum(s.bm.ab4240ratio, 4)}，計算值 ${fmtNum(s.bm.ab142 / s.bm.ab140, 4)}` }
})

// ---------- 圖說（解釋結果的意義） ----------
const hiOf = (key) => bmInfo(key)?.hi
const loOf = (key) => bmInfo(key)?.lo
const comp = (s) => s?.replace(/越/g, '較')
const medText = (r, side) => fmtNum(r[side].median, digitsFor(r[side].median))

function cmpCaption(rows, aName, bName, who) {
  const tested = rows.filter((r) => r.p != null)
  if (!tested.length) return ''
  const sig = tested.filter((r) => r.p < 0.05).sort((x, y) => x.p - y.p)
  const na = Math.max(...tested.map((r) => r.a.n)), nb = Math.max(...tested.map((r) => r.b.n))
  if (!sig.length) {
    return `${aName}（n = ${na}）與 ${bName}（n = ${nb}）的 ${tested.length} 項血液生物標記皆無顯著差異（Mann–Whitney U，p ≥ .05），表示在此樣本中，${who}與這些生物標記沒有明顯關聯。`
  }
  const parts = sig.map((r) => `${r.label} ${r.r > 0 ? '較高' : '較低'}（中位數 ${medText(r, 'a')} vs ${medText(r, 'b')}；r = ${rhoText(r.r)}，${pText(r.p)}）`)
  const means = sig.map((r) => comp(r.r > 0 ? hiOf(r.key) : loOf(r.key))).filter(Boolean)
  const anyQ = sig.some((r) => r.q < 0.05)
  const qNote = anyQ
    ? `其中 ${sig.filter((r) => r.q < 0.05).map((r) => r.label).join('、')} 經 FDR 校正後仍顯著。`
    : `但經 FDR 校正後皆未達顯著（${sig.map((r) => `${r.label} ${qText(r.q)}`).join('、')}），屬探索性發現，需以更大樣本驗證。`
  return `與 ${bName}（n = ${nb}）相比，${aName}（n = ${na}）的 ${parts.join('、')}${means.length ? `，代表${who}的人，${means.join('、')}` : ''}；${qNote}`
}

function boxCaption(r, aName, bName) {
  if (!r) return ''
  const dg = digitsFor(r.b.median)
  const iqr = (d) => `${fmtNum(d.q1, dg)}–${fmtNum(d.q3, dg)}`
  const u = r.unit ? ` ${r.unit}` : ''
  const base = `${aName} ${r.label} 中位數 ${fmtNum(r.a.median, dg)}${u}（IQR ${iqr(r.a)}，n = ${r.a.n}），${bName} ${fmtNum(r.b.median, dg)}${u}（IQR ${iqr(r.b)}，n = ${r.b.n}）`
  if (r.p == null) return `${base}。`
  const st = `Mann–Whitney U = ${fmtNum(r.U, 1)}，${pText(r.p)}，${qText(r.q)}，r = ${rhoText(r.r)}`
  if (r.p >= 0.05) return `${base}，兩組無顯著差異（${st}）。`
  const mean = comp(r.r > 0 ? hiOf(r.key) : loOf(r.key))
  return `${base}，${aName} 顯著${r.r > 0 ? '較高' : '較低'}（${st}）${mean ? `，即 ${aName} ${mean}` : ''}${r.q >= 0.05 ? '；FDR 校正後未達顯著，宜視為探索性結果' : ''}。`
}

const captions = computed(() => {
  const c = {}
  const N = withIcope.value.length
  if (N) {
    const pos = domainRows.value.filter((d) => d.n)
    const zero = domainRows.value.filter((d) => !d.n).map((d) => d.zh)
    const top = pos[0]
    c.icope = `${N} 位受試者中，${icopePos.value.length} 位（${pct(icopePos.value.length, N).toFixed(1)}%）至少一個 ICOPE 領域篩檢陽性` +
      (pos.length ? `；陽性率最高的是${pos.slice(0, 3).map((d) => `${d.zh}（${d.n} 位，${d.pct.toFixed(1)}%）`).join('、')}` : '') +
      (zero.length ? `，${zero.join('、')}無人陽性` : '') +
      (top ? `，代表此族群內在能力的下降以${top.zh}為主` : '') +
      (posCountDist.value.length > 2 ? `；有 ${withIcope.value.filter((s) => s.nPos >= 2).length} 位同時有兩個以上領域陽性` : '') + '。'
  }
  const G = withGeno.value.length
  if (G) {
    const g = (k) => byApoe.value[k].length
    const small = ['ε2 carrier', 'ε4 carrier'].filter((k) => g(k) < 3)
    c.apoe = `${G} 位有 APOE 基因型的受試者中，ε3/ε3 ${g('ε3/ε3')} 位（${pct(g('ε3/ε3'), G).toFixed(1)}%）、ε2 carrier ${g('ε2 carrier')} 位（${pct(g('ε2 carrier'), G).toFixed(1)}%）、ε4 carrier ${g('ε4 carrier')} 位（${pct(g('ε4 carrier'), G).toFixed(1)}%）` +
      (small.length ? `；${small.join('、')} 人數過少（< 3 人），無法進行統計比較，相關結果僅供描述。` : '。')
  }
  c.icopeCmp = cmpCaption(icopeCmp.value, 'ICOPE 陽性者', 'ICOPE 陰性者', '內在能力有下降')
  c.icopeBox = boxCaption(icopeSel.value, 'ICOPE 陽性者', '陰性者')
  if (apoeCur.value) {
    c.apoeCmp = cmpCaption(apoeCur.value.rows, `APOE ${apoeCur.value.grp}`, 'ε3/ε3 者', `帶有 APOE ${apoeCur.value.grp.replace(' carrier', '')} 基因`)
    c.apoeBox = boxCaption(apoeRow.value, apoeCur.value.grp, 'ε3/ε3')
  }
  const pairs = corr.value.pairs
  if (pairs.length) {
    const sig = sigPairs.value
    const picks = sig.filter((p) => !isTrivialPair(p.a.key, p.b.key)).slice(0, 3)
    const sent = picks.map((p) => {
      const hiA = hiOf(p.a.key), mB = p.rho > 0 ? hiOf(p.b.key) : loOf(p.b.key)
      return `${p.a.label} 越高的人，${p.b.label} 往往也越${p.rho > 0 ? '高' : '低'}（ρ = ${rhoText(p.rho)}，${qText(p.q)}）` +
        (hiA && mB ? `，也就是${hiA}的人，${mB}` : '')
    })
    c.corr = `${markers.value.length} 項血液生物標記之間共 ${pairs.length} 組配對（n = ${withBlood.value.length}），${sig.length} 組在 FDR 校正後仍顯著（q < .05）` +
      (sent.length ? `。最強的幾組相關為：${sent.join('；')}。相關性不代表因果關係，需縱貫資料進一步確認。` : '，生物標記之間沒有明確的相關。')
  }
  return c
})

// ---------- 匯出 ----------
const safe = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, '_')
async function exportPng(svgEl, name) {
  if (!svgEl) return ElMessage.error('找不到圖表，請稍後再試')
  try {
    await svgToPng(svgEl, `受試者指標分析_${safe(name)}_500dpi.png`, 500)
  } catch (e) {
    ElMessage.error('圖片產生失敗：' + e.message)
  }
}

const r4 = (v) => (v == null || !Number.isFinite(v) ? '' : Math.round(v * 1e4) / 1e4)
const r3p = (v) => (v == null ? '' : v < 0.001 ? '<.001' : Number(v.toFixed(3)))

function cmpSheet(rows, aName, bName) {
  return [
    ['生物標記', '單位', `${aName} n`, `${aName} 中位數`, `${aName} Q1`, `${aName} Q3`, `${bName} n`, `${bName} 中位數`, `${bName} Q1`, `${bName} Q3`, 'Mann–Whitney U', 'p', 'q（BH-FDR）', 'rank-biserial r'],
    ...rows.map((r) => [r.label, r.unit, r.a.n, r4(r.a.median), r4(r.a.q1), r4(r.a.q3), r.b.n, r4(r.b.median), r4(r.b.q1), r4(r.b.q3), r4(r.U), r3p(r.p), r3p(r.q), r4(r.r)])
  ]
}

async function downloadExcel() {
  downloading.value = true
  try {
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()
    const add = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = (widths || aoa[0].map(() => 14)).map((w) => ({ wch: w }))
      XLSX.utils.book_append_sheet(wb, ws, name)
    }
    add('樣本概況', [
      ['項目', '數值'],
      ['時間點', tp.value], ['受試者人數', list.value.length], ['有 ICOPE 資料', withIcope.value.length],
      ['ICOPE 陽性（任一領域）', `${icopePos.value.length}（${pct(icopePos.value.length, withIcope.value.length).toFixed(1)}%）`],
      ['有 APOE 基因型', withGeno.value.length], ...APOE_GROUPS.map((g) => [g, byApoe.value[g].length]),
      ['有抽血資料', withBlood.value.length], ['生物標記項數', markers.value.length], ['來源檔案', data.value.fileName]
    ], [26, 40])
    add('ICOPE領域', [['領域', 'Domain', '陽性人數', '有效人數', '陽性率（%）'], ...domainRows.value.map((d) => [d.zh, d.en, d.n, d.N, Number(d.pct.toFixed(1))]),
      [], ['陽性領域數', '人數'], ...posCountDist.value.map((c) => [c.k, c.n])], [14, 14, 10, 10, 12])
    add('APOE基因型', [['基因型', '分組', '人數', '%'], ...genoRows.value.map((g) => [g.g, g.grp, g.n, Number(g.pct.toFixed(1))]),
      [], ['沒有基因型資料', noGenoIds.value.join('、')]], [16, 14, 8, 8])
    add('描述統計', [['生物標記', '單位', 'n', '中位數', 'Q1', 'Q3', '平均', 'SD', '最小', '最大'],
      ...descRows.value.map((r) => [r.label, r.unit, r.d.n, r4(r.d.median), r4(r.d.q1), r4(r.d.q3), r4(r.d.mean), r4(r.d.sd), r4(r.d.min), r4(r.d.max)])])
    add('ICOPE陽性vs陰性', cmpSheet(icopeCmp.value, 'ICOPE陽性', 'ICOPE陰性'))
    for (const c of apoeCmps.value) add(`APOE_${c.grp.replace(' carrier', '')}vsε3ε3`, cmpSheet(c.rows, c.grp, 'ε3/ε3'))
    add('Spearman相關', [['指標 A', '指標 B', 'n', 'Spearman ρ', 'p', 'q（BH-FDR）'],
      ...[...corr.value.pairs].sort((a, b) => a.p - b.p).map((p) => [p.a.label, p.b.label, p.n, r4(p.rho), r3p(p.p), r3p(p.q)])], [12, 12, 6, 12, 10, 12])
    add('相關矩陣ρ', [['', ...corr.value.labels], ...corr.value.labels.map((l, i) => [l, ...corr.value.labels.map((_, j) => (i === j ? 1 : r4(corr.value.cells[i][j]?.rho)))])])
    const cap = captions.value
    add('圖說', [['圖表', '圖說'],
      ['ICOPE 各領域陽性率', cap.icope || ''], ['APOE 基因型分布', cap.apoe || ''],
      ['ICOPE 陽性 vs 陰性（全部指標）', cap.icopeCmp || ''], [`ICOPE：${labelOf(icopeMarker.value)}`, cap.icopeBox || ''],
      ...(apoeCur.value ? [[`APOE ${apoeCur.value.grp} vs ε3/ε3（全部指標）`, cap.apoeCmp || ''], [`APOE：${labelOf(apoeMarker.value)}`, cap.apoeBox || '']] : []),
      ['生物標記相關矩陣', cap.corr || ''],
      ...(ratioCheck.value ? [['資料提醒', `Excel 中的 Aβ42/40 比值與 Aβ42 ÷ Aβ40 不一致（${ratioCheck.value.bad}/${ratioCheck.value.n} 位相差 > 5%）${ratioCheck.value.rounded ? '，且 Excel 比值只保留到小數第 3 位' : ''}，分析沿用 Excel 原本的比值。`]] : [])
    ], [34, 120])
    add('整理後資料', [
      ['編號', ...ICOPE_DOMAINS.map(([en, zh]) => `ICOPE ${zh}`), 'ICOPE 陽性領域數', 'ICOPE 分組', 'APOE 基因型', 'APOE 分組', ...markers.value.map((m) => (m.unit ? `${m.label}（${m.unit}）` : m.label))],
      ...list.value.map((s) => [s.id, ...ICOPE_DOMAINS.map(([en]) => s.icope?.[en] ?? ''), s.nPos ?? '', s.nPos == null ? '' : s.nPos > 0 ? '陽性' : '陰性',
        s.genotype || '', apoeGroup(s.genotype) || '', ...markers.value.map((m) => s.bm[m.key] ?? '')])
    ])
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    const d = new Date()
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    saveBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `受試者指標分析_${tp.value}_分析結果_${ymd}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}

// ---------- 單一表格下載（Word 表格＋圖說／Excel） ----------
const dlBusy = ref(false)
const pq = (v) => (v == null ? '—' : v < 0.001 ? '<.001' : v.toFixed(3).replace(/^0/, ''))
function cmpWordRows(rows) {
  return rows.map((r) => {
    const dg = digitsFor(r.b.median ?? r.a.median)
    const c = (d) => (d.n ? `${fmtNum(d.median, dg)} [${fmtNum(d.q1, dg)}–${fmtNum(d.q3, dg)}]` : '—')
    return [r.unit ? `${r.label}（${r.unit}）` : r.label, String(r.a.n || 0), c(r.a), String(r.b.n || 0), c(r.b), r.U == null ? '—' : fmtNum(r.U, 1), r.r == null ? '—' : rhoText(r.r), pq(r.p), pq(r.q)]
  })
}
const cmpHeaders = (a, b) => ['生物標記', `${a} n`, `${a} 中位數 [IQR]`, `${b} n`, `${b} 中位數 [IQR]`, 'U', 'r', 'p', 'q']

function tableSpec(kind) {
  const cap = captions.value
  if (kind === 'apoe') {
    return {
      title: 'APOE 基因型分布', file: 'APOE基因型分布', caption: cap.apoe,
      note: `n = ${withGeno.value.length}${noGenoIds.value.length ? `（${noGenoIds.value.length} 位沒有基因型資料：${noGenoIds.value.join('、')}）` : ''}`,
      headers: ['基因型', '分組', '人數', '%'], numFrom: 2,
      rows: genoRows.value.map((g) => [g.g, g.grp, String(g.n), g.pct.toFixed(1)]),
      aoa: [['基因型', '分組', '人數', '%'], ...genoRows.value.map((g) => [g.g, g.grp, g.n, Number(g.pct.toFixed(1))])]
    }
  }
  if (kind === 'desc') {
    return {
      title: '血液生物標記描述統計', file: '血液生物標記描述統計', landscape: true,
      note: `有抽血資料者 n = ${withBlood.value.length}`,
      headers: ['生物標記', '單位', 'n', '中位數', 'IQR', '平均 ± SD', '最小–最大'], numFrom: 2,
      rows: descRows.value.map((r) => [r.label, r.unit || '—', String(r.d.n), fmtNum(r.d.median, r.dg), `${fmtNum(r.d.q1, r.dg)}–${fmtNum(r.d.q3, r.dg)}`,
        `${fmtNum(r.d.mean, r.dg)} ± ${fmtNum(r.d.sd, r.dg)}`, `${fmtNum(r.d.min, r.dg)}–${fmtNum(r.d.max, r.dg)}`]),
      aoa: [['生物標記', '單位', 'n', '中位數', 'Q1', 'Q3', '平均', 'SD', '最小', '最大'],
        ...descRows.value.map((r) => [r.label, r.unit, r.d.n, r4(r.d.median), r4(r.d.q1), r4(r.d.q3), r4(r.d.mean), r4(r.d.sd), r4(r.d.min), r4(r.d.max)])]
    }
  }
  if (kind === 'icope') {
    return {
      title: 'ICOPE 陽性 vs 陰性：血液生物標記比較', file: 'ICOPE陽性vs陰性', caption: cap.icopeCmp, landscape: true,
      note: 'Mann–Whitney U 檢定；q 為 Benjamini–Hochberg FDR 校正；r 為 rank-biserial 效果量（r > 0 代表陽性組較高）',
      headers: cmpHeaders('陽性', '陰性'), rows: cmpWordRows(icopeCmp.value), aoa: cmpSheet(icopeCmp.value, 'ICOPE陽性', 'ICOPE陰性')
    }
  }
  if (kind === 'apoeCmp' && apoeCur.value) {
    const g = apoeCur.value.grp
    return {
      title: `APOE ${g} vs ε3/ε3：血液生物標記比較`, file: `APOE_${g.replace(' carrier', '')}vsε3ε3`, caption: cap.apoeCmp, landscape: true,
      note: `Mann–Whitney U 檢定；q 為 Benjamini–Hochberg FDR 校正；r 為 rank-biserial 效果量（r > 0 代表 ${g} 較高）`,
      headers: cmpHeaders(g, 'ε3/ε3'), rows: cmpWordRows(apoeCur.value.rows), aoa: cmpSheet(apoeCur.value.rows, g, 'ε3/ε3')
    }
  }
  if (kind === 'corr') {
    return {
      title: 'FDR 校正後顯著的生物標記相關（q < .05）', file: '生物標記顯著相關', caption: cap.corr,
      note: `Spearman 等級相關；${corr.value.pairs.length} 組配對以 Benjamini–Hochberg FDR 校正`,
      headers: ['指標 A', '指標 B', 'n', 'ρ', 'p', 'q'], numFrom: 2,
      rows: sigPairs.value.map((p) => [p.a.label, p.b.label, String(p.n), rhoText(p.rho), pq(p.p), pq(p.q)]),
      aoa: [['指標 A', '指標 B', 'n', 'Spearman ρ', 'p', 'q（BH-FDR）'], ...sigPairs.value.map((p) => [p.a.label, p.b.label, p.n, r4(p.rho), r3p(p.p), r3p(p.q)])]
    }
  }
  return null
}

async function dlTable(kind, fmt) {
  const t = tableSpec(kind)
  if (!t) return
  dlBusy.value = true
  try {
    const name = `受試者指標分析_${tp.value}_${t.file}`
    if (fmt === 'word') {
      const [D, X] = await Promise.all([import('docx'), import('@/lib/exportDocx')])
      const doc = X.buildSimpleTableDoc(D, { title: t.title, headers: t.headers, rows: t.rows, caption: t.caption || '', note: t.note || '', numFrom: t.numFrom ?? 1, landscape: !!t.landscape })
      saveBlob(await D.Packer.toBlob(doc), `${name}.docx`)
    } else {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet([...t.aoa, ...(t.caption ? [[], ['圖說', t.caption]] : [])])
      ws['!cols'] = t.aoa[0].map((_, i) => ({ wch: i === 0 ? 16 : 13 }))
      XLSX.utils.book_append_sheet(wb, ws, t.file.slice(0, 31))
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
      saveBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`)
    }
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    dlBusy.value = false
  }
}

const TableDl = (props, { emit }) => h('div', { class: 'tbl-dl' }, [
  h('button', { class: 'png', disabled: props.busy, title: '下載 Word 表格（含圖說）', onClick: () => emit('word') }, 'Word'),
  h('button', { class: 'png', disabled: props.busy, title: '下載 Excel 表格', onClick: () => emit('excel') }, 'Excel')
])
TableDl.props = ['busy']
TableDl.emits = ['word', 'excel']

function scrollTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ---------- 比較表（小元件） ----------
const CompareTable = (props, { emit }) => {
  const sel = props.selected
  const th = (t, cls) => h('th', { class: cls }, t)
  return h('div', { class: 'table-wrap' }, h('table', { class: 'cmp-table' }, [
    h('thead', h('tr', [th('生物標記'), th(`${props.aName} 中位數 [IQR]`, 'num'), th(`${props.bName} 中位數 [IQR]`, 'num'), th('r', 'num'), th('p', 'num'), th('q', 'num')])),
    h('tbody', props.rows.map((r) => {
      const dg = digitsFor(r.b.median ?? r.a.median)
      const cell = (d) => (d.n ? `${fmtNum(d.median, dg)} [${fmtNum(d.q1, dg)}–${fmtNum(d.q3, dg)}]` : '—')
      return h('tr', { class: { picked: r.key === sel, sig: r.p != null && r.p < 0.05 }, onClick: () => emit('pick', r.key), title: '點選看這項指標的分布圖' }, [
        h('td', [h('strong', r.label), r.unit ? h('span', { class: 'unit' }, ` ${r.unit}`) : null]),
        h('td', { class: 'num' }, cell(r.a)), h('td', { class: 'num' }, cell(r.b)),
        h('td', { class: 'num' }, r.r == null ? '—' : rhoText(r.r)),
        h('td', { class: 'num' }, r.p == null ? '人數不足' : r.p < 0.001 ? '<.001' : r.p.toFixed(3).replace(/^0/, '')),
        h('td', { class: 'num' }, r.q == null ? '—' : r.q < 0.001 ? '<.001' : r.q.toFixed(3).replace(/^0/, ''))
      ])
    }))
  ]))
}
CompareTable.props = ['rows', 'aName', 'bName', 'selected']
CompareTable.emits = ['pick']
</script>

<style scoped>
.empty { min-height: 220px; }
.rpt .tbl-dl { display: flex; gap: 6px; }
.rpt .card-head.end { justify-content: flex-end; margin-bottom: 6px; }
.rpt .grid-cmp { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 18px; align-items: start; }
@media (max-width: 1100px) { .rpt .grid-cmp { grid-template-columns: 1fr; } }
.rpt .mini-table { margin-top: 10px; width: auto; }
.rpt .mini-table th, .rpt .mini-table td { padding: 4px 12px; }
.rpt .foot { margin: 8px 0 0; font-size: 12px; }
.rpt .callout.warn { border-left-color: #d97706; background: #fffbeb; }
.rpt .corr-list { max-height: 520px; overflow-y: auto; }
.rpt tr.trivial td { color: var(--text-light); }
.rpt :deep(.cmp-table tbody tr) { cursor: pointer; }
.rpt :deep(.cmp-table tr.sig td) { color: #166534; font-weight: 600; }
.rpt :deep(.cmp-table tr.picked td) { background: #eef2ff; }
.rpt :deep(.hero-actions .el-upload) { display: inline-flex; }
</style>
