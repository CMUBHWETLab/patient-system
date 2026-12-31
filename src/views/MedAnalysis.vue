<template>
  <div class="rpt">
    <!-- ================= HERO ================= -->
    <section class="hero">
      <div class="hero-top">
        <div class="hero-text">
          <div class="hero-kicker">Polypharmacy · Beers 2023 PIM · FRIDs · Drug-Class Co-prescription</div>
          <h1>受試者多重用藥統計分析</h1>
          <p v-if="all.length" class="hero-sub">
            針對
            <template v-for="(g, i) in groupsAll" :key="g"><strong>{{ g }}</strong>（N = {{ byGroupAll[g].length }}）{{ i < groupsAll.length - 1 ? '、' : '' }}</template>
            共 <strong>{{ all.length }} 位受試者</strong>、<strong>{{ totalRx }} 筆處方</strong>（{{ uniqueDrugs }} 種藥物），比較多重用藥負荷、嚴重度分級、藥理類別盛行率與 Beers 2023 潛在不當用藥（PIM）。
          </p>
          <p v-else class="hero-sub">資料來自「受試者用藥清單」。請先到用藥清單匯入用藥 Excel，這裡會自動產生統計報告與圖表。</p>
        </div>
        <div class="hero-actions">
          <button class="hbtn primary" @click="router.push('/patients')"><el-icon><List /></el-icon>受試者用藥清單</button>
          <button v-if="all.length" class="hbtn" :disabled="downloading" @click="downloadExcel"><el-icon><Download /></el-icon>下載分析表格</button>
        </div>
      </div>
      <div v-if="all.length" class="hero-meta">
        <span v-for="g in groupsAll" :key="g" class="hero-pill"><i class="dot" :style="{ background: colorOf(g) }" />{{ g }}：N = {{ byGroupAll[g].length }}</span>
        <span class="hero-pill">藥物字典：{{ DICT_SIZE }} 種標準藥名・{{ CLASS_ORDER.length }} 類</span>
        <span class="hero-pill">統計：Kruskal–Wallis・Mann–Whitney（BH）・Fisher・χ²・Spearman ρ</span>
      </div>
    </section>

    <div v-if="loading" v-loading="true" class="card empty" />
    <div v-else-if="!all.length" class="card empty">
      <el-empty description="還沒有用藥資料。請先到「受試者用藥清單」匯入 Excel。" />
    </div>

    <template v-else>
      <!-- ================= 導覽列 ================= -->
      <div class="navbar">
        <div class="nav-groups">
          <span class="nav-label">分析樣本</span>
          <div class="seg-control">
            <button class="seg-btn" :class="{ active: sampleMode === 'all' }" @click="sampleMode = 'all'">全部（N = {{ allInGroups.length }}）</button>
            <button class="seg-btn" :class="{ active: sampleMode === 'nz' }" @click="sampleMode = 'nz'">僅有用藥者（N = {{ allInGroups.filter((p) => p.n_raw).length }}）</button>
          </div>
        </div>
        <nav class="nav-links">
          <a v-for="[id, text] in SECTIONS" :key="id" @click="scrollTo(id)">{{ text }}</a>
        </nav>
        <el-input v-model="dpiText" size="small" class="dpi-input" :placeholder="String(EXPORT_DPI)" clearable title="所有 PNG 下載的解析度；不填＝ 500 dpi">
          <template #prepend>PNG</template>
          <template #append>dpi</template>
        </el-input>
      </div>

      <!-- ================= KPI ================= -->
      <div class="kpi-grid">
        <div v-for="k in kpis" :key="k.label" class="kpi-card">
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-val" :style="{ color: k.color }">{{ k.val }}</div>
          <div class="kpi-sub">{{ k.sub }}</div>
        </div>
      </div>

      <!-- ================= 1. 定義與品質稽核 ================= -->
      <section id="m-sec-def" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">1</span>操作型定義與資料品質稽核</h2>
            <p class="section-desc">依 WHO 與 Masnoon et al. (2017) 的多重用藥定義；分析前先揭露資料特徵與限制</p>
          </div>
        </div>
        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">操作型定義（Operational Definitions）</h3>
            <p class="card-sub">處方品項數 = 用藥清單中每位受試者的藥物格數</p>
            <div class="table-wrap">
              <table>
                <thead><tr><th>變項</th><th>定義與統計方法</th></tr></thead>
                <tbody>
                  <tr><td><strong>多重用藥分級</strong></td><td>無（0–4 種）、中度（5–9 種）、高度（≥10 種）→ χ² 獨立性檢定</td></tr>
                  <tr><td><strong>二元門檻</strong></td><td>多重用藥 ≥5 種、高度多重用藥 ≥10 種 → Fisher 精確檢定（Freeman–Halton）</td></tr>
                  <tr><td><strong>處方負荷</strong></td><td>個人處方品項數（右偏分布）→ Kruskal–Wallis；兩兩比較 Mann–Whitney U，Benjamini–Hochberg 校正</td></tr>
                  <tr><td><strong>高風險用藥</strong></td><td>AGS Beers Criteria 2023 潛在不當用藥（PIM）、跌倒風險藥物（FRIDs）、同類重複用藥（≥2 種 BZD／抗憂鬱劑）</td></tr>
                  <tr><td><strong>藥理分類</strong></td><td>依藥物字典把藥名標準化並歸入 {{ CLASS_ORDER.length }} 類；字典查不到的藥列為「未分類」</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="card">
            <h3 class="card-title">資料品質稽核</h3>
            <p class="card-sub">解讀結果時需要一併說明的資料特徵（依目前資料自動產生）</p>
            <div v-for="(q, i) in qualityNotes" :key="i" class="callout" :class="q.tone"><strong>{{ q.title }}：</strong><span v-html="q.html" /></div>
          </div>
        </div>
      </section>

      <!-- ================= 2. 組間比較 ================= -->
      <section id="m-sec-cohort" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">2</span>各組用藥負荷與多重用藥嚴重度</h2>
            <p class="section-desc">{{ sampleMode === 'all' ? '主分析：全部受試者（沒有用藥視為 0 種）' : '敏感度分析：排除沒有用藥紀錄的受試者' }}</p>
          </div>
        </div>
        <div class="card">
          <h3 class="card-title">Table 1：各組用藥基線與組間比較</h3>
          <p class="card-sub">連續變項：平均 ± SD 與中位數 [Q1–Q3]，Kruskal–Wallis；類別變項：n（%），Fisher 精確檢定（分級用 χ²）</p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>變項</th>
                  <th v-for="g in groups" :key="g" class="num"><span class="badge" :style="{ background: bgOf(g), color: colorOf(g) }">{{ g }}</span><div class="muted">N = {{ byGroup[g].length }}</div></th>
                  <th class="num">合計<div class="muted">N = {{ sample.length }}</div></th>
                  <th class="num">p 值</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="r in table1" :key="r.label">
                  <tr :class="{ 'row-group-head': r.head }">
                    <td :colspan="r.head ? 1 : 1"><span :style="{ paddingLeft: r.indent ? '14px' : 0 }">{{ r.label }}</span></td>
                    <td v-for="(c, i) in r.cells" :key="i" class="num">{{ c }}</td>
                    <td class="num"><span v-if="r.p != null" class="badge" :class="r.p < 0.05 ? 'b-sig' : 'b-ns'">{{ fmtP(r.p) }}</span></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
          <p v-if="pairwise.length" class="muted" style="margin: 10px 0 0">
            處方品項數兩兩比較（Mann–Whitney U，BH 校正）：
            <template v-for="(pw, i) in pairwise" :key="pw.label">{{ pw.label }} {{ pEq(pw.p) }}{{ pw.p < 0.05 ? ' *' : '' }}{{ i < pairwise.length - 1 ? '；' : '' }}</template>
          </p>
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">多重用藥嚴重度分布（100% 堆疊圖）</h3>
                <p class="card-sub">χ² = {{ poly3Test?.chi2.toFixed(2) ?? '—' }}，df = {{ poly3Test?.df ?? '—' }}，{{ pEq(poly3Test?.p) }}</p>
              </div>
              <button class="png" @click="exportSvg(stackRef, '多重用藥分級')">PNG</button>
            </div>
            <div class="svg-box"><StackedBar100 ref="stackRef" :categories="POLY3" :rows="stackRows" /></div>
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">各組處方品項數：盒鬚圖＋受試者散佈點</h3>
                <p class="card-sub">虛線 = 多重用藥門檻 5 種與 10 種；Kruskal–Wallis H = {{ kw?.H.toFixed(2) ?? '—' }}，{{ pEq(kw?.p) }}</p>
              </div>
              <button class="png" @click="exportSvg(boxRef, '處方品項數')">PNG</button>
            </div>
            <div class="svg-box">
              <BoxSwarm ref="boxRef" :groups="boxGroups" label="處方品項數" unit="種" :digits="1" integer
                :ref-lines="[{ v: 5, label: '5 種', color: '#d97706' }, { v: 10, label: '10 種', color: '#be123c' }]" />
            </div>
          </div>
        </div>
      </section>

      <!-- ================= 3. 藥物類別 ================= -->
      <section id="m-sec-class" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">3</span>藥物類別盛行率與處方共現</h2>
            <p class="section-desc">各組至少使用一種該類藥物的人數比例；共現矩陣顯示哪些類別常一起開立</p>
          </div>
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">各組藥物類別盛行率與高風險指標（Fisher 精確檢定）</h3>
                <p class="card-sub">* p &lt; .05；滑過橫條可看人數</p>
              </div>
              <button class="png" @click="exportSvg(prevRef, '藥物類別盛行率')">PNG</button>
            </div>
            <div class="svg-box"><PrevalenceBars ref="prevRef" :groups="groups.map((g) => ({ name: g, color: colorOf(g) }))" :rows="prevRows" /></div>
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">10 大藥物類別共現矩陣</h3>
                <p class="card-sub">有無使用（0/1）的 Spearman ρ；正值 = 常一起開立</p>
              </div>
              <button class="png" @click="exportSvg(heatRef, '藥物類別共現矩陣')">PNG</button>
            </div>
            <div class="svg-box"><CorrHeatmap ref="heatRef" :labels="coLabels" :cells="coCells" /></div>
          </div>
        </div>
      </section>

      <!-- ================= 4. 高頻處方 ================= -->
      <section id="m-sec-top" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">4</span>高頻處方藥物排行</h2>
            <p class="section-desc">依開立人數排序（同一人重複登錄只算一次）；標示 Beers 2023 PIM 與跌倒風險藥物（FRID）</p>
          </div>
          <div class="seg-control">
            <button v-for="g in ['全部', ...groups]" :key="g" class="seg-btn" :class="{ active: topGroup === g }" @click="topGroup = g">{{ g }}</button>
          </div>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>標準化藥名</th><th>藥理分類</th><th class="num">開立人數（盛行率）</th><th>風險標記</th></tr></thead>
              <tbody>
                <tr v-for="(d, i) in topDrugs" :key="d.drug">
                  <td class="num">{{ i + 1 }}</td>
                  <td><strong>{{ d.drug }}</strong></td>
                  <td><span class="med-pill" :style="pillStyle(d.cls)">{{ CLASS_INFO[d.cls].label }}</span></td>
                  <td class="num"><strong>{{ d.n }}</strong> / {{ topDenom }}（{{ ((100 * d.n) / topDenom).toFixed(1) }}%）</td>
                  <td>
                    <span v-if="d.pim" class="badge b-pim">Beers PIM</span>
                    <span v-if="d.frid" class="badge b-frid">FRID</span>
                    <span v-if="!d.pim && !d.frid" class="muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ================= 5. 逐筆檢視 ================= -->
      <section id="m-sec-explorer" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">5</span>受試者逐筆處方檢視</h2>
            <p class="section-desc">藥物依藥理類別著色，PIM 另外標示；可依組別、分級、風險條件與藥名篩選</p>
          </div>
        </div>
        <div class="card">
          <div class="chart-head">
            <el-select v-model="expGroup" placeholder="全部組別" size="small" style="width: 120px"><el-option label="全部組別" value="" /><el-option v-for="g in groups" :key="g" :label="g" :value="g" /></el-select>
            <el-select v-model="expPoly" placeholder="全部分級" size="small" style="width: 170px"><el-option label="全部分級" value="" /><el-option v-for="c in POLY3" :key="c.key" :label="c.label" :value="c.key" /></el-select>
            <el-select v-model="expFlag" placeholder="全部受試者" size="small" style="width: 170px">
              <el-option label="全部受試者" value="" />
              <el-option label="有 Beers PIM" value="pim" />
              <el-option label="重複 BZD（≥2）" value="dup_bzd" />
              <el-option label="重複抗憂鬱（≥2）" value="dup_adep" />
              <el-option label="同一藥重複登錄" value="within" />
              <el-option label="有未分類藥物" value="unknown" />
              <el-option label="沒有用藥紀錄" value="zero" />
            </el-select>
            <el-input v-model="expQuery" size="small" clearable placeholder="搜尋編號或藥名" style="width: 200px" />
            <span class="spacer" />
            <span class="muted">符合條件：{{ explorerRows.length }} / {{ sample.length }} 人</span>
          </div>
          <div class="table-wrap explorer">
            <table>
              <thead><tr><th>編號</th><th>組別</th><th class="num">品項 / 唯一藥</th><th>分級</th><th class="num">PIM / FRID</th><th>處方明細</th></tr></thead>
              <tbody>
                <tr v-for="s in explorerRows" :key="s.id">
                  <td class="num"><strong>{{ s.id }}</strong></td>
                  <td><span class="badge" :style="{ background: bgOf(s.group), color: colorOf(s.group) }">{{ s.group }}</span></td>
                  <td class="num">{{ s.n_raw }} / {{ s.n_uniq }}</td>
                  <td>
                    <span class="badge" :style="{ background: POLY_BY_KEY[s.poly3].color + '22', color: POLY_BY_KEY[s.poly3].color }">{{ POLY_BY_KEY[s.poly3].short }}</span>
                    <div class="flags">
                      <span v-if="s.dup_bzd" class="badge b-ad">重複BZD</span>
                      <span v-if="s.dup_adep" class="badge b-lld">重複抗憂鬱</span>
                      <span v-if="s.has_within_dup" class="badge b-pim">同藥重複</span>
                    </div>
                  </td>
                  <td class="num">{{ s.n_pim }} / {{ s.n_frid }}</td>
                  <td>
                    <span v-if="!s.meds.length" class="muted"><i>（沒有用藥紀錄）</i></span>
                    <span v-for="(m, i) in s.meds" :key="i" class="med-pill" :style="pillStyle(m.cls)" :title="`${m.raw}｜${CLASS_INFO[m.cls].label}`">
                      {{ m.raw }}<span v-if="m.pim" class="tag-pim">PIM</span>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="callout warn">
          <strong>未包含的分析：</strong>原報告第 3–4 節的多項／順序羅吉斯迴歸、負二項迴歸與 Leave-One-Class-Out 去耦合模型需要年齡、性別等共變項並以 R 擬合，這裡不自動計算；上方檢定為描述性的組間比較。
        </div>
      </section>

      <!-- ================= 6. Mantel 相關性檢定 ================= -->
      <section id="m-sec-mantel" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">6</span>Mantel 相關性檢定</h2>
            <p class="section-desc">依受試者編號對應首頁的腕動儀資料（第 1 次量測）與「受試者量表分析」的 baseline 總分，檢定「用藥組成越相似的人，腕動儀／量表表現是否也越接近」</p>
          </div>
        </div>
        <div v-if="linkLoading" v-loading="true" class="card empty" />
        <div v-else-if="!mTargets.length" class="callout">沒有可對應的腕動儀或量表資料。請先到「首頁」上傳配戴 Excel、或到「受試者量表分析」上傳量表 Excel，編號需與用藥清單相同。</div>
        <MantelCard v-else title="用藥組成 × 腕動儀指標與量表" :sub="`右上三角：腕動儀指標與量表總分之間的 Spearman ρ（n = ${mSubjects.length}）；左側節點為各組的用藥組成（Jaccard）與用藥負荷；線色＝p、粗細＝r`"
          file="受試者藥物分析" :subjects="mSubjects" :sets="mSets" :targets="mTargets" node-name="用藥面向" target-name="腕動儀／量表指標" population="有用藥紀錄的受試者" />
      </section>

      <!-- ================= 7. 個別軌跡 ================= -->
      <section id="m-sec-spag" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">7</span>個別軌跡（Spaghetti plot）：依多重用藥分級</h2>
            <p class="section-desc">依編號對應「受試者量表分析」的時間序列，每人一條線（x 軸為實際距 baseline 天數），依多重用藥分級上色，每級各畫一條中位數線</p>
          </div>
          <div v-if="spOpts.length" class="seg-control">
            <button v-for="o in spOpts" :key="o.id" class="seg-btn" :class="{ active: spCur?.id === o.id }" @click="spSel = o.id">{{ o.title }}</button>
          </div>
        </div>
        <div v-if="linkLoading" v-loading="true" class="card empty" />
        <div v-else-if="!spCur" class="callout">沒有可對應的量表時間序列。請先到「受試者量表分析」上傳量表 Excel，編號需與用藥清單相同。</div>
        <div v-else class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">{{ spCur.title }}：{{ spCur.v.label }} 個別軌跡（依多重用藥分級）</h3>
              <p class="card-sub">n = {{ spCur.subjects.length }}（同時有用藥紀錄與量表資料）；虛線為各時間點的中位天數</p>
            </div>
            <button class="png" @click="exportSvg(spRef, `個別軌跡_${spCur.file}_多重用藥分級`)">PNG</button>
          </div>
          <div class="svg-box">
            <SpaghettiPlot ref="spRef" :subjects="spCur.subjects" :refs="spCur.refs" :label="spCur.v.label" unit="分" :digits="1" :groups="spGroups" legend-title="多重用藥分級" />
          </div>
          <FigCaption :text="spCaption" />
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Download, List } from '@element-plus/icons-vue'
import BoxSwarm from '@/components/report/BoxSwarm.vue'
import FigCaption from '@/components/report/FigCaption.vue'
import MantelCard from '@/components/report/MantelCard.vue'
import SpaghettiPlot from '@/components/report/SpaghettiPlot.vue'
import { loadLinked, scaleBaselineByKey, scaleSeriesList, watchByKey, wearMinSetting, clinicalSets } from '@/lib/linked'
import { spaghettiCaption } from '@/lib/spaghetti'
import * as S from '@/lib/scales'
import { METRICS, subjectKey } from '@/lib/watchStats'
import CorrHeatmap from '@/components/report/CorrHeatmap.vue'
import PrevalenceBars from '@/components/report/PrevalenceBars.vue'
import StackedBar100 from '@/components/report/StackedBar100.vue'
import { api } from '@/api'
import { groupOfCode } from '@/lib/meds'
import { spearman } from '@/lib/corr'
import { svgToPng } from '@/lib/svgPng'
import { esc } from '@/lib/svgTip'
import { saveBlob } from '@/lib/download'
import { DPI_MAX, DPI_MIN, EXPORT_DPI } from '@/composables/useSmallMultiples'
import DICT from '@/lib/drugDict.json'
import {
  CLASS_INFO, CLASS_ORDER, POLY3, bh, chiSquareTest, fisherExact2xK, kruskalWallis, mannWhitney, profileOf, quantile
} from '@/lib/polypharmacy'
import '@/styles/report.css'

const router = useRouter()
const DICT_SIZE = Object.keys(DICT.drugs).length
const POLY_BY_KEY = Object.fromEntries(POLY3.map((c) => [c.key, c]))

// 組別顏色（與首頁、原報告一致）；MOHWB 是對照組，排第一
const GROUP_ORDER = ['MOHWB', 'LLD', 'AD']
const GROUP_COLOR = { MOHWB: '#0d9488', LLD: '#4f46e5', AD: '#be123c' }
const GROUP_BG = { MOHWB: '#ccfbf1', LLD: '#e0e7ff', AD: '#ffe4e6' }
const colorOf = (g) => GROUP_COLOR[g] || '#64748b'
const bgOf = (g) => GROUP_BG[g] || '#f1f5f9'

const SECTIONS = [['m-sec-def', '1. 定義與稽核'], ['m-sec-cohort', '2. 組間比較'], ['m-sec-class', '3. 藥物類別'], ['m-sec-top', '4. 高頻處方'], ['m-sec-explorer', '5. 逐筆檢視'], ['m-sec-mantel', '6. Mantel'], ['m-sec-spag', '7. 個別軌跡']]
const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

// ---------------- 資料 ----------------
const records = ref([])
const loading = ref(true)
async function load() {
  try {
    records.value = await api.list('patient_meds')
  } catch (e) {
    ElMessage.error('讀取用藥資料失敗：' + e.message)
  } finally {
    loading.value = false
  }
}
const onVisible = () => { if (document.visibilityState === 'visible') load() }
onMounted(() => { load(); document.addEventListener('visibilitychange', onVisible) })
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))

const all = computed(() =>
  records.value
    .map((r) => profileOf(r, groupOfCode(r.subject_code)))
    .sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }))
)
const groupsAll = computed(() => [...GROUP_ORDER, '其他'].filter((g) => all.value.some((p) => p.group === g)))
const byGroupAll = computed(() => Object.fromEntries(groupsAll.value.map((g) => [g, all.value.filter((p) => p.group === g)])))
const totalRx = computed(() => all.value.reduce((s, p) => s + p.n_raw, 0))
const uniqueDrugs = computed(() => new Set(all.value.flatMap((p) => p.meds.map((m) => m.drug))).size)

// 統計只用三個研究組（編號對不上的「其他」不納入）
const allInGroups = computed(() => all.value.filter((p) => GROUP_ORDER.includes(p.group)))
const sampleMode = ref('all')
const sample = computed(() => (sampleMode.value === 'nz' ? allInGroups.value.filter((p) => p.n_raw > 0) : allInGroups.value))
const groups = computed(() => GROUP_ORDER.filter((g) => sample.value.some((p) => p.group === g)))
const byGroup = computed(() => Object.fromEntries(groups.value.map((g) => [g, sample.value.filter((p) => p.group === g)])))

// ---------------- 格式 ----------------
const pct = (n, N) => (N ? ((100 * n) / N).toFixed(1) : '0.0')
const nPct = (n, N) => `${n}（${pct(n, N)}%）`
const fmtP = (p) => (p == null || !Number.isFinite(p) ? '—' : p < 0.001 ? '< .001' : p.toFixed(3).replace(/^0/, ''))
const pEq = (p) => (p == null || !Number.isFinite(p) ? 'p = —' : p < 0.001 ? 'p < .001' : `p = ${fmtP(p)}`)
const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length
const sd = (xs) => (xs.length > 1 ? Math.sqrt(xs.reduce((s, v) => s + (v - mean(xs)) ** 2, 0) / (xs.length - 1)) : 0)
const meanSd = (xs) => (xs.length ? `${mean(xs).toFixed(1)} ± ${sd(xs).toFixed(1)}` : '—')
const medIqr = (xs) => {
  if (!xs.length) return '—'
  const s = [...xs].sort((a, b) => a - b)
  const f = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1))
  return `${f(quantile(s, 0.5))} [${f(quantile(s, 0.25))}–${f(quantile(s, 0.75))}]`
}
const pillStyle = (cls) => {
  const c = CLASS_INFO[cls] || CLASS_INFO.Unclassified
  return { background: c.bg, color: c.color, borderColor: c.border }
}

// ---------------- KPI ----------------
const kpis = computed(() => {
  const S = sample.value
  const N = S.length
  const cnt = (f) => S.filter(f).length
  const rx = S.map((p) => p.n_raw)
  return [
    { label: '分析人數', val: N, sub: groups.value.map((g) => `${g} ${byGroup.value[g].length}`).join('・') },
    { label: '多重用藥（≥5 種）', val: `${pct(cnt((p) => p.n_raw >= 5), N)}%`, sub: `${cnt((p) => p.n_raw >= 5)} 人；平均 ${rx.length ? mean(rx).toFixed(1) : '—'} 種`, color: '#d97706' },
    { label: '高度多重用藥（≥10 種）', val: `${pct(cnt((p) => p.n_raw >= 10), N)}%`, sub: `${cnt((p) => p.n_raw >= 10)} 人`, color: '#be123c' },
    { label: 'Beers 2023 PIM ≥1', val: `${pct(cnt((p) => p.n_pim > 0), N)}%`, sub: `${cnt((p) => p.n_pim > 0)} 人至少一種潛在不當用藥`, color: '#9f1239' },
    { label: 'BZD / Z-drugs 使用', val: `${pct(cnt((p) => p.classes.has('BZD_Z')), N)}%`, sub: `${cnt((p) => p.classes.has('BZD_Z'))} 人；重複 BZD ${cnt((p) => p.dup_bzd)} 人`, color: '#991b1b' }
  ]
})

// ---------------- 資料品質稽核 ----------------
const qualityNotes = computed(() => {
  const notes = []
  const A = all.value
  const zero = A.filter((p) => !p.n_raw)
  if (zero.length) {
    const per = groupsAll.value.map((g) => { const z = byGroupAll.value[g].filter((p) => !p.n_raw).length; return z ? `${g} ${z} 人（${pct(z, byGroupAll.value[g].length)}%）` : null }).filter(Boolean)
    notes.push({ tone: 'warn', title: `沒有用藥紀錄 ${zero.length} 人（${pct(zero.length, A.length)}%）`, html: `${per.join('、')}。主分析視為 0 種用藥；可切換上方「僅有用藥者」做敏感度分析。` })
  }
  // 不同受試者的用藥完全相同（可能是重複登錄）
  const sig = new Map()
  for (const p of A) {
    if (p.n_raw < 1) continue
    const k = p.meds.map((m) => m.raw.toLowerCase()).sort().join('|')
    sig.set(k, [...(sig.get(k) || []), p])
  }
  const same = [...sig.values()].filter((l) => l.length > 1 && l.some((p) => p.group !== l[0].group))
  if (same.length) {
    const txt = same.slice(0, 6).map((l) => `${l.map((p) => `<b>${esc(p.id)}</b>`).join(' ≡ ')}（${l[0].n_raw} 藥）`).join('、')
    notes.push({ tone: 'rose', title: `跨組用藥完全相同 ${same.length} 組`, html: `${txt}${same.length > 6 ? '…' : ''}。請確認是否為同一人在不同研究重複收案。` })
  }
  const within = A.filter((p) => p.has_within_dup)
  if (within.length) notes.push({ tone: '', title: `同一人重複登錄同一種藥 ${within.length} 人`, html: `${within.slice(0, 8).map((p) => `<b>${esc(p.id)}</b>`).join('、')}${within.length > 8 ? '…' : ''}。「處方品項數」照原樣計算，「唯一藥數」已去除重複。` })
  const unknown = [...new Set(A.flatMap((p) => p.meds.filter((m) => !m.known).map((m) => m.raw)))]
  notes.push(unknown.length
    ? { tone: 'warn', title: `藥物字典查不到 ${unknown.length} 種藥`, html: `${unknown.slice(0, 8).map(esc).join('、')}${unknown.length > 8 ? '…' : ''}，列為「未分類」，不計入類別、PIM 與 FRID。` }
    : { tone: 'teal', title: '藥物分類完整', html: `全部 ${totalRx.value} 筆處方都能對應到藥物字典的標準藥名與類別。` })
  const other = byGroupAll.value['其他'] || []
  if (other.length) notes.push({ tone: 'rose', title: `編號無法判斷組別 ${other.length} 人`, html: `${other.map((p) => `<b>${esc(p.id)}</b>`).join('、')} 不納入組間統計。` })
  notes.push({ tone: '', title: '共變項限制', html: '用藥清單沒有完整的年齡、性別、認知分數與共病診斷，組間差異未經校正，解讀時請視為描述性結果。' })
  return notes
})

// ---------------- Table 1 ----------------
const kw = computed(() => kruskalWallis(groups.value.map((g) => byGroup.value[g].map((p) => p.n_raw))))
const poly3Test = computed(() => (groups.value.length >= 2 ? chiSquareTest(groups.value.map((g) => POLY3.map((c) => byGroup.value[g].filter((p) => p.poly3 === c.key).length))) : null))
const pairwise = computed(() => {
  const gs = groups.value
  const pairs = []
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) pairs.push([gs[i], gs[j]])
  const raw = pairs.map(([a, b]) => mannWhitney(byGroup.value[a].map((p) => p.n_raw), byGroup.value[b].map((p) => p.n_raw))?.p ?? 1)
  const adj = bh(raw)
  return pairs.map(([a, b], k) => ({ label: `${a} vs ${b}`, p: adj[k] }))
})
const fisherOf = (f) => (groups.value.length >= 2 ? fisherExact2xK(groups.value.map((g) => byGroup.value[g].filter(f).length), groups.value.map((g) => byGroup.value[g].length)) : null)

const BINARY_ROWS = [
  ['多重用藥（≥5 種）', (p) => p.n_raw >= 5],
  ['高度多重用藥（≥10 種）', (p) => p.n_raw >= 10],
  ['沒有用藥紀錄', (p) => !p.n_raw],
  ['Beers 2023 PIM ≥1', (p) => p.n_pim > 0],
  ['跌倒風險藥物 FRID ≥1', (p) => p.n_frid > 0],
  ['BZD / Z-drugs', (p) => p.classes.has('BZD_Z')],
  ['抗憂鬱劑', (p) => p.classes.has('Antidepressant')],
  ['抗精神病藥', (p) => p.classes.has('Antipsychotic')],
  ['重複 BZD（≥2 種）', (p) => p.dup_bzd],
  ['重複抗憂鬱劑（≥2 種）', (p) => p.dup_adep],
  ['心血管代謝用藥（心血管／降血糖／降血脂）', (p) => p.cm]
]
const table1 = computed(() => {
  const gs = groups.value
  const cols = [...gs.map((g) => byGroup.value[g]), sample.value]
  const numRow = (label, get, p, indent) => ({ label, indent, cells: cols.map((l) => get(l)), p })
  const rows = [
    { label: '處方負荷', head: true, cells: cols.map(() => ''), p: null },
    numRow('處方品項數，平均 ± SD', (l) => meanSd(l.map((p) => p.n_raw)), kw.value?.p, true),
    numRow('處方品項數，中位數 [Q1–Q3]', (l) => medIqr(l.map((p) => p.n_raw)), null, true),
    numRow('唯一藥數，中位數 [Q1–Q3]', (l) => medIqr(l.map((p) => p.n_uniq)), kruskalWallis(gs.map((g) => byGroup.value[g].map((p) => p.n_uniq)))?.p, true),
    numRow('PIM 數，平均 ± SD', (l) => meanSd(l.map((p) => p.n_pim)), kruskalWallis(gs.map((g) => byGroup.value[g].map((p) => p.n_pim)))?.p, true),
    { label: '多重用藥分級，n（%）', head: true, cells: cols.map(() => ''), p: poly3Test.value?.p },
    ...POLY3.map((c) => numRow(c.label, (l) => nPct(l.filter((p) => p.poly3 === c.key).length, l.length), null, true)),
    { label: '二元指標，n（%）', head: true, cells: cols.map(() => ''), p: null },
    ...BINARY_ROWS.map(([label, f]) => numRow(label, (l) => nPct(l.filter(f).length, l.length), fisherOf(f), true))
  ]
  return rows
})

// ---------------- 圖 ----------------
const stackRef = ref()
const boxRef = ref()
const prevRef = ref()
const heatRef = ref()
const stackRows = computed(() => groups.value.map((g) => ({ name: g, color: colorOf(g), counts: Object.fromEntries(POLY3.map((c) => [c.key, byGroup.value[g].filter((p) => p.poly3 === c.key).length])) })))
const boxGroups = computed(() => groups.value.map((g) => ({ name: g, color: colorOf(g), points: byGroup.value[g].map((p) => ({ id: p.id, v: p.n_raw })) })))

// 類別盛行率：10 大類＋高風險指標
const PREV_ITEMS = [
  ...['BZD_Z', 'Antidepressant', 'Antipsychotic', 'Neuro_Cognition', 'Cardiovascular', 'Antidiabetic', 'Lipid', 'GI', 'Respiratory_ENT', 'Analgesic_MSK']
    .map((c) => [CLASS_INFO[c].short, (p) => p.classes.has(c)]),
  ['Beers 2023 PIM', (p) => p.n_pim > 0],
  ['FRIDs 跌倒藥', (p) => p.n_frid > 0],
  ['重複 BZD（≥2）', (p) => p.dup_bzd],
  ['重複抗憂鬱（≥2）', (p) => p.dup_adep]
]
const prevRows = computed(() =>
  PREV_ITEMS.map(([label, f]) => ({
    label,
    p: fisherOf(f),
    bars: groups.value.map((g) => {
      const l = byGroup.value[g]
      const n = l.filter(f).length
      return { group: g, color: colorOf(g), n, N: l.length, pct: l.length ? (100 * n) / l.length : 0 }
    })
  }))
)

// 共現矩陣：10 大類有無使用的 Spearman ρ（二元變項時即 phi 係數）
const CO_CLASSES = ['BZD_Z', 'Antidepressant', 'Antipsychotic', 'Neuro_Cognition', 'Cardiovascular', 'Antidiabetic', 'Lipid', 'GI', 'Respiratory_ENT', 'Analgesic_MSK']
const coLabels = CO_CLASSES.map((c) => CLASS_INFO[c].short)
const coCells = computed(() => {
  const ind = CO_CLASSES.map((c) => sample.value.map((p) => (p.classes.has(c) ? 1 : 0)))
  return ind.map((a, i) => ind.map((b, j) => (i === j ? null : spearman(a, b))))
})

// ---------------- 高頻處方 ----------------
const topGroup = ref('全部')
const topPool = computed(() => (topGroup.value === '全部' ? sample.value : byGroup.value[topGroup.value] || []))
const topDenom = computed(() => topPool.value.length || 1)
const topDrugs = computed(() => {
  const m = new Map()
  for (const p of topPool.value) {
    for (const d of new Set(p.meds.map((x) => x.drug))) {
      const med = p.meds.find((x) => x.drug === d)
      const cur = m.get(d) || { drug: d, cls: med.cls, pim: med.pim, frid: med.frid, n: 0 }
      cur.n++
      m.set(d, cur)
    }
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.drug.localeCompare(b.drug)).slice(0, 15)
})

// ---------------- 逐筆檢視 ----------------
const expGroup = ref('')
const expPoly = ref('')
const expFlag = ref('')
const expQuery = ref('')
const FLAG = {
  pim: (p) => p.n_pim > 0,
  dup_bzd: (p) => p.dup_bzd,
  dup_adep: (p) => p.dup_adep,
  within: (p) => p.has_within_dup,
  unknown: (p) => p.meds.some((m) => !m.known),
  zero: (p) => !p.n_raw
}
const explorerRows = computed(() => {
  const q = expQuery.value.trim().toLowerCase()
  return sample.value.filter((p) => {
    if (expGroup.value && p.group !== expGroup.value) return false
    if (expPoly.value && p.poly3 !== expPoly.value) return false
    if (expFlag.value && !FLAG[expFlag.value](p)) return false
    if (q && !String(p.id).toLowerCase().includes(q) && !p.meds.some((m) => m.raw.toLowerCase().includes(q) || m.drug.includes(q) || CLASS_INFO[m.cls].label.toLowerCase().includes(q))) return false
    return true
  })
})

// ---------------- 下載 ----------------
const safe = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '_')
const dpiText = ref('')
function currentDpi() {
  const t = String(dpiText.value ?? '').trim()
  if (!t) return EXPORT_DPI
  const n = Number(t)
  if (!Number.isFinite(n) || n < DPI_MIN || n > DPI_MAX) return null
  return Math.round(n)
}
// ---------- 6. Mantel：用藥組成 × 腕動儀／量表 ----------
const linked = ref({ watch: [], scale: null, cohort: null, meds: [] })
const linkLoading = ref(true)
loadLinked(['watch', 'scale']).then((v) => { linked.value = v }).finally(() => { linkLoading.value = false })
const mSubjects = computed(() => {
  const wm = watchByKey(linked.value.watch, 1, wearMinSetting()), sb = scaleBaselineByKey(linked.value.scale)
  return allInGroups.value.map((p) => { const k = subjectKey(p.id); return { key: k, group: p.group, med: p, w: wm.get(k)?.values || null, sc: sb.get(k) || {} } })
    .filter((x) => x.w || Object.keys(x.sc).length)
})
const mSets = computed(() => {
  const comp = clinicalSets(mSubjects.value, { scales: [], meds: true }).find((x) => x.key === 'med')
  const burden = clinicalSets(mSubjects.value, { scales: [], meds: false, burden: true })
  const out = []
  if (comp) {
    for (const g of GROUP_ORDER) {
      if (mSubjects.value.filter((x) => x.group === g).length >= 8) out.push({ ...comp, key: `med_${g}`, label: `${g} 用藥組成`, color: colorOf(g), filter: (x) => x.group === g })
    }
  }
  return [...out, ...burden.map((b) => ({ ...b, label: '用藥負荷（全體，3 項）' }))]
})
const mTargets = computed(() => {
  const subs = mSubjects.value
  const w = METRICS.filter((m) => subs.some((x) => x.w?.[m.key] != null)).map((m) => ({ key: m.key, label: m.label, get: (x) => x.w?.[m.key] ?? null }))
  const sc = [['psqi', S.PSQI_TOTAL], ['hamd', S.HAMD_TOTAL], ['npi', S.NPI_SEV]].filter(([k]) => subs.filter((x) => x.sc[k]).length >= 8)
    .map(([k, v]) => ({ key: k, label: v.label.replace(' 嚴重度總分', ' 嚴重度'), get: (x) => (x.sc[k] ? v.get(x.sc[k]) : null) }))
  return [...w, ...sc]
})

// ---------- 7. 個別軌跡：量表時間序列，依多重用藥分級上色 ----------
const spRef = ref()
const spSel = ref('')
const spGroups = POLY3.map((p) => ({ name: p.label, color: p.color }))
const T_NAME = { baseline: 'Baseline', 'T1-4W': 'T1-4W', 'T1-E': 'T1-E' }
const medOfArr = (a) => { const v = [...a].sort((x, y) => x - y); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null }
const spOpts = computed(() => {
  const medBy = new Map(allInGroups.value.map((p) => [subjectKey(p.id), p]))
  return scaleSeriesList(linked.value.scale).map((x) => {
    const times = x.group === 'AD' ? ['baseline', 'T1-E'] : S.TIMES
    const medDay = Object.fromEntries(times.map((t) => [t, t === 'baseline' ? 0 : Math.round(medOfArr(x.ser.subjects.map((o) => o.day?.[t]).filter((d) => d != null)) ?? 0)]))
    const subjects = x.ser.subjects.map((o) => {
      const p = medBy.get(subjectKey(o.id))
      if (!p) return null
      return {
        id: o.id, group: POLY3.find((q) => q.key === p.poly3)?.label,
        pts: times.filter((t) => o.t[t] && x.v.get(o.t[t]) != null).map((t) => ({ time: T_NAME[t], day: o.day?.[t] ?? medDay[t], v: x.v.get(o.t[t]) }))
      }
    }).filter((o) => o && o.pts.length)
    const name = x.kind === 'psqi' ? 'PSQI' : x.kind === 'npi' ? 'NPI-Q' : 'HAMD'
    return { id: x.name, title: `${x.group}・${name}`, file: `${x.group}_${name}`, group: x.group, v: x.v, subjects, refs: times.map((t) => ({ label: T_NAME[t], day: medDay[t] })) }
  }).filter((o) => o.subjects.length)
})
const spCur = computed(() => spOpts.value.find((o) => o.id === spSel.value) || spOpts.value[0] || null)
const spCaption = computed(() => {
  const c = spCur.value
  if (!c) return ''
  return spaghettiCaption({
    who: c.group, label: c.v.label, unit: '分', digits: 1, better: 'down', groups: spGroups, groupWord: '多重用藥分級（處方品項數）',
    refs: c.refs, subjects: c.subjects, tail: '分數越高代表症狀越嚴重；本圖用來看不同用藥負荷者的變化是否不同，屬描述性呈現，未調整年齡、病程等共變項。'
  })
})

async function exportSvg(comp, name) {
  const dpi = currentDpi()
  if (dpi == null) return ElMessage.error(`解析度請輸入 ${DPI_MIN}～${DPI_MAX} 之間的數字（不填＝ ${EXPORT_DPI} dpi）`)
  const svgEl = (comp?.value ?? comp)?.svg
  if (!svgEl) return ElMessage.error('找不到圖表，請稍後再試')
  const tag = sampleMode.value === 'nz' ? '_僅有用藥者' : ''
  try { await svgToPng(svgEl, `多重用藥_${safe(name)}${tag}_${dpi}dpi.png`, dpi) } catch (e) { ElMessage.error('圖片產生失敗：' + e.message) }
}

/** 下載分析表格：Table 1、類別盛行率、高頻處方、受試者明細（不含姓名） */
const downloading = ref(false)
async function downloadExcel() {
  downloading.value = true
  try {
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()
    const gs = groups.value
    const t1 = [
      ['變項', ...gs.map((g) => `${g}（N=${byGroup.value[g].length}）`), `合計（N=${sample.value.length}）`, 'p 值'],
      ...table1.value.map((r) => [r.head ? r.label : `  ${r.label}`, ...r.cells, r.p == null ? '' : fmtP(r.p)]),
      [],
      ['處方品項數兩兩比較（Mann–Whitney U，BH 校正）', ...pairwise.value.map((pw) => `${pw.label}: p ${fmtP(pw.p)}`)],
      [`分析樣本：${sampleMode.value === 'nz' ? '僅有用藥者' : '全部受試者'}`]
    ]
    const ws1 = XLSX.utils.aoa_to_sheet(t1)
    ws1['!cols'] = [{ wch: 40 }, ...gs.map(() => ({ wch: 18 })), { wch: 18 }, { wch: 10 }]
    XLSX.utils.book_append_sheet(wb, ws1, 'Table 1')

    const prev = [['類別／指標', ...gs.flatMap((g) => [`${g} 人數`, `${g} %`]), 'Fisher p'],
      ...prevRows.value.map((r) => [r.label, ...r.bars.flatMap((b) => [b.n, Number(b.pct.toFixed(1))]), fmtP(r.p)])]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(prev), '類別盛行率')

    const keep = topGroup.value
    const top = []
    for (const g of ['全部', ...gs]) {
      topGroup.value = g
      top.push([`${g}（N=${topDenom.value}）`], ['#', '標準化藥名', '藥理分類', '開立人數', '%', 'Beers PIM', 'FRID'],
        ...topDrugs.value.map((d, i) => [i + 1, d.drug, CLASS_INFO[d.cls].label, d.n, Number(((100 * d.n) / topDenom.value).toFixed(1)), d.pim ? 'Y' : '', d.frid ? 'Y' : '']), [])
    }
    topGroup.value = keep
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(top), '高頻處方')

    const detail = [['編號', '組別', '處方品項數', '唯一藥數', '分級', 'PIM 數', 'FRID 數', '重複BZD', '重複抗憂鬱', '藥物（標準藥名／類別）'],
      ...sample.value.map((p) => [p.id, p.group, p.n_raw, p.n_uniq, POLY_BY_KEY[p.poly3].short, p.n_pim, p.n_frid, p.dup_bzd ? 'Y' : '', p.dup_adep ? 'Y' : '',
        p.meds.map((m) => `${m.drug}（${CLASS_INFO[m.cls].short}${m.pim ? '・PIM' : ''}）`).join('; ')])]
    const ws4 = XLSX.utils.aoa_to_sheet(detail)
    ws4['!cols'] = [{ wch: 10 }, { wch: 8 }, { wch: 10 }, { wch: 9 }, { wch: 7 }, { wch: 7 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 100 }]
    XLSX.utils.book_append_sheet(wb, ws4, '受試者明細')

    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    const d = new Date()
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `多重用藥分析_${stamp}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}
</script>

<style scoped>
.med-pill {
  display: inline-flex; align-items: center; gap: 4px; margin: 2px 4px 2px 0; padding: 1px 8px; border-radius: 6px;
  border: 1px solid; font-size: 12px; font-family: var(--mono); line-height: 1.6; white-space: nowrap;
}
.tag-pim { background: #be123c; color: #fff; border-radius: 4px; padding: 0 4px; font-size: 10px; font-weight: 700; font-family: var(--mono); }
.b-pim { background: #fef3c7; color: #92400e; }
.b-frid { background: #ffe4e6; color: #9f1239; }
.b-ad { background: #ffe4e6; color: #be123c; }
.b-lld { background: #e0e7ff; color: #4338ca; }
.flags { margin-top: 3px; display: flex; gap: 3px; flex-wrap: wrap; }
.flags .badge, .explorer td .badge { white-space: nowrap; }
.explorer { max-height: 640px; overflow-y: auto; }
.explorer thead th { position: sticky; top: 0; z-index: 1; }
</style>
