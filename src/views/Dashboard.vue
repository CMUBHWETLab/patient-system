<template>
  <div class="rpt">
    <!-- ================= HERO ================= -->
    <section class="hero">
      <div class="hero-top">
        <div class="hero-text">
          <div class="hero-kicker">Actigraphy · Sleep, Circadian Rhythm &amp; Physical Activity</div>
          <h1>腕動儀睡眠與活動分析儀表板</h1>
          <p v-if="shown.length" class="hero-sub">
            針對
            <template v-for="(ds, i) in shown" :key="ds.name"><strong>{{ ds.name }}</strong>（N = {{ ds.best.length }}）{{ i < shown.length - 1 ? '、' : '' }}</template>
            共 <strong>{{ totalN }} 位受試者</strong>、<strong>{{ totalRows }} 筆量測</strong>，比較 17 項 GGIR 指標（睡眠、晝夜節律、光照暴露、中高強度身體活動）的組間差異、前後測變化與指標間相關。
          </p>
          <p v-else class="hero-sub">每個工作表是一組（例如 LLD、MOHWB）。上傳 GGIR 分析結果 Excel 後，這裡會自動產生統計報告與圖表。</p>
        </div>
        <div class="hero-actions">
          <el-upload :auto-upload="false" :show-file-list="false" accept=".xlsx,.xls" multiple :on-change="onPickFile">
            <button class="hbtn primary" :disabled="parsing"><el-icon><Upload /></el-icon>{{ parsing ? '讀取中…' : '上傳 Excel' }}</button>
          </el-upload>
          <button v-if="datasets.length" class="hbtn" :disabled="downloadingTable" @click="downloadCurrentTable"><el-icon><Download /></el-icon>下載分析結果</button>
          <button v-if="datasets.length" class="hbtn danger" @click="clearAll"><el-icon><Delete /></el-icon>清除資料</button>
        </div>
      </div>
      <div v-if="shown.length" class="hero-meta">
        <span v-for="ds in shown" :key="ds.name" class="hero-pill"><i class="dot" :style="{ background: colorOf(ds) }" />{{ ds.name }}：N = {{ ds.best.length }}・{{ ds.rows.length }} 筆量測</span>
        <span class="hero-pill">量測期間：{{ overallRange }}</span>
        <span v-if="wearMin != null" class="hero-pill">配戴率 ≥ {{ wearMin }}%：排除 {{ excludedCount }} 筆量測</span>
        <span class="hero-pill">統計：Welch t・成對 t・Spearman ρ</span>
      </div>
    </section>

    <div v-if="loadingData" v-loading="true" class="card empty" />
    <div v-else-if="!datasets.length" class="card empty">
      <el-empty description="還沒有資料。請按右上角「上傳 Excel」（可一次選多個檔案）。" />
    </div>

    <template v-else>
      <!-- ================= 導覽列（資料組、區段、解析度） ================= -->
      <div class="navbar">
        <div class="nav-groups">
          <span class="nav-label">資料組</span>
          <button v-for="ds in datasets" :key="ds.name" class="chip" :class="{ on: selected.includes(ds.name) }"
            :style="selected.includes(ds.name) ? { background: bgOf(ds), color: colorOf(ds), borderColor: colorOf(ds) } : {}" @click="toggleGroup(ds.name)">
            <i class="dot" :style="{ background: colorOf(ds) }" />{{ ds.name }}
          </button>
          <el-dropdown trigger="click" @command="removeDataset">
            <button class="chip ghost">移除<el-icon class="el-icon--right"><ArrowDown /></el-icon></button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="ds in datasets" :key="ds.name" :command="ds.name">移除 {{ ds.name }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <nav class="nav-links">
          <a v-for="[id, text] in SECTIONS" :key="id" @click="scrollTo(id)">{{ text }}</a>
        </nav>
        <el-input v-model="wearText" size="small" class="wear-input" placeholder="不限" clearable title="配戴率低於這個值的量測，不列入所有統計與圖表；不填＝全部列入（沒有配戴率紀錄的量測一律列入）">
          <template #prepend>配戴率 ≥</template>
          <template #append>%</template>
        </el-input>
        <el-input v-model="dpiText" size="small" class="dpi-input" :placeholder="String(EXPORT_DPI)" clearable title="所有 PNG 下載的解析度；不填＝ 500 dpi">
          <template #prepend>PNG</template>
          <template #append>dpi</template>
        </el-input>
      </div>

      <!-- ================= KPI ================= -->
      <div class="kpi-grid">
        <div v-for="k in kpis" :key="k.label" class="kpi-card">
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-val">{{ k.val }}</div>
          <div class="kpi-sub">{{ k.sub }}</div>
        </div>
      </div>

      <!-- ================= 1. 資料概況 ================= -->
      <section id="sec-overview" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">1</span>資料概況與品質稽核</h2>
            <p class="section-desc">各組樣本、量測期間、前後測人數與配戴率；分析前先揭露缺值與資料限制</p>
          </div>
        </div>
        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">資料組總覽</h3>
            <p class="card-sub">分析人數 = 每人取一次量測後的人數；總量測人數 = 有量測資料的人數 / 受試者名單人數</p>
            <div class="table-wrap">
              <table>
                <thead><tr><th>組別</th><th class="num">分析人數</th><th class="num">總量測人數</th><th class="num">前後測</th><th>量測期間</th><th class="num">指標</th></tr></thead>
                <tbody>
                  <tr v-for="ds in shown" :key="ds.name">
                    <td><span class="badge" :style="{ background: bgOf(ds), color: colorOf(ds) }">{{ ds.name }}</span></td>
                    <td class="num"><strong>{{ ds.best.length }}</strong></td>
                    <td class="num nowrap">
                      <template v-if="coverage[ds.name].onList">
                        {{ coverage[ds.name].measuredOnList }}<span class="muted"> / {{ coverage[ds.name].onList }}</span>
                      </template>
                      <span v-else :title="'受試者名單沒有這一組，無法比對'">{{ coverage[ds.name].measured }}</span>
                      <button v-if="coverage[ds.name].notMeasured.length || coverage[ds.name].extra.length" class="miss-btn" title="查看受試者名單中缺少量測的人，以及不在名單上的編號" @click="openCov(ds)">查看缺失</button>
                    </td>
                    <td class="num">{{ pairCount(ds) }}</td>
                    <td>{{ dateRange(ds.rows) }}</td>
                    <td class="num">{{ ds.found.length }} / {{ METRICS.length }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="card">
            <h3 class="card-title">資料品質稽核</h3>
            <p class="card-sub">需要在解讀結果時一併說明的資料特徵</p>
            <div v-for="(q, i) in qualityNotes" :key="i" class="callout" :class="q.tone"><strong>{{ q.group }}：</strong>{{ q.text }}</div>
          </div>
        </div>

        <!-- 配戴率：用全部量測計算，不受門檻影響 -->
        <div class="card">
          <h3 class="card-title">配戴率</h3>
          <p class="card-sub">每筆量測的配戴率（%）；以全部量測計算，不受上方「配戴率 ≥」門檻影響</p>
          <div v-if="!hasWear" class="callout warn">目前的資料沒有「配戴率 (%)」欄位。請重新上傳含配戴率欄位的 Excel。</div>
          <div v-else class="table-wrap">
            <table>
              <thead>
                <tr><th>組別</th><th class="num">有紀錄</th><th class="num">平均 ± SD</th><th class="num">中位數 [Q1–Q3]</th><th class="num">最小–最大</th><th class="num">≥ 90%</th><th class="num">70–90%</th><th class="num">&lt; 70%</th></tr>
              </thead>
              <tbody>
                <tr v-for="w in wearRows" :key="w.ds.name">
                  <td><span class="badge" :style="{ background: bgOf(w.ds), color: colorOf(w.ds) }">{{ w.ds.name }}</span></td>
                  <td class="num">
                    {{ w.s.n }}<span v-if="w.unknown" class="muted" :title="`${w.unknown} 筆量測沒有配戴率紀錄`"> / {{ w.s.n + w.unknown }}</span>
                    <button v-if="w.unknown || w.empty" class="miss-btn" :title="'查看沒有配戴率的量測與原因'" @click="openMiss(w.ds)">查看缺失</button>
                  </td>
                  <td class="num">{{ meanSd(w.s, 1) }}</td>
                  <td class="num">{{ medIqr(w.s, 1) }}</td>
                  <td class="num">{{ minMax(w.s, 1) }}</td>
                  <td class="num">{{ pctText(w.high, w.s.n) }}</td>
                  <td class="num">{{ pctText(w.mid, w.s.n) }}</td>
                  <td class="num" :class="{ 'wear-low': w.low }">{{ pctText(w.low, w.s.n) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="hasWear && wearRows.some((w) => w.unknown)" class="muted wear-foot">「有紀錄」顯示 a / b：b 筆有數值的量測中，a 筆有配戴率紀錄。</p>
        </div>
        <div v-if="hasWear" class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">配戴率分佈</h3>
                <p class="card-sub">每個點是一筆量測（滑鼠移到點上可看編號）；虛線＝ {{ wearRefLines.map((r) => r.label).join('、') }}</p>
              </div>
              <button class="png" @click="exportSvg(wearSwarmRef, '配戴率分佈')">PNG</button>
            </div>
            <BoxSwarm ref="wearSwarmRef" :groups="wearGroups" label="配戴率" unit="%" :digits="1" :ref-lines="wearRefLines" />
            <FigCaption :text="captions.wear" />
          </div>
          <div class="card">
            <h3 class="card-title">配戴率偏低的量測（&lt; {{ lowLimit }}%）</h3>
            <p class="card-sub">
              {{ wearMin != null ? `低於目前門檻 ${wearMin}% 的量測，已從所有統計與圖表排除` : `配戴率低於 ${WEAR_LOW}% 的量測；可在上方「配戴率 ≥」輸入門檻，把它們排除在統計之外` }}
            </p>
            <div v-if="lowWear.length" class="table-wrap wear-list">
              <table>
                <thead><tr><th>組別</th><th>編號</th><th class="num">第幾次</th><th>量測開始</th><th class="num">天數</th><th class="num">配戴率</th></tr></thead>
                <tbody>
                  <tr v-for="r in lowWear" :key="r.ds.name + r.code + r.visit">
                    <td><span class="badge" :style="{ background: bgOf(r.ds), color: colorOf(r.ds) }">{{ r.ds.name }}</span></td>
                    <td>{{ r.code || '—' }}</td>
                    <td class="num">{{ r.visit }}</td>
                    <td>{{ r.start ? r.start.replaceAll('-', '/') : '—' }}</td>
                    <td class="num">{{ r.days ?? '—' }}</td>
                    <td class="num wear-low">{{ r.wear.toFixed(1) }}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="muted">沒有低於 {{ lowLimit }}% 的量測</p>
          </div>
        </div>
      </section>

      <!-- ================= 2. 組間比較 ================= -->
      <section id="sec-group" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">2</span>組間比較</h2>
            <p class="section-desc">每人取一次量測；Welch 獨立樣本 t 檢定（不假設變異數相等），效果量為 Cohen's d</p>
          </div>
          <div v-if="shown.length >= 2" class="seg">
            <el-select v-model="groupA" size="small" style="width: 110px"><el-option v-for="ds in shown" :key="ds.name" :label="ds.name" :value="ds.name" /></el-select>
            <span class="vs">vs</span>
            <el-select v-model="groupB" size="small" style="width: 110px"><el-option v-for="ds in shown" :key="ds.name" :label="ds.name" :value="ds.name" /></el-select>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Table 1：腕動儀指標描述性統計與組間比較</h3>
              <p class="card-sub">平均 ± SD 與中位數 [Q1–Q3]；p 與 d 為 {{ groupA }} vs {{ groupB }}（d &gt; 0 表示 {{ groupA }} 較高）</p>
            </div>
            <div class="card-tools">
              <el-button size="small" :icon="Document" :loading="exportingDoc === 'current'" @click="exportDocx('current')">匯出當前表格</el-button>
              <el-button size="small" type="primary" plain :icon="Document" :loading="exportingDoc === 'paper'" @click="exportDocx('paper')">匯出論文格式</el-button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="t1">
              <thead>
                <tr>
                  <th rowspan="2">指標</th>
                  <th v-for="ds in shown" :key="ds.name" colspan="2" class="center" :style="{ color: colorOf(ds) }">{{ ds.name }}（N = {{ ds.best.length }}）</th>
                  <th rowspan="2" class="num">p</th>
                  <th rowspan="2" class="num">Cohen's d</th>
                </tr>
                <tr>
                  <template v-for="ds in shown" :key="ds.name"><th class="num">平均 ± SD</th><th class="num">中位數 [Q1–Q3]</th></template>
                </tr>
              </thead>
              <tbody>
                <template v-for="sec in table1" :key="sec.title">
                  <tr class="row-group-head"><td :colspan="3 + shown.length * 2">{{ sec.title }}</td></tr>
                  <tr v-for="row in sec.rows" :key="row.metric.key">
                    <td><strong>{{ row.metric.label }}</strong><span v-if="row.metric.unit" class="unit">（{{ row.metric.unit }}）</span></td>
                    <template v-for="ds in shown" :key="ds.name">
                      <td class="num">{{ t1Mean(row.stats[ds.name], row.metric.digits, ds) }}</td>
                      <td class="num">{{ medIqr(row.stats[ds.name], row.metric.digits) }}</td>
                    </template>
                    <td class="num"><span class="badge" :class="pBadge(row.welch?.p).cls">{{ pBadge(row.welch?.p).text }}</span></td>
                    <td class="num">{{ row.welch ? row.welch.d.toFixed(2) : '—' }}</td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
          <details class="more">
            <summary>Welch t 檢定完整結果（差異 95% CI、t、df）</summary>
            <div class="table-wrap">
              <table>
                <thead><tr><th>指標</th><th class="num">{{ groupA }} 平均 ± SD (n)</th><th class="num">{{ groupB }} 平均 ± SD (n)</th><th class="num">差異 [95% CI]</th><th class="num">t</th><th class="num">df</th><th class="num">p</th><th class="num">d</th></tr></thead>
                <tbody>
                  <tr v-for="row in welchRows" :key="row.metric.key">
                    <td><strong>{{ row.metric.label }}</strong></td>
                    <template v-if="row.r">
                      <td class="num">{{ fx(row.r.m1, row.d) }} ± {{ fx(row.r.sd1, row.d) }} ({{ row.r.n1 }})</td>
                      <td class="num">{{ fx(row.r.m2, row.d) }} ± {{ fx(row.r.sd2, row.d) }} ({{ row.r.n2 }})</td>
                      <td class="num">{{ fx(row.r.diff, row.d) }} [{{ fx(row.r.ciLow, row.d) }}, {{ fx(row.r.ciHigh, row.d) }}]</td>
                      <td class="num">{{ row.r.t.toFixed(2) }}</td>
                      <td class="num">{{ row.r.df.toFixed(1) }}</td>
                      <td class="num"><span class="badge" :class="pBadge(row.r.p).cls">{{ pBadge(row.r.p).text }}</span></td>
                      <td class="num">{{ row.r.d.toFixed(2) }}</td>
                    </template>
                    <td v-else colspan="7" class="muted">資料不足</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">組間效果量森林圖（Cohen's d，95% CI）</h3>
                <p class="card-sub">{{ groupA }} − {{ groupB }}；玫瑰色為 p &lt; .05，滑鼠移到方塊可看完整檢定結果</p>
              </div>
              <button class="png" @click="exportSvg(forestGroupRef, `組間森林圖_${groupA}_vs_${groupB}`)">PNG</button>
            </div>
            <ForestPlot ref="forestGroupRef" :rows="forestGroup" x-label="Cohen's d（標準化平均差）" :left-hint="`${groupB} 較高`" :right-hint="`${groupA} 較高`" />
            <FigCaption :text="captions.forestGroup" />
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">盒鬚圖與受試者散佈點（Boxplot + Beeswarm）</h3>
                <p class="card-sub">每個點是一位受試者；粗線＝中位數、菱形＝平均</p>
              </div>
              <div class="card-tools">
                <el-select v-model="boxMetric" size="small" filterable style="width: 170px">
                  <el-option v-for="m in METRICS" :key="m.key" :label="panelTitle(m)" :value="m.key" />
                </el-select>
                <button class="png" @click="exportSvg(boxSwarmRef, `盒鬚圖_${metricByKey[boxMetric].label}`)">PNG</button>
              </div>
            </div>
            <BoxSwarm ref="boxSwarmRef" :groups="boxGroups" :label="metricByKey[boxMetric].label" :unit="metricByKey[boxMetric].unit"
              :digits="metricByKey[boxMetric].digits" :p-text="pLabel(boxWelch, 'Welch')" :p-sig="!!boxWelch && boxWelch.p < 0.05" />
            <FigCaption :text="captions.box" />
          </div>
        </div>
      </section>

      <!-- ================= 3. 前後測 ================= -->
      <section id="sec-paired" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">3</span>前後測變化</h2>
            <p class="section-desc">同一受試者第 1 次與第 2 次量測（編號尾碼 A）的成對 t 檢定，效果量為 dz</p>
          </div>
          <div class="seg-control">
            <button v-for="ds in shown" :key="ds.name" class="seg-btn" :class="{ active: pairedGroup === ds.name }" @click="pairedGroup = ds.name">
              {{ ds.name }}（{{ pairCount(ds) }} 人）
            </button>
          </div>
        </div>
        <div v-if="pairedDs && pairCount(pairedDs) < 5" class="callout rose">
          <strong>{{ pairedDs.name }} 只有 {{ pairCount(pairedDs) }} 人有前後測：</strong>成對 t 檢定的結果不具參考價值，僅供瀏覽。
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">前後測效果量森林圖（dz，95% CI）</h3>
                <p class="card-sub">第 2 次 − 第 1 次；玫瑰色為 p &lt; .05</p>
              </div>
              <button class="png" @click="exportSvg(forestPairedRef, `前後測森林圖_${pairedGroup}`)">PNG</button>
            </div>
            <ForestPlot ref="forestPairedRef" :rows="forestPaired" x-label="dz（變化量 / 變化量標準差）" left-hint="第 2 次較低" right-hint="第 2 次較高" />
            <FigCaption :text="captions.forestPaired" />
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">個別受試者前後測變化（Slope Plot）</h3>
                <p class="card-sub">上升＝組別顏色、下降＝灰；粗黑線＝平均</p>
              </div>
              <div class="card-tools">
                <el-select v-model="slopeMetric" size="small" filterable style="width: 170px">
                  <el-option v-for="m in METRICS" :key="m.key" :label="panelTitle(m)" :value="m.key" />
                </el-select>
                <button class="png" @click="exportSvg(slopeRef, `配對斜線圖_${pairedGroup}_${metricByKey[slopeMetric].label}`)">PNG</button>
              </div>
            </div>
            <PairedSlope ref="slopeRef" :pairs="slopeRow?.pairs || []" :color="pairedDs ? colorOf(pairedDs) : '#4f46e5'" :label="metricByKey[slopeMetric].label"
              :unit="metricByKey[slopeMetric].unit" :digits="metricByKey[slopeMetric].digits" :p-text="pLabel(slopeRow?.r, '成對 t')" :p-sig="!!slopeRow?.r && slopeRow.r.p < 0.05" />
            <FigCaption :text="captions.slope" />
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">成對 t 檢定結果（{{ pairedGroup }}）</h3>
          <p class="card-sub">差異 = 第 2 次 − 第 1 次</p>
          <div class="table-wrap">
            <table>
              <thead><tr><th>指標</th><th class="num">n</th><th class="num">第 1 次 平均 ± SD</th><th class="num">第 2 次 平均 ± SD</th><th class="num">差異 [95% CI]</th><th class="num">t</th><th class="num">df</th><th class="num">p</th><th class="num">dz</th></tr></thead>
              <tbody>
                <tr v-for="row in pairedRows" :key="row.metric.key">
                  <td><strong>{{ row.metric.label }}</strong><span v-if="row.metric.unit" class="unit">（{{ row.metric.unit }}）</span></td>
                  <td class="num">{{ row.n }}</td>
                  <template v-if="row.r">
                    <td class="num">{{ fx(row.r.m1, row.d) }} ± {{ fx(row.r.sd1, row.d) }}</td>
                    <td class="num">{{ fx(row.r.m2, row.d) }} ± {{ fx(row.r.sd2, row.d) }}</td>
                    <td class="num">{{ fx(row.r.diff, row.d) }} [{{ fx(row.r.ciLow, row.d) }}, {{ fx(row.r.ciHigh, row.d) }}]</td>
                    <td class="num">{{ row.r.t.toFixed(2) }}</td>
                    <td class="num">{{ row.r.df }}</td>
                    <td class="num"><span class="badge" :class="pBadge(row.r.p).cls">{{ pBadge(row.r.p).text }}</span></td>
                    <td class="num">{{ row.r.dz.toFixed(2) }}</td>
                  </template>
                  <td v-else colspan="7" class="muted">配對人數不足</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ================= 4. 指標相關 ================= -->
      <section id="sec-corr" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">4</span>指標間相關</h2>
            <p class="section-desc">勾選組別合併（每人一次量測，n = {{ corr.n }}）的 Spearman 等級相關；只用兩個指標都有值的人</p>
          </div>
        </div>
        <div class="grid-heat">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">{{ corr.labels.length }} 項指標相關矩陣（Spearman ρ Heatmap）</h3>
                <p class="card-sub">靛藍＝正相關、玫瑰＝負相關；顏色越深相關越強，粗體為 p &lt; .05</p>
              </div>
              <button class="png" @click="exportSvg(heatRef, '指標相關熱圖')">PNG</button>
            </div>
            <div class="svg-box"><CorrHeatmap ref="heatRef" :labels="corr.labels" :cells="corr.cells" /></div>
            <FigCaption :text="captions.heat" />
          </div>
          <div class="card">
            <h3 class="card-title">相關最強的 5 組</h3>
            <p class="card-sub">依 |ρ| 排序（同一類指標本來就高度相關，例如 SPT 與 Sleep in SPT）</p>
            <table>
              <thead><tr><th>指標</th><th class="num">ρ</th><th class="num">p</th></tr></thead>
              <tbody>
                <tr v-for="c in topCorr" :key="c.a + c.b">
                  <td>{{ c.a }} × {{ c.b }}</td>
                  <td class="num"><strong :style="{ color: c.rho >= 0 ? '#4f46e5' : '#be123c' }">{{ c.rho.toFixed(2) }}</strong></td>
                  <td class="num"><span class="badge" :class="pBadge(c.p).cls">{{ pBadge(c.p).text }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ================= 5. 論文圖表（多指標小圖） ================= -->
      <section id="sec-figs" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">5</span>論文圖表輸出</h2>
            <p class="section-desc">17 個指標排成一張圖，可下載全部指標一張、每個指標各一張或單一指標（解析度依上方 PNG dpi）</p>
          </div>
        </div>
        <div class="card">
          <div class="chart-head">
            <div class="seg-control">
              <button v-for="[v, t] in [['box', '組間比較（箱形圖）'], ['paired', '前後測（配對圖）'], ['trend', '時間趨勢']]" :key="v" class="seg-btn" :class="{ active: figTab === v }" @click="figTab = v">{{ t }}</button>
            </div>
            <div v-if="figTab === 'paired'" class="seg-control">
              <button v-for="ds in shown" :key="ds.name" class="seg-btn" :class="{ active: pairedGroup === ds.name }" @click="pairedGroup = ds.name">{{ ds.name }}</button>
            </div>
            <div v-if="figTab === 'trend'" class="seg-control">
              <button v-for="[v, t] in [['day', '日'], ['week', '週'], ['month', '月']]" :key="v" class="seg-btn" :class="{ active: unit === v }" @click="unit = v">{{ t }}</button>
            </div>
            <div class="spacer" />
            <el-dropdown trigger="click" max-height="420px" @command="download">
              <el-button size="small" type="primary" plain :icon="Download" :loading="exporting">下載 PNG<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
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
          <FigCaption :text="figTab === 'box' ? captions.figBox : figTab === 'paired' ? captions.figPaired : captions.figTrend" />
        </div>

        <div class="card">
          <div class="chart-head">
            <h3 class="card-title inline">平均折線圖</h3>
            <div class="seg-control">
              <button v-for="v in ['SE', 'SD', 'CI']" :key="v" class="seg-btn" :class="{ active: errType === v }" @click="errType = v">{{ ERR_TEXT[v] }}</button>
            </div>
            <div class="spacer" />
            <el-dropdown trigger="click" max-height="420px" @command="(c) => download(c, 'line')">
              <el-button size="small" type="primary" plain :icon="Download" :loading="exporting">下載 PNG<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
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
          <FigCaption :text="captions.line" />
        </div>
      </section>

      <!-- ================= 6. 進階學術圖表 ================= -->
      <section id="sec-adv" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">6</span>進階學術圖表</h2>
            <p class="section-desc">勾選組別（每人一次量測）的小提琴圖、山脊圖、雷達圖、PCA 雙標圖、散佈圖＋邊際密度、ROC 曲線；每張圖附圖說，PNG 解析度依上方 dpi</p>
          </div>
        </div>
        <AcademicFigures :vars="advVars" :subjects="advSubjects" :groupings="advGroupings" :meaning="meaningOf" :trivial-pair="sameDomain" file-prefix="腕動儀" :dpi="currentDpi() ?? EXPORT_DPI" />
      </section>

      <!-- ================= 7. Mantel 相關性檢定 ================= -->
      <section id="sec-mantel" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">7</span>Mantel 相關性檢定</h2>
            <p class="section-desc">依受試者編號對應「受試者量表分析」（baseline）、「受試者用藥清單」與「受試者指標分析」（P1 抽血）的資料，檢定哪些臨床面向與腕動儀指標有關（每人取第 1 次量測）</p>
          </div>
          <div class="seg-control">
            <button v-for="g in mGroups" :key="g" class="seg-btn" :class="{ active: mGroupCur === g }" @click="mGroup = g">{{ g }}</button>
          </div>
        </div>
        <div v-if="linkLoading" v-loading="true" class="card empty" />
        <div v-else-if="!mSets.length" class="callout">
          {{ mGroupCur }} 的受試者沒有可對應的量表、用藥或抽血資料（每個面向至少需要 8 位）。請先在「受試者量表分析」「受試者用藥清單」「受試者指標分析」上傳資料，編號需與這裡相同。
        </div>
        <MantelCard v-else title="臨床面向 × 腕動儀指標" :sub="`右上三角：腕動儀指標之間的 Spearman ρ（n = ${mSubjects.length}）；左側節點為可對應的臨床面向，線色＝Mantel p、粗細＝Mantel r`"
          :file="`腕動儀_${mGroupCur}`" :subjects="mSubjects" :sets="mSets" :targets="mTargets" node-name="臨床面向" target-name="腕動儀指標"
          :population="`${mGroupCur === '全部' ? '' : mGroupCur + ' '}受試者`" />
      </section>

      <!-- ================= 8. 個別軌跡 ================= -->
      <section id="sec-spag" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">8</span>個別軌跡（Spaghetti plot）</h2>
            <p class="section-desc">有兩次以上量測的受試者，每人一條線（x 軸為實際距第 1 次量測的天數）；依第一次 → 最後一次的變化上色，粗黑線為各次中位數</p>
          </div>
          <div class="seg">
            <div v-if="spOpts.length > 1" class="seg-control">
              <button v-for="o in spOpts" :key="o" class="seg-btn" :class="{ active: spDsCur === o }" @click="spDs = o">{{ o }}</button>
            </div>
            <el-select v-model="spMetric" size="small" filterable style="width: 190px">
              <el-option v-for="m in METRICS" :key="m.key" :label="m.label" :value="m.key" />
            </el-select>
          </div>
        </div>
        <div v-if="!spData" class="callout">目前勾選的組別沒有人量測兩次以上（例如前後測），無法畫個別軌跡。</div>
        <div v-else class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">{{ spDsCur }}：{{ metricByKey[spMetric].label }} 個別軌跡</h3>
              <p class="card-sub">n = {{ spData.subjects.length }}（量測兩次以上 {{ spData.multi }} 位）；虛線為各次量測的中位天數</p>
            </div>
            <button class="png" @click="exportSvg(spRef, `個別軌跡_${spDsCur}_${metricByKey[spMetric].label}`)">PNG</button>
          </div>
          <div class="svg-box">
            <SpaghettiPlot ref="spRef" :subjects="spData.subjects" :refs="spData.refs" :label="metricByKey[spMetric].label" :unit="metricByKey[spMetric].unit"
              :digits="metricByKey[spMetric].digits" better="" :zero="false" x-label="距第 1 次量測天數" />
          </div>
          <FigCaption :text="spCaption" />
        </div>
      </section>
    </template>

    <!-- 與受試者名單比對：缺少量測的人 -->
    <el-dialog v-model="covOpen" :title="`${covName} 與受試者名單比對`" width="720px">
      <template v-if="covData">
        <h4 class="miss-h">受試者名單中、沒有量測資料（{{ covData.notMeasured.length }} 位）</h4>
        <div v-if="covData.notMeasured.length" class="table-wrap">
          <table>
            <thead><tr><th>編號</th><th>原因</th><th class="note-col">備註</th></tr></thead>
            <tbody>
              <tr v-for="r in covData.notMeasured" :key="r.code">
                <td>{{ r.code }}</td>
                <td>{{ r.reason }}</td>
                <td>
                  <el-input :model-value="noteDraft[r.code] ?? missNoteOf(r.code)" size="small" placeholder="輸入備註，Enter 儲存"
                    @update:model-value="(v) => (noteDraft[r.code] = v)" @blur="commitNote(r.code)" @keydown.enter="(e) => onNoteEnter(e, r.code)" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="muted">沒有，名單上的人都有量測資料</p>

        <template v-if="covData.extra.length">
          <h4 class="miss-h">有量測資料、但不在受試者名單（{{ covData.extra.length }} 位）</h4>
          <p class="muted">{{ covData.extra.join('、') }}</p>
          <p class="muted">請確認編號是否正確，或受試者名單是否需要補上。</p>
        </template>
      </template>
    </el-dialog>

    <!-- 配戴率缺失名單 -->
    <el-dialog v-model="missOpen" :title="`${missDs?.name || ''} 沒有配戴率的量測`" width="720px">
      <template v-if="missDs">
        <h4 class="miss-h">有量測資料、但沒有配戴率（{{ missList.noWear.length }} 筆，即「有紀錄」a / b 中少的那幾筆）</h4>
        <div v-if="missList.noWear.length" class="table-wrap">
          <table>
            <thead><tr><th>編號</th><th class="num">第幾次</th><th>量測開始</th><th>缺失原因</th><th>備註</th></tr></thead>
            <tbody>
              <tr v-for="(r, i) in missList.noWear" :key="'w' + i">
                <td>{{ r.code || '—' }}</td>
                <td class="num">{{ r.visit }}</td>
                <td>{{ r.start ? r.start.replaceAll('-', '/') : '—' }}</td>
                <td>{{ missText(r) }}</td>
                <td>{{ r.note || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="muted">沒有</p>

        <template v-if="missList.empty.length">
          <h4 class="miss-h">沒有量測資料（{{ missList.empty.length }} 筆，不列入 a / b）</h4>
          <div class="table-wrap">
            <table>
              <thead><tr><th>編號</th><th class="num">第幾次</th><th>缺失原因</th><th>備註</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in missList.empty" :key="'e' + i">
                  <td>{{ r.code || '—' }}</td>
                  <td class="num">{{ r.visit }}</td>
                  <td>未有任何配戴資料</td>
                  <td>{{ r.note || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>
    </el-dialog>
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
import ForestPlot from '@/components/report/ForestPlot.vue'
import BoxSwarm from '@/components/report/BoxSwarm.vue'
import FigCaption from '@/components/report/FigCaption.vue'
import AcademicFigures from '@/components/report/AcademicFigures.vue'
import MantelCard from '@/components/report/MantelCard.vue'
import SpaghettiPlot from '@/components/report/SpaghettiPlot.vue'
import { clinicalSets, cohortByKey, loadLinked, medsByKey, scaleBaselineByKey } from '@/lib/linked'
import { spaghettiCaption } from '@/lib/spaghetti'
import { DOMAIN, corrStrength, meaningList, meaningOf, pText, rhoText, withStat } from '@/lib/watchMeaning'
import PairedSlope from '@/components/report/PairedSlope.vue'
import CorrHeatmap from '@/components/report/CorrHeatmap.vue'
import { spearman } from '@/lib/corr'
import { svgToPng } from '@/lib/svgPng'
import { esc } from '@/lib/svgTip'
import { DPI_MAX, DPI_MIN, EXPORT_DPI } from '@/composables/useSmallMultiples'
import { METRICS, bestPerSubject, describe, pairsOf, subjectKey, subjectOf, trendOf } from '@/lib/watchStats'
import { fmtP, pairedTTest, tCritical, welchTTest } from '@/lib/ttest'
import { readWatchExcel } from '@/lib/readWatchExcel'
import { saveBlob } from '@/lib/download'
import { api } from '@/api'
import '@/styles/report.css'

/** 指標名稱＋單位（el-table 建立欄位時會先用空的 row 呼叫一次，所以要容許 m 是 undefined） */
const MetricName = (props) =>
  props.m ? [h('b', props.m.label), props.m.unit ? h('span', { style: 'color:#64748b' }, `（${props.m.unit}）`) : null] : null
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

// 受試者名單（只取組別與編號，用來比對誰沒有量測）
const roster = ref({})
async function loadRoster() {
  try {
    const by = {}
    for (const r of await api.list('subjects')) if (r.subject_code) (by[r.group_name] ||= []).push(r.subject_code)
    roster.value = by
  } catch {
    roster.value = {}
  }
}
const rosterOf = (name) => {
  const n = String(name || '').trim().toUpperCase()
  const g = Object.keys(roster.value).find((k) => n === k) || Object.keys(roster.value).find((k) => n.startsWith(k))
  return g ? roster.value[g] : []
}
const byCodeNum = (a, b) => a.localeCompare(b, undefined, { numeric: true })
function coverageOf(ds) {
  const measured = new Map() // key → 顯示用編號
  const noData = new Map()
  for (const r of ds.allRows) {
    const k = subjectKey(r.code)
    if (!k) continue
    if (filled(r)) measured.set(k, subjectOf(r.code))
    else noData.set(k, subjectOf(r.code))
  }
  const list = new Map(rosterOf(ds.name).map((c) => [subjectKey(c), c]))
  const notMeasured = [...list]
    .filter(([k]) => !measured.has(k))
    .map(([k, code]) => ({ code, reason: noData.has(k) ? '未有任何配戴資料' : '沒有這位受試者的資料' }))
    .sort((a, b) => byCodeNum(a.code, b.code))
  const extra = [...measured].filter(([k]) => !list.has(k)).map(([, c]) => c).sort(byCodeNum)
  return { measured: measured.size, onList: list.size, measuredOnList: measured.size - extra.length, notMeasured, extra }
}
const coverage = computed(() => Object.fromEntries(shown.value.map((ds) => [ds.name, coverageOf(ds)])))
const covOpen = ref(false)
const covName = ref('')
const covData = computed(() => coverage.value[covName.value])
// 缺少量測者的備註：存在 app_settings（key = watch_miss_notes，內容為 { 受試者鍵: 備註 } 的 JSON），每台電腦都一樣
const MISS_NOTE_KEY = 'watch_miss_notes'
const missNotes = ref({})
const noteDraft = ref({})
const parseNotes = (v) => { try { return JSON.parse(v || '{}') || {} } catch { return {} } }
async function loadMissNotes() {
  try { missNotes.value = parseNotes(await api.getSetting(MISS_NOTE_KEY)) } catch { missNotes.value = {} }
}
const missNoteOf = (code) => missNotes.value[subjectKey(code)] || ''
/** Enter = 儲存；中文輸入法選字時的 Enter 不算 */
function onNoteEnter(e, code) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  commitNote(code)
}
const savingNotes = new Set()
async function commitNote(code) {
  const draft = noteDraft.value[code]
  if (draft === undefined || savingNotes.has(code)) return
  const text = draft.trim()
  if (text === missNoteOf(code)) { delete noteDraft.value[code]; return }
  savingNotes.add(code)
  try {
    // 先讀最新的再合併，避免蓋掉其他電腦剛存的備註
    const notes = parseNotes(await api.getSetting(MISS_NOTE_KEY))
    if (text) notes[subjectKey(code)] = text
    else delete notes[subjectKey(code)]
    await api.setSetting(MISS_NOTE_KEY, Object.keys(notes).length ? JSON.stringify(notes) : '')
    missNotes.value = notes
    delete noteDraft.value[code]
    ElMessage.success(text ? `已儲存 ${code} 的備註` : `已清除 ${code} 的備註`)
  } catch (e) {
    ElMessage.error('備註儲存失敗：' + e.message)
  } finally {
    savingNotes.delete(code)
  }
}
function openCov(ds) {
  noteDraft.value = {}
  loadMissNotes()
  covName.value = ds.name
  covOpen.value = true
}

// 切回這個分頁時自動更新（其他電腦可能剛上傳新資料）
const onVisible = () => { if (document.visibilityState === 'visible') { loadDatasets(); loadRoster(); loadMissNotes() } }
onMounted(() => { loadDatasets(); loadRoster(); loadMissNotes(); document.addEventListener('visibilitychange', onVisible) })
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))

/**
 * 下載分析結果（Excel）：
 *   「描述性統計」工作表 = 畫面上的統計表（目前勾選的資料組），第一列為配戴率
 *   「配戴率」工作表 = 配戴率摘要（全部量測，與畫面上的配戴率表相同）
 *   每組一個工作表 = 系統裡目前的資料（編號、第幾次量測、量測開始日期、天數、17 個指標、配戴率（最後一欄，與原始 Excel 相同））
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
    // 配戴率：全部量測（不受門檻影響，與畫面上的配戴率表一致）
    const wearBody = hasWear.value
      ? [['配戴率（%）（全部量測）', ...wearRows.value.flatMap((w) => [w.s.n || '—', meanSd(w.s, 1), medIqr(w.s, 1), minMax(w.s, 1)])]]
      : []
    const body = descRows.value.map((row) => [
      label(row.metric),
      ...shown.value.flatMap((ds) => {
        const s = row.stats[ds.name]
        const d = row.metric.digits
        return [s?.n || '—', meanSd(s, d), medIqr(s, d), minMax(s, d)]
      })
    ])
    const desc = XLSX.utils.aoa_to_sheet([head1, head2, ...wearBody, ...body, [], ['每位受試者只取一次量測：缺值最少的一次；一樣多時取量測天數較長的一次。']])
    desc['!merges'] = shown.value.map((_, i) => ({ s: { r: 0, c: 1 + i * 4 }, e: { r: 0, c: 4 + i * 4 } }))
    desc['!cols'] = [{ wch: 24 }, ...shown.value.flatMap(() => [{ wch: 5 }, { wch: 16 }, { wch: 22 }, { wch: 16 }])]
    XLSX.utils.book_append_sheet(wb, desc, '描述性統計')

    if (hasWear.value) {
      const pct = (k, n) => (n ? `${k}（${Math.round((k / n) * 100)}%）` : '—')
      const wearAoa = [
        ['組別', '有配戴率的量測', '沒有配戴率的量測', '平均 ± SD', '中位數 [Q1–Q3]', '最小–最大', `≥ ${WEAR_HIGH}%`, `${WEAR_LOW}–${WEAR_HIGH}%`, `< ${WEAR_LOW}%`],
        ...wearRows.value.map((w) => [w.ds.name, w.s.n, w.unknown, meanSd(w.s, 1), medIqr(w.s, 1), minMax(w.s, 1), pct(w.high, w.s.n), pct(w.mid, w.s.n), pct(w.low, w.s.n)]),
        [],
        [`配戴率以全部量測計算${wearMin.value != null ? `；其他統計已排除配戴率低於 ${wearMin.value}% 的量測` : ''}。`]
      ]
      const wsW = XLSX.utils.aoa_to_sheet(wearAoa)
      wsW['!cols'] = [10, 14, 16, 14, 20, 14, 12, 12, 12].map((wch) => ({ wch }))
      XLSX.utils.book_append_sheet(wb, wsW, '配戴率')
    }

    for (const ds of shown.value) {
      const metrics = METRICS.filter((m) => ds.found.includes(m.key))
      const withWear = ds.rows.some((r) => r.wear != null)
      const aoa = [
        ['編號', '第幾次量測', '量測開始日期', '量測天數', ...metrics.map(label), ...(withWear ? ['配戴率（%）'] : [])],
        ...ds.rows.map((r) => [r.code, r.visit, r.start ? r.start.replaceAll('-', '/') : '', r.days ?? '', ...metrics.map((m) => r.values[m.key] ?? ''), ...(withWear ? [r.wear ?? ''] : [])])
      ]
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = [{ wch: 13 }, { wch: 10 }, { wch: 13 }, { wch: 9 }, ...metrics.map(() => ({ wch: 14 })), ...(withWear ? [{ wch: 11 }] : [])]
      XLSX.utils.book_append_sheet(wb, ws, ds.name.replace(/[\\/?*[\]:]/g, '_').slice(0, 31))
    }
    const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    saveBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `腕動儀_分析結果_${shown.value.map((d) => d.name).join('_')}.xlsx`)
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

// 組別固定配色（與多重用藥報告一致）：MOHWB 青綠、LLD 靛藍、AD 玫瑰；其他組別依色槽
const GROUP_COLOR = { MOHWB: '#0d9488', LLD: '#4f46e5', AD: '#be123c' }
const GROUP_BG = { MOHWB: '#ccfbf1', LLD: '#e0e7ff', AD: '#ffe4e6' }
const colorOf = (ds) => GROUP_COLOR[String(ds.name).toUpperCase()] || PALETTE[ds.slot % PALETTE.length]
const bgOf = (ds) => GROUP_BG[String(ds.name).toUpperCase()] || '#f1f5f9'

// ---------- 配戴率門檻：低於門檻的量測不列入任何統計（沒有配戴率紀錄的量測一律列入） ----------
const WEAR_KEY = 'watch-wear-min'
const wearText = ref(localStorage.getItem(WEAR_KEY) || '')
watch(wearText, (v) => {
  const t = String(v ?? '').trim()
  if (t) localStorage.setItem(WEAR_KEY, t)
  else localStorage.removeItem(WEAR_KEY)
})
/** 目前的門檻（%）；空白或不合法 = null（不限） */
const wearMin = computed(() => {
  const t = String(wearText.value ?? '').trim()
  const n = Number(t)
  return t && Number.isFinite(n) && n > 0 && n <= 100 ? n : null
})
const keepRow = (r) => wearMin.value == null || r.wear == null || r.wear >= wearMin.value

/** 勾選的資料組；rows = 通過配戴率門檻的量測、allRows = 全部量測、best = 每人取最好的一次 */
const shown = computed(() =>
  datasets.value
    .filter((d) => selected.value.includes(d.name))
    .map((d) => {
      const rows = d.rows.filter(keepRow)
      return { ...d, allRows: d.rows, rows, best: bestPerSubject(rows) }
    })
)
const excludedCount = computed(() => shown.value.reduce((s, ds) => s + ds.allRows.length - ds.rows.length, 0))

// ---------- 配戴率分析（用全部量測，不受門檻影響） ----------
const WEAR_HIGH = 90
const WEAR_LOW = 70
const hasWear = computed(() => shown.value.some((ds) => ds.allRows.some((r) => r.wear != null)))
const wearRows = computed(() =>
  shown.value.map((ds) => {
    const vals = ds.allRows.map((r) => r.wear).filter((v) => v != null)
    return {
      ds,
      s: describe(vals),
      high: vals.filter((v) => v >= WEAR_HIGH).length,
      mid: vals.filter((v) => v >= WEAR_LOW && v < WEAR_HIGH).length,
      low: vals.filter((v) => v < WEAR_LOW).length,
      unknown: ds.allRows.filter((r) => r.wear == null && filled(r)).length,
      empty: ds.allRows.filter((r) => r.wear == null && !filled(r)).length
    }
  })
)
// 缺失名單彈窗
const missOpen = ref(false)
const missName = ref('')
const missDs = computed(() => shown.value.find((d) => d.name === missName.value))
const missList = computed(() => {
  const rows = (missDs.value?.allRows || []).filter((r) => r.wear == null)
  return { noWear: rows.filter(filled), empty: rows.filter((r) => !filled(r)) }
})
/** 缺什麼：未有配戴率、未有 IV、IS…（只列這組 Excel 有的指標） */
const missText = (r) => ['配戴率', ...METRICS.filter((m) => missDs.value?.found.includes(m.key) && r.values[m.key] == null).map((m) => m.label)].map((x, i) => (i ? x : '未有' + x)).join('、')
function openMiss(ds) {
  missName.value = ds.name
  missOpen.value = true
}
const pctText = (k, n) => (n ? `${k}（${Math.round((k / n) * 100)}%）` : '—')
const wearGroups = computed(() =>
  shown.value.map((ds) => ({
    name: ds.name,
    color: colorOf(ds),
    points: ds.allRows.filter((r) => r.wear != null).map((r, i) => ({ id: r.code || `#${i + 1}`, v: r.wear }))
  }))
)
const wearRefLines = computed(() => [
  { v: WEAR_HIGH, label: `${WEAR_HIGH}%`, color: '#0d9488' },
  { v: WEAR_LOW, label: `${WEAR_LOW}%`, color: '#d97706' },
  ...(wearMin.value != null && wearMin.value !== WEAR_HIGH && wearMin.value !== WEAR_LOW ? [{ v: wearMin.value, label: `門檻 ${wearMin.value}%`, color: '#be123c' }] : [])
])
/** 偏低的界線：有設門檻用門檻，沒有用 70% */
const lowLimit = computed(() => wearMin.value ?? WEAR_LOW)
const lowWear = computed(() =>
  shown.value
    .flatMap((ds) => ds.allRows.filter((r) => r.wear != null && r.wear < lowLimit.value).map((r) => ({ ...r, ds })))
    .sort((a, b) => a.wear - b.wear)
)
const wearSwarmRef = ref()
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

// ================= 報告式儀表板（SVG 圖表） =================

/** 指標分組（Table 1 的分組標題） */
const METRIC_SECTIONS = [
  ['睡眠', ['SPT', 'Sleep_in_SPT', 'SE', 'WASO', 'SRI']],
  ['活動量與晝夜節律', ['ENMO', 'M5', 'L5', 'IS', 'IV']],
  ['光照暴露', ['LUX_MEAN_1000', 'LUX_MEAN_2500', 'LUX_MAX_1000', 'LUX_MAX_2500']],
  ['中高強度身體活動（MVPA）', ['MVPA_E1M', 'MVPA_E5M', 'MVPA_E10M']]
]
const metricByKey = Object.fromEntries(METRICS.map((m) => [m.key, m]))

/** p 值徽章：顯著為綠底、星號標示 */
const pBadge = (p) => {
  if (p == null) return { cls: 'b-ns', text: '—' }
  const stars = p < 0.001 ? ' ***' : p < 0.01 ? ' **' : p < 0.05 ? ' *' : ''
  return { cls: p < 0.05 ? 'b-sig' : 'b-ns', text: (p < 0.001 ? '<.001' : p.toFixed(3)) + stars }
}

// ---------- KPI ----------
const totalN = computed(() => shown.value.reduce((s, ds) => s + ds.best.length, 0))
const totalRows = computed(() => shown.value.reduce((s, ds) => s + ds.rows.length, 0))
const totalPairs = computed(() => shown.value.reduce((s, ds) => s + pairCount(ds), 0))
const overallRange = computed(() => dateRange(shown.value.flatMap((ds) => ds.rows)))
const sigGroupCount = computed(() => welchRows.value.filter((r) => r.r && r.r.p < 0.05).length)
const sigPairedCount = computed(() => pairedRows.value.filter((r) => r.r && r.r.p < 0.05).length)
const kpis = computed(() => [
  { label: '分析受試者', val: `${totalN.value} 人`, sub: shown.value.map((ds) => `${ds.name} ${ds.best.length}`).join('・') },
  { label: '量測筆數', val: `${totalRows.value} 筆`, sub: `量測期間 ${overallRange.value}` },
  { label: '有前後測的受試者', val: `${totalPairs.value} 人`, sub: shown.value.map((ds) => `${ds.name} ${pairCount(ds)}`).join('・') },
  { label: `組間顯著差異（${groupA.value || '—'} vs ${groupB.value || '—'}）`, val: `${sigGroupCount.value} / ${METRICS.length}`, sub: 'Welch t 檢定 p < .05 的指標數' },
  { label: `前後測顯著變化（${pairedGroup.value || '—'}）`, val: `${sigPairedCount.value} / ${METRICS.length}`, sub: '成對 t 檢定 p < .05 的指標數' }
])

// ---------- 資料品質稽核 ----------
const qualityNotes = computed(() => {
  const notes = []
  for (const ds of shown.value) {
    const empty = emptyCount(ds)
    const noDate = ds.rows.filter((r) => filled(r) && !r.start).length
    const miss = METRICS.filter((m) => ds.found.includes(m.key))
      .map((m) => ({ m, k: ds.best.filter((r) => r.values[m.key] == null).length }))
      .filter((x) => x.k > 0)
    const parts = []
    if (empty) parts.push(`${empty} 筆量測完全沒有數值（退出或沒資料），不列入分析`)
    if (noDate) parts.push(`${noDate} 筆沒有量測日期，不畫在時間趨勢圖`)
    if (miss.length) parts.push('部分指標有缺值：' + miss.map((x) => `${x.m.label}（${x.k} 人）`).join('、'))
    const missingMetrics = METRICS.filter((m) => !ds.found.includes(m.key))
    if (missingMetrics.length) parts.push(`檔案缺少 ${missingMetrics.length} 個指標欄位`)
    const lowW = ds.allRows.filter((r) => r.wear != null && r.wear < WEAR_LOW).length
    if (lowW) parts.push(`${lowW} 筆量測配戴率 < ${WEAR_LOW}%`)
    if (wearMin.value != null && ds.allRows.length > ds.rows.length) parts.push(`配戴率門檻（≥ ${wearMin.value}%）排除 ${ds.allRows.length - ds.rows.length} 筆量測`)
    if (parts.length) notes.push({ tone: 'warn', group: ds.name, text: parts.join('；') + '。' })
    if (pairCount(ds) < 5) notes.push({ tone: 'rose', group: ds.name, text: `只有 ${pairCount(ds)} 人有前後測，成對 t 檢定不具參考價值。` })
  }
  notes.push({ tone: 'teal', group: '分析原則', text: '每位受試者只取一次量測（缺值最少；一樣多時取量測天數較長的一次）；17 個指標各自檢定，未做多重比較校正。' })
  return notes
})

// ---------- Table 1 ----------
const table1 = computed(() =>
  METRIC_SECTIONS.map(([title, keys]) => ({
    title,
    rows: keys.map((k) => {
      const i = METRICS.findIndex((m) => m.key === k)
      return { metric: metricByKey[k], stats: descRows.value[i].stats, welch: welchRows.value[i].r }
    })
  }))
)
/** 平均 ± SD；n 和該組人數不同時加註 n */
const t1Mean = (s, d, ds) => (!s || !s.n ? '—' : `${meanSd(s, d)}${s.n !== ds.best.length ? ` (n=${s.n})` : ''}`)

// ---------- 森林圖 ----------
const forestGroup = computed(() =>
  welchRows.value.map(({ metric, r }) => {
    if (!r) return { label: metric.label, est: null }
    const se = Math.sqrt((r.n1 + r.n2) / (r.n1 * r.n2) + (r.d * r.d) / (2 * (r.n1 + r.n2)))
    const d = metric.digits
    return {
      label: metric.label, est: r.d, lo: r.d - 1.96 * se, hi: r.d + 1.96 * se, p: r.p,
      tip: `<strong>${esc(panelTitle(metric))}</strong><br>${esc(groupA.value)}：${fx(r.m1, d)} ± ${fx(r.sd1, d)}（n=${r.n1}）<br>${esc(groupB.value)}：${fx(r.m2, d)} ± ${fx(r.sd2, d)}（n=${r.n2}）<br>差異 ${fx(r.diff, d)} [${fx(r.ciLow, d)}, ${fx(r.ciHigh, d)}]<br>t(${r.df.toFixed(1)}) = ${r.t.toFixed(2)}，p = ${fmtP(r.p)}<br>Cohen's d = ${r.d.toFixed(2)}`
    }
  })
)
const forestPaired = computed(() =>
  pairedRows.value.map(({ metric, r }) => {
    if (!r) return { label: metric.label, est: null }
    const se = Math.sqrt(1 / r.n + (r.dz * r.dz) / (2 * r.n))
    const d = metric.digits
    return {
      label: metric.label, est: r.dz, lo: r.dz - 1.96 * se, hi: r.dz + 1.96 * se, p: r.p,
      tip: `<strong>${esc(panelTitle(metric))}</strong>（n=${r.n}）<br>第 1 次：${fx(r.m1, d)} ± ${fx(r.sd1, d)}<br>第 2 次：${fx(r.m2, d)} ± ${fx(r.sd2, d)}<br>變化 ${fx(r.diff, d)} [${fx(r.ciLow, d)}, ${fx(r.ciHigh, d)}]<br>t(${r.df}) = ${r.t.toFixed(2)}，p = ${fmtP(r.p)}<br>dz = ${r.dz.toFixed(2)}`
    }
  })
)

// ---------- 盒鬚圖＋散佈點、配對斜線圖（單一指標，可切換） ----------
const boxMetric = ref('SE')
const slopeMetric = ref('SE')
const boxGroups = computed(() => {
  const m = boxMetric.value
  const order = [groupA.value, groupB.value, ...shown.value.map((d) => d.name).filter((n) => n !== groupA.value && n !== groupB.value)]
  return order.map(byName).filter(Boolean).map((ds) => ({
    name: ds.name,
    color: colorOf(ds),
    points: ds.found.includes(m) ? ds.best.filter((r) => r.values[m] != null).map((r) => ({ id: r.code, v: r.values[m] })) : []
  }))
})
const boxWelch = computed(() => welchRows.value.find((x) => x.metric.key === boxMetric.value)?.r)
const slopeRow = computed(() => pairedRows.value.find((x) => x.metric.key === slopeMetric.value))
// ---------- 進階學術圖表 ----------
const advVars = computed(() => METRICS.filter((m) => shown.value.some((ds) => ds.found.includes(m.key))).map((m) => ({ key: m.key, label: m.label, unit: m.unit, digits: m.digits })))
const advSubjects = computed(() => shown.value.flatMap((ds) => ds.best.map((r) => ({ id: r.code, ds: ds.name, values: r.values }))))
const advGroupings = computed(() => [{ id: 'group', label: '組別', groups: shown.value.map((ds) => ({ name: ds.name, color: colorOf(ds) })), groupOf: (s) => s.ds, roc: [groupA.value, groupB.value] }])
// 同一面向的指標本來就高度相關（例如 ENMO 與 MVPA），散佈圖預設挑不同面向
const sameDomain = (a, b) => DOMAIN[a] && DOMAIN[a] === DOMAIN[b]

// ---------- 圖說：用白話解釋結果代表什麼（可複製到論文／報告） ----------
const wearNote = () => (wearMin.value != null ? `（統計已排除配戴率低於 ${wearMin.value}% 的量測）` : '')
const unitText = (m) => (m.unit === '%' ? '%' : m.unit ? ` ${m.unit}` : '')
const ERR_WORD = { SE: '標準誤（SE）', SD: '標準差（SD）', CI: '95% 信賴區間' }
const UNIT_WORD = { day: '每日', week: '每週', month: '每月' }

/** 組間：與 B 相比，A 在哪些指標顯著較高／較低，代表什麼 */
function groupInterp() {
  const A = groupA.value, B = groupB.value
  if (!A || !B || A === B) return ''
  const tested = welchRows.value.filter((r) => r.r)
  if (!tested.length) return ''
  const sig = tested.filter((r) => r.r.p < 0.05).sort((x, y) => Math.abs(y.r.d) - Math.abs(x.r.d))
  const head = `與 ${B}（n = ${byName(B)?.best.length ?? 0}）相比，${A}（n = ${byName(A)?.best.length ?? 0}）`
  if (!sig.length) return `${head}在 ${tested.length} 項腕動儀指標皆無顯著差異（Welch t 檢定，p 均 ≥ .05），表示兩組的睡眠、活動量、晝夜節律與光照暴露大致相近${wearNote()}。`
  const up = sig.filter((r) => r.r.d > 0), down = sig.filter((r) => r.r.d < 0)
  const parts = [
    up.length ? `${up.map((r) => withStat(r.metric.key, 'd', r.r.d, r.r.p)).join('、')}較高` : '',
    down.length ? `${down.map((r) => withStat(r.metric.key, 'd', r.r.d, r.r.p)).join('、')}較低` : ''
  ].filter(Boolean)
  const mean = meaningList(sig.map((r) => ({ key: r.metric.key, up: r.r.d > 0 })))
  const rest = tested.length - sig.length
  return `${head}的${parts.join('，')}；整體而言，${A} 組${mean.join('，')}${rest ? `；其餘 ${rest} 項指標兩組無顯著差異` : ''}（Welch t 檢定）${wearNote()}。`
}

/** 前後測：第 2 次相較第 1 次，哪些指標顯著上升／下降，代表什麼 */
function pairedInterp() {
  const ds = pairedDs.value
  const pc = ds ? pairCount(ds) : 0
  if (!ds || !pc) return ''
  const tested = pairedRows.value.filter((r) => r.r)
  if (!tested.length) return ''
  const sig = tested.filter((r) => r.r.p < 0.05).sort((x, y) => Math.abs(y.r.dz) - Math.abs(x.r.dz))
  const few = pc < 5 ? '；因有前後測的人數很少，結果僅供參考' : ''
  const head = `${ds.name} 受試者（n = ${pc}）第 2 次量測與第 1 次相比，`
  if (!sig.length) return `${head}${tested.length} 項腕動儀指標皆無顯著變化（成對 t 檢定，p 均 ≥ .05），表示追蹤期間睡眠、活動量與晝夜節律大致維持穩定${few}${wearNote()}。`
  const up = sig.filter((r) => r.r.dz > 0), down = sig.filter((r) => r.r.dz < 0)
  const parts = [
    up.length ? `${up.map((r) => withStat(r.metric.key, 'dz', r.r.dz, r.r.p)).join('、')}顯著上升` : '',
    down.length ? `${down.map((r) => withStat(r.metric.key, 'dz', r.r.dz, r.r.p)).join('、')}顯著下降` : ''
  ].filter(Boolean)
  const mean = meaningList(sig.map((r) => ({ key: r.metric.key, up: r.r.dz > 0 })))
  const rest = tested.length - sig.length
  return `${head}${parts.join('，')}；代表追蹤時${mean.join('，')}${rest ? `；其餘 ${rest} 項指標前後無顯著變化` : ''}（成對 t 檢定）${few}${wearNote()}。`
}

const captions = computed(() => {
  if (!shown.value.length) return {}
  const A = groupA.value, B = groupB.value
  const out = {}

  // 配戴率：整體配戴情形與低配戴率的量測
  const ww = wearRows.value.filter((w) => w.s.n)
  if (ww.length) {
    const good = ww.every((w) => w.s.median >= WEAR_HIGH)
    const lowTotal = ww.reduce((s, w) => s + w.low, 0)
    out.wear = `各組配戴率中位數為 ${ww.map((w) => `${w.ds.name} ${w.s.median.toFixed(1)}%`).join('、')}，配戴率 ≥ ${WEAR_HIGH}% 的量測比例分別為 ${ww.map((w) => `${Math.round((w.high / w.s.n) * 100)}%`).join('、')}，${good ? '整體配戴情形良好，資料可代表受試者的日常作息' : '部分組別配戴率偏低，解讀時需留意資料完整度'}` +
      (lowTotal ? `；配戴率低於 ${WEAR_LOW}% 的量測共 ${lowTotal} 筆（${ww.filter((w) => w.low).map((w) => `${w.ds.name} ${w.low} 筆`).join('、')}），這些量測可能無法完整反映受試者的實際作息${wearNote()}。` : `，沒有配戴率低於 ${WEAR_LOW}% 的量測。`)
  }

  out.forestGroup = groupInterp()
  out.figBox = out.forestGroup

  // 盒鬚圖：單一指標兩組比較
  const bm = metricByKey[boxMetric.value]
  const bw = boxWelch.value
  if (bm && bw && A && B && A !== B) {
    const mm = meaningOf(bm.key)
    const u = unitText(bm)
    const higher = bw.m1 > bw.m2
    out.box = `${A} 組的${mm.name}平均為 ${fx(bw.m1, bm.digits)}${u}，${B} 組為 ${fx(bw.m2, bm.digits)}${u}，` +
      (bw.p < 0.05
        ? `${A} 組顯著較${higher ? '高' : '低'}（Welch t 檢定，${pText(bw.p)}），表示 ${A} 組${higher ? mm.hi : mm.lo}`
        : `兩組無顯著差異（Welch t 檢定，${pText(bw.p)}），表示兩組在這方面相近`) + `${wearNote()}。`
  }

  out.forestPaired = pairedInterp()
  out.figPaired = out.forestPaired

  // 個別受試者前後測：幾人上升、幾人下降、平均變化
  const sr = slopeRow.value
  const sm = metricByKey[slopeMetric.value]
  if (sr?.n && sm && pairedDs.value) {
    const mm = meaningOf(sm.key)
    const u = unitText(sm)
    const up = sr.pairs.filter((p) => p.second > p.first).length
    const down = sr.pairs.filter((p) => p.second < p.first).length
    const avg = sr.r ? `，平均由 ${fx(sr.r.m1, sm.digits)}${u} 變為 ${fx(sr.r.m2, sm.digits)}${u}` : ''
    const verdict = !sr.r ? '' : sr.r.p < 0.05
      ? `，整體變化達顯著（成對 t 檢定，${pText(sr.r.p)}），表示追蹤時整體而言${sr.r.m2 > sr.r.m1 ? mm.hi : mm.lo}`
      : `，整體變化未達顯著（成對 t 檢定，${pText(sr.r.p)}），表示前後大致持平、個別差異較大`
    out.slope = `${pairedDs.value.name} 的 ${sr.n} 位受試者中，${up} 位第 2 次的${mm.name}上升、${down} 位下降${avg}${verdict}${wearNote()}。`
  }

  // 相關矩陣：挑跨類別、顯著、最強的 3 組，用白話說明
  const { labels, cells, n } = corr.value
  if (n) {
    const keys = labels.map((l) => METRICS.find((m) => m.label === l)?.key)
    const pairs = []
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
      const c = cells[i][j]
      if (c && c.p < 0.05) pairs.push({ a: keys[i], b: keys[j], ...c, dom: [DOMAIN[keys[i]], DOMAIN[keys[j]]].sort().join('-'), cross: DOMAIN[keys[i]] !== DOMAIN[keys[j]] })
    }
    const pool = (pairs.some((p) => p.cross) ? pairs.filter((p) => p.cross) : pairs).sort((x, y) => Math.abs(y.rho) - Math.abs(x.rho))
    const usedDom = new Set()
    const pick = pool.filter((p) => !usedDom.has(p.dom) && usedDom.add(p.dom)).slice(0, 3)
    out.heat = !pick.length
      ? `在 ${n} 位受試者中，不同類別的腕動儀指標之間沒有達顯著的相關（Spearman 等級相關，p 均 ≥ .05）${wearNote()}。`
      : `在 ${n} 位受試者中，` + pick.map((p) => {
          const ma = meaningOf(p.a), mb = meaningOf(p.b)
          const pos = p.rho > 0
          return `${ma.name}與${mb.name}呈${corrStrength(p.rho)}${pos ? '正' : '負'}相關（ρ = ${rhoText(p.rho)}，${pText(p.p)}），也就是${ma.hi}的人，往往${pos ? mb.hi : mb.lo}`
        }).join('；') + `（Spearman 等級相關；相關性不代表因果關係）${wearNote()}。`
  }

  out.figTrend = `${shown.value.map((ds) => ds.name).join('、')} 在 ${METRICS.length} 項腕動儀指標的時間趨勢，依量測開始日期以${UNIT_WORD[unit.value]}平均呈現，可觀察各組指標是否隨時間（例如季節）而變化${wearNote()}。`
  out.line = `${shown.value.map((ds) => ds.name).join('、')} 在 ${METRICS.length} 項腕動儀指標第 1 次與第 2 次量測的平均值，誤差線為${ERR_WORD[errType.value]}；線往上表示第 2 次的平均較高，往下表示較低${wearNote()}。`
  return out
})
const pLabel = (r, prefix) => (r ? `${prefix} p = ${r.p < 0.001 ? '<.001' : r.p.toFixed(3)}` : '')

// ---------- 指標相關矩陣（全部勾選組別、每人一次量測） ----------
const corr = computed(() => {
  const rows = shown.value.flatMap((ds) => ds.best)
  const keys = METRICS.filter((m) => shown.value.some((ds) => ds.found.includes(m.key))).map((m) => m.key)
  const cols = keys.map((k) => rows.map((r) => r.values[k] ?? null))
  return {
    labels: keys.map((k) => metricByKey[k].label),
    n: rows.length,
    cells: keys.map((_, i) => keys.map((__, j) => (i === j ? null : spearman(cols[i], cols[j]))))
  }
})
/** 相關最強的前 5 組（排除對角線、重複） */
const topCorr = computed(() => {
  const out = []
  const { labels, cells } = corr.value
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (cells[i][j]) out.push({ a: labels[i], b: labels[j], ...cells[i][j] })
  return out.sort((x, y) => Math.abs(y.rho) - Math.abs(x.rho)).slice(0, 5)
})

// ---------- SVG 圖表下載 PNG（解析度共用上方輸入框） ----------
const forestGroupRef = ref()
const forestPairedRef = ref()
const boxSwarmRef = ref()
const slopeRef = ref()
const heatRef = ref()
async function exportSvg(comp, name) {
  const dpi = currentDpi()
  if (dpi == null) return ElMessage.error(`解析度請輸入 ${DPI_MIN}～${DPI_MAX} 之間的數字（不填＝ ${EXPORT_DPI} dpi）`)
  // 模板裡傳進來的 ref 已經自動解開成元件本身；保險起見兩種都接受
  const svgEl = (comp?.value ?? comp)?.svg
  if (!svgEl) return ElMessage.error('找不到圖表，請稍後再試')
  try {
    await svgToPng(svgEl, `腕動儀_${safe(name)}_${dpi}dpi.png`, dpi)
  } catch (e) {
    ElMessage.error('圖片產生失敗：' + e.message)
  }
}

// ---------- 區段導覽 ----------
const SECTIONS = [['sec-overview', '1. 資料概況'], ['sec-group', '2. 組間比較'], ['sec-paired', '3. 前後測'], ['sec-corr', '4. 指標相關'], ['sec-figs', '5. 論文圖表'], ['sec-adv', '6. 進階圖表'], ['sec-mantel', '7. Mantel'], ['sec-spag', '8. 個別軌跡']]
// ---------- 7. Mantel：臨床面向（量表／用藥／抽血）× 腕動儀指標 ----------
const linked = ref({ watch: [], scale: null, cohort: null, meds: [] })
const linkLoading = ref(true)
loadLinked(['scale', 'cohort', 'meds']).then((v) => { linked.value = v }).finally(() => { linkLoading.value = false })
const mGroup = ref('全部')
const mGroups = computed(() => ['全部', ...shown.value.map((d) => d.name)])
const mGroupCur = computed(() => (mGroups.value.includes(mGroup.value) ? mGroup.value : '全部'))
const mSubjects = computed(() => {
  const sb = scaleBaselineByKey(linked.value.scale), md = medsByKey(linked.value.meds), ch = cohortByKey(linked.value.cohort, 'P1')
  const out = []
  for (const ds of shown.value) {
    if (mGroupCur.value !== '全部' && ds.name !== mGroupCur.value) continue
    for (const r of bestPerSubject(ds.rows.filter((x) => x.visit === 1))) {
      const k = subjectKey(r.code)
      out.push({ key: k, w: r.values, sc: sb.get(k) || {}, med: md.get(k) || null, bm: ch.get(k)?.bm || null })
    }
  }
  return out
})
const mSets = computed(() => clinicalSets(mSubjects.value, { markers: linked.value.cohort?.markers || null }))
const mTargets = computed(() => METRICS.filter((m) => mSubjects.value.some((x) => x.w[m.key] != null)).map((m) => ({ key: m.key, label: m.label, get: (x) => x.w[m.key] ?? null })))

// ---------- 8. 個別軌跡：同一人多次量測 ----------
const spRef = ref()
const spDs = ref('')
const spMetric = ref('SE')
const multiVisit = (ds) => { const by = {}; for (const r of ds.rows) (by[subjectKey(r.code)] ||= new Set()).add(r.visit); return Object.values(by).some((v) => v.size >= 2) }
const spOpts = computed(() => shown.value.filter(multiVisit).map((d) => d.name))
const spDsCur = computed(() => (spOpts.value.includes(spDs.value) ? spDs.value : spOpts.value[0]))
const medianOf = (a) => { const v = [...a].sort((x, y) => x - y); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null }
const spData = computed(() => {
  const ds = shown.value.find((d) => d.name === spDsCur.value)
  if (!ds) return null
  const visits = [...new Set(ds.rows.map((r) => r.visit))].sort((a, b) => a - b)
  const by = new Map()
  for (const v of visits) {
    for (const r of bestPerSubject(ds.rows.filter((x) => x.visit === v))) {
      const k = subjectKey(r.code)
      if (!by.has(k)) by.set(k, { id: subjectOf(r.code), rows: {} })
      by.get(k).rows[v] = r
    }
  }
  // 距第 1 次的天數：用量測開始日期；日期缺漏或順序異常時用該次的中位天數
  const gapOf = (o, v) => {
    const a = o.rows[visits[0]]?.start, b = o.rows[v]?.start
    if (!a || !b) return null
    const d = Math.round((new Date(b) - new Date(a)) / 864e5)
    return d > 0 ? d : null
  }
  const medDay = Object.fromEntries(visits.map((v, i) => [v, i === 0 ? 0 : Math.round(medianOf([...by.values()].map((o) => gapOf(o, v)).filter((d) => d != null)) ?? 28 * i)]))
  let filled = 0
  const subjects = [...by.values()].map((o) => ({
    id: o.id,
    pts: visits.filter((v) => o.rows[v] && o.rows[v].values[spMetric.value] != null).map((v, i) => {
      let day = v === visits[0] ? 0 : gapOf(o, v)
      if (day == null) { day = medDay[v]; if (v !== visits[0]) filled++ }
      return { time: `第 ${v} 次`, day, v: o.rows[v].values[spMetric.value] }
    })
  })).filter((x) => x.pts.length).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
  return { subjects, refs: visits.map((v) => ({ label: `第 ${v} 次`, day: medDay[v] })), multi: subjects.filter((x) => x.pts.length > 1).length, filled }
})
const spCaption = computed(() => {
  const d = spData.value
  if (!d) return ''
  const m = metricByKey[spMetric.value], mean = meaningOf(spMetric.value)
  return spaghettiCaption({
    who: spDsCur.value, label: mean.name, unit: m.unit, digits: m.digits, better: '', refs: d.refs, subjects: d.subjects,
    tail: `數值上升代表${mean.hi}，下降代表${mean.lo}。${d.filled ? `有 ${d.filled} 筆量測日期缺漏或早於第 1 次，以該次的中位天數代替。` : ''}本圖呈現個別差異，前後是否有顯著變化請見「3. 前後測變化」。`
  })
})

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const toggleGroup = (name) => {
  selected.value = selected.value.includes(name) ? selected.value.filter((n) => n !== name) : [...selected.value, name]
}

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
