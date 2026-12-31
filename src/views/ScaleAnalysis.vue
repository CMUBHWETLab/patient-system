<template>
  <div class="rpt">
    <!-- ================= HERO ================= -->
    <section class="hero">
      <div class="hero-top">
        <div class="hero-text">
          <div class="hero-kicker">PSQI · NPI-Q · HAMD</div>
          <h1>受試者量表分析</h1>
          <p v-if="data" class="hero-sub">
            睡眠品質（PSQI：AD {{ pA.subjects.length }} 位、LLD {{ pL.subjects.length }} 位）、AD 精神行為症狀（NPI-Q：{{ npi.subjects.length }} 位）、LLD 憂鬱嚴重度（HAMD：{{ hd.subjects.length }} 位）
          </p>
          <p v-else class="hero-sub">上傳量表 Excel（工作表名稱含 PSQI、NPI、HAMD，例如 AD-PSQI、LLD-HAMD）後，自動產生統計、學術圖表與圖說。</p>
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
        <span class="hero-pill">統計：Mann–Whitney U・Wilcoxon 符號等級・Friedman・Fisher・McNemar・BH-FDR・bootstrap 95% CI</span>
      </div>
    </section>

    <div v-if="loading" v-loading="true" class="card empty" />
    <div v-else-if="!data" class="card empty">
      <el-empty description="還沒有量表資料，請按右上角「上傳 Excel」" />
    </div>

    <template v-else>
      <div class="navbar">
        <nav class="nav-links">
          <a v-for="[id, text] in SECTIONS" :key="id" @click="scrollTo(id)">{{ text }}</a>
        </nav>
      </div>

      <div class="kpi-grid">
        <div v-for="k in kpis" :key="k.label" class="kpi-card">
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-val" :style="{ color: k.color }">{{ k.val }}</div>
          <div class="kpi-sub">{{ k.sub }}</div>
        </div>
      </div>

      <div class="callout">
        <strong>缺失資料的處理：</strong>AD 評估 2 次（Baseline、T1-E），LLD 評估 3 次（Baseline、T1-4W、T1-E）。每次比較只用該時間點有分數的人；只評過一次者只納入 Baseline 的比較，完全沒有分數者不納入。
        <template v-if="notes.length">{{ notes.join('；') }}。</template>
      </div>
      <MissingPanel :items="missing.items" :rows="missing.rows" note="應有的評估：AD 為 PSQI、NPI-Q 各 2 次（Baseline、T1-E）；LLD 為 PSQI、HAMD 各 3 次（Baseline、T1-4W、T1-E）。受試者名單為該組任一量表工作表出現過的編號；該時間點沒有總分即視為缺失（補測、換腕動儀等非標準時間點不計）。" />
      <div v-if="mismatch.length" class="callout warn">
        <strong>資料提醒：</strong>{{ mismatch.length }} 筆總分與分項加總不一致（{{ mismatch.slice(0, 4).map((m) => `${m.sheet} ${m.id} ${m.time}：Excel ${m.excel}、加總 ${m.calc}`).join('；') }}），分析沿用 Excel 的總分，請確認。
      </div>

      <!-- ================= 1. PSQI：AD vs LLD ================= -->
      <section id="sc-psqi" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">1</span>睡眠品質：AD vs LLD（PSQI）</h2>
            <p class="section-desc">
              PSQI 總分 0–21（越高睡眠越差，&gt; 5 為睡眠品質不良）與 7 個分項（各 0–3）；Mann–Whitney U，總分與 7 個分項分別以 BH-FDR 校正；r 為 rank-biserial（&gt; 0 代表 AD 較高）。
              第 2 次比較對齊時間：AD 的 T1-E 距 baseline 中位數 {{ day(pA, 'T1-E') }} 天、LLD 的 T1-4W {{ day(pL, 'T1-4W') }} 天（LLD 的 T1-E 為 {{ day(pL, 'T1-E') }} 天）。
            </p>
          </div>
          <div class="seg-control">
            <button v-for="c in PSQI_CMPS" :key="c.id" class="seg-btn" :class="{ active: pCmp === c.id }" @click="pCmp = c.id">{{ c.label }}</button>
          </div>
        </div>
        <div v-if="!pA.subjects.length || !pL.subjects.length" class="callout">需要 AD 與 LLD 兩組的 PSQI 工作表（例如 AD-PSQI、LLD-PSQI）才能比較。</div>
        <template v-else>
          <div class="grid-cmp">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">{{ pc.title }}：PSQI 總分與 7 個分項</h3>
                  <p class="card-sub">AD n = {{ pRows[0]?.a.n || 0 }}、LLD n = {{ pRows[0]?.b.n || 0 }}；點選任一列可切換右圖與下方圖表</p>
                </div>
                <TableDl :busy="dlBusy" @word="dlTable('psqi', 'word')" @excel="dlTable('psqi', 'excel')" />
              </div>
              <div class="table-wrap">
                <table class="cmp-table">
                  <thead><tr><th>指標</th><th class="num">AD 中位數 [IQR]</th><th class="num">LLD 中位數 [IQR]</th><th class="num">r [95% CI]</th><th class="num">p</th><th class="num">q</th></tr></thead>
                  <tbody>
                    <template v-for="r in pRows" :key="r.key">
                      <tr v-if="r.famHead" class="fam"><td colspan="6">{{ r.famHead }}</td></tr>
                      <tr :class="{ picked: r.key === pKey, sig: r.p != null && r.p < 0.05 }" @click="pKey = r.key">
                        <td><strong>{{ r.label }}</strong></td>
                        <td class="num">{{ mi(r.a) }}</td><td class="num">{{ mi(r.b) }}</td>
                        <td class="num">{{ rci(r) }}</td><td class="num">{{ pq(r.p) }}</td><td class="num">{{ pq(r.q) }}</td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
              <FigCaption :text="cap.psqiTable" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">{{ pVar.label }}：AD vs LLD（{{ pc.short }}）</h3>
                  <p class="card-sub">盒鬚圖＋個別受試者；黑色菱形＝平均</p>
                </div>
                <button class="png" @click="exportPng(pBoxRef?.svg, `PSQI_${pc.file}_${pVar.label}`)">PNG</button>
              </div>
              <BoxSwarm ref="pBoxRef" :groups="pBoxGroups" :label="pVar.label" unit="分" :digits="1" integer
                :ref-lines="pKey === 'psqiscore' ? [{ v: 5, label: '> 5 睡眠品質不良', color: '#d97706' }] : []"
                :p-text="pSel?.p != null ? pText(pSel.p) : ''" :p-sig="pSel?.p < 0.05" />
              <FigCaption :text="cap.psqiBox" />
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">睡眠品質不良（PSQI &gt; 5）的比例</h3>
                  <p class="card-sub">{{ pc.title }}；Fisher 精確檢定 {{ poor.p != null ? pText(poor.p) : '' }}</p>
                </div>
                <button class="png" @click="exportPng(poorRef?.svg, `PSQI睡眠不良比例_${pc.file}`)">PNG</button>
              </div>
              <div class="svg-box"><StackedBar100 ref="poorRef" :categories="POOR_CATS" :rows="poor.rows" /></div>
              <FigCaption :text="cap.psqiPoor" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">效果量森林圖：AD vs LLD</h3>
                  <p class="card-sub">rank-biserial r 與 bootstrap 95% CI（2,000 次）；玫瑰色＝p &lt; .05</p>
                </div>
                <button class="png" @click="exportPng(pForestRef?.svg, `PSQI森林圖_${pc.file}`)">PNG</button>
              </div>
              <div class="svg-box"><ForestPlot ref="pForestRef" :rows="forestRows(pRows, 'AD', 'LLD')" x-label="rank-biserial r（AD vs LLD）" left-hint="LLD 較高" right-hint="AD 較高" /></div>
              <FigCaption :text="cap.psqiForest" />
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">{{ pVar.label }} 隨時間的變化</h3>
                  <p class="card-sub">各時間點平均 ± 95% CI（每個時間點用當時有分數的人）</p>
                </div>
                <button class="png" @click="exportPng(pTrajRef?.svg, `PSQI時間變化_${pVar.label}`)">PNG</button>
              </div>
              <TrajectoryChart ref="pTrajRef" :series="pTraj" :x-ticks="pTrajTicks" :label="pVar.label" unit="分" :digits="1" :individuals="false"
                :ref-lines="pKey === 'psqiscore' ? [{ v: 5, label: '> 5 睡眠品質不良', color: '#d97706' }] : []" />
              <FigCaption :text="cap.psqiTraj" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">組內前後變化：{{ pVar.label }}</h3>
                  <p class="card-sub">只用兩次都有分數的人；Wilcoxon 符號等級檢定</p>
                </div>
                <div class="head-tools">
                  <div class="seg-control">
                    <button v-for="w in pWithin" :key="w.id" class="seg-btn" :class="{ active: pwSel === w.id }" @click="pwSel = w.id">{{ w.label }}</button>
                  </div>
                  <button class="png" @click="exportPng(pSlopeRef?.svg, `PSQI組內變化_${pwCur?.file}_${pVar.label}`)">PNG</button>
                </div>
              </div>
              <PairedSlope v-if="pwCur" ref="pSlopeRef" :pairs="pwRow?.pairs || []" :color="GROUP_COLOR[pwCur.group]" :label="pVar.label" unit="分" :digits="1" :labels="pwCur.labels"
                :p-text="pwRow?.p != null ? pText(pwRow.p) : ''" :p-sig="pwRow?.p < 0.05" />
              <FigCaption :text="cap.psqiSlope" />
            </div>
          </div>

          <h3 class="sub-title">進階學術圖表：PSQI（{{ pc.title }}）</h3>
          <AcademicFigures :vars="FIG_PSQI" :subjects="pFigSubjects" :groupings="GROUPING_AD_LLD" :meaning="meaningOf" :file-prefix="`受試者量表分析_PSQI_${pc.file}`" />
        </template>
      </section>

      <!-- ================= 2. NPI-Q：AD ================= -->
      <section id="sc-npi" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">2</span>AD 精神行為症狀：Baseline vs T1-E（NPI-Q）</h2>
            <p class="section-desc">
              配對 n = {{ npiPairs.length }}（{{ npi.subjects.length - npiPairs.length }} 位只有 Baseline，只納入描述）；T1-E 距 baseline 中位數 {{ day(npi, 'T1-E') }} 天。
              Wilcoxon 符號等級檢定，總分、次症候群（Aalten et al., 2007）、12 個症狀領域分別以 BH-FDR 校正；r 為配對 rank-biserial（&lt; 0 代表 T1-E 較低、症狀減輕）。
            </p>
          </div>
        </div>
        <div v-if="!npi.subjects.length" class="callout">沒有 AD 的 NPI-Q 工作表（例如 AD-NPIQ）。</div>
        <template v-else>
          <div class="grid-cmp">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">NPI-Q：Baseline vs T1-E</h3>
                  <p class="card-sub">嚴重度每領域 0–3、照顧者負擔每領域 0–5；點選任一列可切換右圖</p>
                </div>
                <TableDl :busy="dlBusy" @word="dlTable('npi', 'word')" @excel="dlTable('npi', 'excel')" />
              </div>
              <div class="table-wrap tall">
                <table class="cmp-table">
                  <thead><tr><th>指標</th><th class="num">n</th><th class="num">Baseline 中位數 [IQR]</th><th class="num">T1-E 中位數 [IQR]</th><th class="num">平均變化</th><th class="num">r</th><th class="num">p</th><th class="num">q</th></tr></thead>
                  <tbody>
                    <template v-for="r in npiRows" :key="r.key">
                      <tr v-if="r.famHead" class="fam"><td colspan="8">{{ r.famHead }}</td></tr>
                      <tr :class="{ picked: r.key === nKey, sig: r.p != null && r.p < 0.05 }" @click="nKey = r.key">
                        <td><strong>{{ r.label }}</strong></td><td class="num">{{ r.n }}</td>
                        <td class="num">{{ mi(r.a) }}</td><td class="num">{{ mi(r.b) }}</td>
                        <td class="num">{{ chg(r.diff.mean) }}</td><td class="num">{{ r.r == null ? '—' : rhoText(r.r) }}</td>
                        <td class="num">{{ pq(r.p) }}</td><td class="num">{{ pq(r.q) }}</td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
              <FigCaption :text="cap.npiTable" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">{{ nRow?.label }}：Baseline → T1-E</h3>
                  <p class="card-sub">每條線為一位受試者（上升＝玫瑰色、下降＝灰色）；粗黑線＝平均</p>
                </div>
                <button class="png" @click="exportPng(nSlopeRef?.svg, `NPIQ前後測_${nRow?.label}`)">PNG</button>
              </div>
              <PairedSlope ref="nSlopeRef" :pairs="nRow?.pairs || []" :color="GROUP_COLOR.AD" :label="nRow?.label || ''" unit="分" :digits="1" :labels="['Baseline', 'T1-E']"
                :p-text="nRow?.p != null ? pText(nRow.p) : ''" :p-sig="nRow?.p < 0.05" />
              <FigCaption :text="cap.npiSlope" />
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">12 個症狀領域的盛行率</h3>
                  <p class="card-sub">嚴重度 &gt; 0 視為有該症狀；配對 n = {{ npiPairs.length }}；右側為 McNemar 精確檢定</p>
                </div>
                <button class="png" @click="exportPng(nPrevRef?.svg, 'NPIQ症狀盛行率')">PNG</button>
              </div>
              <div class="svg-box"><PrevalenceBars ref="nPrevRef" :groups="TIME_GROUPS_2" :rows="npiPrev" test-name="McNemar" /></div>
              <FigCaption :text="cap.npiPrev" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">效果量森林圖：T1-E vs Baseline</h3>
                  <p class="card-sub">配對 rank-biserial r 與 bootstrap 95% CI；左側＝症狀減輕</p>
                </div>
                <button class="png" @click="exportPng(nForestRef?.svg, 'NPIQ森林圖')">PNG</button>
              </div>
              <div class="svg-box"><ForestPlot ref="nForestRef" :rows="forestRows(npiRows, 'T1-E', 'Baseline')" x-label="配對 rank-biserial r（T1-E vs Baseline）" left-hint="T1-E 較低（減輕）" right-hint="T1-E 較高（加重）" /></div>
              <FigCaption :text="cap.npiForest" />
            </div>
          </div>

          <h3 class="sub-title">進階學術圖表：NPI-Q（總分與四個次症候群）</h3>
          <AcademicFigures :vars="FIG_NPI" :subjects="nFigSubjects" :groupings="GROUPING_NPI" :meaning="meaningOf" paired file-prefix="受試者量表分析_NPIQ" />
        </template>
      </section>

      <!-- ================= 3. HAMD：LLD ================= -->
      <section id="sc-hamd" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">3</span>LLD 憂鬱嚴重度：Baseline、T1-4W、T1-E（HAMD）</h2>
            <p class="section-desc">
              三次都有 n = {{ hdCount.all3 }}、兩次 {{ hdCount.two }}、只有 Baseline {{ hdCount.one }} 位；T1-4W 與 T1-E 距 baseline 中位數 {{ day(hd, 'T1-4W') }}、{{ day(hd, 'T1-E') }} 天。
              三次整體比較用 Friedman 檢定（只用三次都有的人）；兩兩比較用 Wilcoxon 符號等級檢定（用兩次都有的人，Holm 校正）；HAMD 總分為 {{ hamdN }} 題加總，六因素依 Guy（1976）。
            </p>
          </div>
          <div class="seg-control">
            <button class="seg-btn" :class="{ active: hFam === 'factor' }" @click="hFam = 'factor'">總分＋六因素</button>
            <button class="seg-btn" :class="{ active: hFam === 'item' }" @click="hFam = 'item'">21 題</button>
          </div>
        </div>
        <div v-if="!hd.subjects.length" class="callout">沒有 LLD 的 HAMD 工作表（例如 LLD-HAMD）。</div>
        <template v-else>
          <div class="grid-cmp">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">HAMD：三個時間點</h3>
                  <p class="card-sub">中位數 [IQR]（各時間點有分數的人）；Friedman p 以 BH-FDR 校正（{{ hFam === 'factor' ? '六因素' : '21 題' }}一起校正）；點選任一列可切換右圖</p>
                </div>
                <TableDl :busy="dlBusy" @word="dlTable('hamd', 'word')" @excel="dlTable('hamd', 'excel')" />
              </div>
              <div class="table-wrap tall">
                <table class="cmp-table">
                  <thead><tr><th>指標</th><th class="num">Baseline</th><th class="num">T1-4W</th><th class="num">T1-E</th><th class="num">χ²（n）</th><th class="num">p</th><th class="num">q</th></tr></thead>
                  <tbody>
                    <template v-for="r in hShown" :key="r.key">
                      <tr v-if="r.famHead" class="fam"><td colspan="7">{{ r.famHead }}</td></tr>
                      <tr :class="{ picked: r.key === hKey, sig: r.fr?.p < 0.05 }" @click="hKey = r.key">
                        <td><strong>{{ r.label }}</strong></td>
                        <td v-for="t in S.TIMES" :key="t" class="num">{{ mi(r.d[t]) }}</td>
                        <td class="num">{{ r.fr ? `${r.fr.chi2.toFixed(2)}（${r.fr.n}）` : '—' }}</td>
                        <td class="num">{{ pq(r.fr?.p) }}</td><td class="num">{{ pq(r.q) }}</td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
              <FigCaption :text="cap.hamdTable" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">{{ hRow?.label }}：三個時間點</h3>
                  <p class="card-sub">淡色細線＝個別受試者；粗線＝平均 ± 95% CI</p>
                </div>
                <button class="png" @click="exportPng(hTrajRef?.svg, `HAMD軌跡_${hRow?.label}`)">PNG</button>
              </div>
              <TrajectoryChart ref="hTrajRef" :series="hTraj" :x-ticks="hTicks" :label="hRow?.label || ''" unit="分" :digits="1"
                :ref-lines="hKey === 'total' ? [{ v: 7, label: '≤ 7 緩解', color: '#10b981' }] : []"
                :p-text="hRow?.fr ? `Friedman ${pText(hRow.fr.p)}（n = ${hRow.fr.n}）` : ''" :p-sig="hRow?.fr?.p < 0.05" />
              <table class="mini-table pw">
                <thead><tr><th>兩兩比較</th><th class="num">n</th><th class="num">中位數變化</th><th class="num">r</th><th class="num">p</th><th class="num">Holm p</th></tr></thead>
                <tbody>
                  <tr v-for="w in hRow?.pw || []" :key="w.id" :class="{ sig: w.pH != null && w.pH < 0.05 }">
                    <td>{{ w.label }}</td><td class="num">{{ w.n }}</td><td class="num">{{ chg(w.dMed) }}</td>
                    <td class="num">{{ w.r == null ? '—' : rhoText(w.r) }}</td><td class="num">{{ pq(w.p) }}</td><td class="num">{{ pq(w.pH) }}</td>
                  </tr>
                </tbody>
              </table>
              <FigCaption :text="cap.hamdTraj" />
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">HAMD 嚴重度分級</h3>
                  <p class="card-sub">Zimmerman et al.（2013）切點；各時間點有分數的人</p>
                </div>
                <button class="png" @click="exportPng(hLvRef?.svg, 'HAMD嚴重度分級')">PNG</button>
              </div>
              <div class="svg-box"><StackedBar100 ref="hLvRef" :categories="S.HAMD_LEVELS" :rows="hLevels" /></div>
              <FigCaption :text="cap.hamdLevels" />
            </div>
            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">效果量森林圖：{{ hfCur.label }}</h3>
                  <p class="card-sub">配對 rank-biserial r 與 bootstrap 95% CI；左側＝症狀減輕</p>
                </div>
                <div class="head-tools">
                  <div class="seg-control">
                    <button v-for="f in H_FOREST" :key="f.id" class="seg-btn" :class="{ active: hfSel === f.id }" @click="hfSel = f.id">{{ f.short }}</button>
                  </div>
                  <button class="png" @click="exportPng(hForestRef?.svg, `HAMD森林圖_${hfCur.file}`)">PNG</button>
                </div>
              </div>
              <div class="svg-box"><ForestPlot ref="hForestRef" :rows="forestRows(hForest, hfCur.to, 'Baseline')" :x-label="`配對 rank-biserial r（${hfCur.to} vs Baseline）`" :left-hint="`${hfCur.to} 較低（減輕）`" :right-hint="`${hfCur.to} 較高（加重）`" /></div>
              <FigCaption :text="cap.hamdForest" />
            </div>
          </div>

          <h3 class="sub-title">進階學術圖表：HAMD（總分與六因素）</h3>
          <AcademicFigures :vars="FIG_HAMD" :subjects="hFigSubjects" :groupings="GROUPING_HAMD" :meaning="meaningOf" paired file-prefix="受試者量表分析_HAMD" />
        </template>
      </section>

      <!-- ================= 4. 個別軌跡 ================= -->
      <section v-if="spOpts.length" id="sc-spag" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">4</span>個別軌跡（Spaghetti plot）</h2>
            <p class="section-desc">每條線是一位受試者，x 軸為實際距 baseline 天數（看得出回診時間的差異）；依第一次 → 最後一次的變化上色，粗黑線為各時間點中位數</p>
          </div>
          <div class="seg-control">
            <button v-for="o in spOpts" :key="o.id" class="seg-btn" :class="{ active: spSel === o.id }" @click="spSel = o.id">{{ o.title }}</button>
          </div>
        </div>
        <div v-if="spCur" class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">{{ spCur.title }}：{{ spCur.v.label }} 個別軌跡</h3>
              <p class="card-sub">n = {{ spCur.subjects.length }}（至少兩次評估 {{ spCur.stat.multi }} 位）；虛線為各時間點的中位天數</p>
            </div>
            <button class="png" @click="exportPng(spRef?.svg, `個別軌跡_${spCur.file}`)">PNG</button>
          </div>
          <div class="svg-box">
            <SpaghettiPlot ref="spRef" :subjects="spCur.subjects" :refs="spCur.refs" :label="spCur.v.label" unit="分" :digits="1" />
          </div>
          <FigCaption :text="cap.spag" />
        </div>
      </section>

      <!-- ================= 5. Mantel ================= -->
      <section v-if="mtOpts.length" id="sc-mantel" class="section">
        <div class="section-header">
          <div>
            <h2 class="section-title"><span class="section-num">5</span>Mantel 相關性檢定</h2>
            <p class="section-desc">依受試者編號對應首頁的腕動儀（第 1 次量測）與「受試者用藥清單」，檢定哪些面向與 baseline 量表分項有關</p>
          </div>
          <div class="seg-control">
            <button v-for="g in mtOpts" :key="g" class="seg-btn" :class="{ active: mtGroupCur === g }" @click="mtGroup = g">{{ g }}</button>
          </div>
        </div>
        <div v-if="mtLoading" v-loading="true" class="card empty" />
        <div v-else-if="!mtSets.length" class="callout">
          {{ mtGroupCur }} 的受試者沒有可對應的腕動儀或用藥資料（每個面向至少需要 8 位）。請先在首頁上傳腕動儀資料、在「受試者用藥清單」匯入用藥，編號需與量表相同。
        </div>
        <MantelCard v-else :title="`${mtGroupCur}：腕動儀／用藥 × baseline 量表分項`"
          :sub="`右上三角：量表分項之間的 Spearman ρ（n = ${mtSubjects.length}）；左側節點為腕動儀四大面向與用藥，線色＝Mantel p、粗細＝Mantel r`"
          :file="`量表_${mtGroupCur}`" :subjects="mtSubjects" :sets="mtSets" :targets="mtTargets" node-name="面向" target-name="量表分項"
          :population="`${mtGroupCur} 受試者`" />
      </section>
    </template>
  </div>
</template>

<script setup>
// 受試者量表分析：PSQI（AD vs LLD）、NPI-Q（AD 前後測）、HAMD（LLD 三個時間點）→ 統計、學術圖表、圖說、下載
// 在本頁上傳量表 Excel；只保存編號、時間點、距 baseline 天數與分數（app_settings: scale_data），日期、備註與原始檔案不保存
import { computed, h, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AcademicFigures from '@/components/report/AcademicFigures.vue'
import BoxSwarm from '@/components/report/BoxSwarm.vue'
import FigCaption from '@/components/report/FigCaption.vue'
import MissingPanel from '@/components/report/MissingPanel.vue'
import ForestPlot from '@/components/report/ForestPlot.vue'
import PairedSlope from '@/components/report/PairedSlope.vue'
import SpaghettiPlot from '@/components/report/SpaghettiPlot.vue'
import MantelCard from '@/components/report/MantelCard.vue'
import { clinicalSets, groupOfKey, loadLinked, medsByKey, scaleBaselineByKey, watchByKey, watchDomainSets, wearMinSetting } from '@/lib/linked'
import PrevalenceBars from '@/components/report/PrevalenceBars.vue'
import StackedBar100 from '@/components/report/StackedBar100.vue'
import TrajectoryChart from '@/components/report/TrajectoryChart.vue'
import { api } from '@/api'
import { saveBlob } from '@/lib/download'
import { svgToPng } from '@/lib/svgPng'
import { pText, rhoText } from '@/lib/watchMeaning'
import { bh, fisherExact2xK, friedman, mcnemarExact, wilcoxonSigned } from '@/lib/nonparam'
import { tCritical } from '@/lib/ttest'
import * as S from '@/lib/scales'
import '@/styles/report.css'

const { GROUP_COLOR, TIME_COLOR } = S
const KEY = 'scale_data'
const SECTIONS = [['sc-psqi', '1. PSQI：AD vs LLD'], ['sc-npi', '2. NPI-Q：AD'], ['sc-hamd', '3. HAMD：LLD'], ['sc-spag', '4. 個別軌跡'], ['sc-mantel', '5. Mantel']]

const loading = ref(true)
const parsing = ref(false)
const downloading = ref(false)
const data = ref(null)
const pBoxRef = ref()
const poorRef = ref()
const pForestRef = ref()
const pTrajRef = ref()
const pSlopeRef = ref()
const nSlopeRef = ref()
const nPrevRef = ref()
const nForestRef = ref()
const hTrajRef = ref()
const spRef = ref()
const hLvRef = ref()
const hForestRef = ref()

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

// ---------- 5. Mantel：腕動儀四大面向／用藥 × baseline 量表分項 ----------
const mtLinked = ref({ watch: [], meds: [] })
const mtLoading = ref(true)
loadLinked(['watch', 'meds']).then((v) => { mtLinked.value = v }).finally(() => { mtLoading.value = false })
const mtBase = computed(() => scaleBaselineByKey(data.value))
const mtOpts = computed(() => ['AD', 'LLD'].filter((g) => [...mtBase.value.keys()].some((k) => groupOfKey(k) === g)))
const mtGroup = ref('AD')
const mtGroupCur = computed(() => (mtOpts.value.includes(mtGroup.value) ? mtGroup.value : mtOpts.value[0]))
const mtSubjects = computed(() => {
  const w = watchByKey(mtLinked.value.watch, 1, wearMinSetting()), md = medsByKey(mtLinked.value.meds)
  const out = []
  for (const [k, sc] of mtBase.value) {
    if (groupOfKey(k) !== mtGroupCur.value || !sc.psqi) continue
    out.push({ key: k, sc, w: w.get(k)?.values || null, med: md.get(k) || null })
  }
  return out
})
const mtSets = computed(() => [...watchDomainSets(mtSubjects.value), ...clinicalSets(mtSubjects.value, { scales: [], meds: true, burden: true })])
const mtTargets = computed(() => {
  const second = mtGroupCur.value === 'AD' ? S.NPI_SUB_VARS.map((v) => ({ v, k: 'npi' })) : S.HAMD_FACTOR_VARS.map((v) => ({ v, k: 'hamd' }))
  return [...S.PSQI_VARS.slice(1).map((v) => ({ v, k: 'psqi' })), ...second]
    .map(({ v, k }) => ({ key: `${k}_${v.key}`, label: k === 'psqi' ? v.label : `${k === 'npi' ? 'NPI ' : ''}${v.label}`, get: (x) => (x.sc[k] ? v.get(x.sc[k]) : null) }))
})

async function onPick(f) {
  parsing.value = true
  try {
    const XLSX = await import('xlsx')
    const parsed = S.parseScaleWorkbook(XLSX, XLSX.read(await f.raw.arrayBuffer()))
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

async function removeData() {
  try {
    await ElMessageBox.confirm('確定刪除量表資料嗎？（可再重新上傳）', '刪除資料', { type: 'warning', confirmButtonText: '刪除', cancelButtonText: '取消' })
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

// ---------- 小工具 ----------
const sheetOf = (group, scale) => data.value?.sheets.find((s) => s.group === group && s.scale === scale)
const EMPTY = { subjects: [], extra: {}, dup: [], empty: 0, noData: [] }
const pA = computed(() => (sheetOf('AD', 'psqi') ? S.seriesOf(sheetOf('AD', 'psqi'), S.PSQI_TOTAL.get) : EMPTY))
const pL = computed(() => (sheetOf('LLD', 'psqi') ? S.seriesOf(sheetOf('LLD', 'psqi'), S.PSQI_TOTAL.get) : EMPTY))
const npi = computed(() => (sheetOf('AD', 'npiq') ? S.seriesOf(sheetOf('AD', 'npiq'), S.NPI_SEV.get) : EMPTY))
const hd = computed(() => (sheetOf('LLD', 'hamd') ? S.seriesOf(sheetOf('LLD', 'hamd'), S.HAMD_TOTAL.get) : EMPTY))

const medOf = (a) => S.describe(a).median

// ---------- 個別軌跡（Spaghetti plot） ----------
const spSel = ref('psqiAD')
const spOpts = computed(() => [
  { id: 'psqiAD', title: 'AD・PSQI', group: 'AD', file: 'AD_PSQI', ser: pA.value, v: S.PSQI_TOTAL, times: ['baseline', 'T1-E'] },
  { id: 'psqiLLD', title: 'LLD・PSQI', group: 'LLD', file: 'LLD_PSQI', ser: pL.value, v: S.PSQI_TOTAL, times: S.TIMES },
  { id: 'npi', title: 'AD・NPI-Q', group: 'AD', file: 'AD_NPIQ', ser: npi.value, v: S.NPI_SEV, times: ['baseline', 'T1-E'] },
  { id: 'hamd', title: 'LLD・HAMD', group: 'LLD', file: 'LLD_HAMD', ser: hd.value, v: S.HAMD_TOTAL, times: S.TIMES }
].filter((o) => o.ser.subjects.length))
const spCur = computed(() => {
  const o = spOpts.value.find((x) => x.id === spSel.value) || spOpts.value[0]
  if (!o) return null
  // 各時間點的中位天數（個別缺天數時用來補位）
  const medDay = Object.fromEntries(o.times.map((t) => [t, t === 'baseline' ? 0 : Math.round(medOf(o.ser.subjects.map((x) => x.day?.[t]).filter((d) => d != null)) ?? 0)]))
  const subjects = o.ser.subjects.map((x) => ({
    id: x.id,
    pts: o.times.filter((t) => x.t[t] && o.v.get(x.t[t]) != null).map((t) => ({ time: T_NAME[t], day: x.day?.[t] ?? medDay[t], v: o.v.get(x.t[t]) }))
  })).filter((x) => x.pts.length)
  const refs = o.times.map((t) => ({ label: T_NAME[t], day: medDay[t], median: medOf(subjects.flatMap((x) => x.pts.filter((p) => p.time === T_NAME[t]).map((p) => p.v))) ?? null }))
  const multi = subjects.filter((x) => x.pts.length > 1)
  const ch = multi.map((x) => ({ id: x.id, d: x.pts[x.pts.length - 1].v - x.pts[0].v, last: x.pts[x.pts.length - 1].time }))
  const stat = {
    multi: multi.length, better: ch.filter((c) => c.d < 0).length, worse: ch.filter((c) => c.d > 0).length, same: ch.filter((c) => c.d === 0).length,
    dMed: ch.length ? medOf(ch.map((c) => c.d)) : null,
    worst: [...ch].sort((a, b) => b.d - a.d).filter((c) => c.d > 0).slice(0, 3),
    gap: o.times.filter((t) => t !== 'baseline').map((t) => { const ds = o.ser.subjects.map((x) => x.day?.[t]).filter((d) => d != null); return ds.length ? { t: T_NAME[t], min: Math.min(...ds), max: Math.max(...ds) } : null }).filter(Boolean)
  }
  return { ...o, subjects, refs, stat }
})
const day = (ser, t) => {
  const m = medOf(ser.subjects.map((s) => s.day[t]))
  return m == null ? '—' : Math.round(m)
}
const fmtS = (v) => (v == null || !Number.isFinite(v) ? '—' : Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1))
const mi = (d) => (d?.n ? `${fmtS(d.median)} [${fmtS(d.q1)}–${fmtS(d.q3)}]` : '—')
const pq = (v) => (v == null ? '—' : v < 0.001 ? '<.001' : v.toFixed(3).replace(/^0/, ''))
const qText = (q) => pText(q).replace(/^p/, 'q')
const chg = (v) => (v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`)
const rci = (r) => (r.r == null ? '—' : `${rhoText(r.r)} [${rhoText(r.lo)}, ${rhoText(r.hi)}]`)
const pct = (a, b) => (b ? (a / b) * 100 : 0)
const VARS_ALL = [...S.PSQI_VARS, S.NPI_SEV, S.NPI_BUR, ...S.NPI_SUB_VARS, ...S.NPI_DOMAIN_VARS, S.HAMD_TOTAL, ...S.HAMD_FACTOR_VARS, ...S.HAMD_ITEM_VARS]
const varOf = (k) => VARS_ALL.find((v) => v.key === k)
const meaningOf = (k) => { const v = varOf(k); return v ? { hi: v.hi, lo: v.lo } : null }
const figVars = (vars) => vars.map((v) => ({ key: v.key, label: v.label, unit: '分', digits: 1, log: false }))
const valuesOf = (cv, vars) => Object.fromEntries(vars.map((v) => [v.key, v.get(cv)]))
const withFam = (blocks) => blocks.flatMap(([name, rows]) => rows.map((r, i) => ({ ...r, fam: name, famHead: i === 0 && blocks.length > 1 ? name : '' })))

// 森林圖列：est = r（配對時 r > 0 代表第 2 次較高）
function forestRows(rows, aName, bName) {
  return rows.map((r) => ({
    label: r.label.replace(/^NPI-Q /, '').replace(/^PSQI /, ''), est: r.r, lo: r.lo, hi: r.hi, p: r.p,
    tip: `<strong>${r.label}</strong><br>r = ${r.r == null ? '—' : rhoText(r.r)}（95% CI ${r.lo == null ? '—' : rhoText(r.lo)} 至 ${r.hi == null ? '—' : rhoText(r.hi)}）<br>${aName} vs ${bName}：${r.p == null ? '—' : pText(r.p)}${r.q != null ? `，${qText(r.q)}` : ''}`
  }))
}

// 平均 ± 95% CI
function meanCi(vals) {
  const d = S.describe(vals)
  if (!d.n) return { n: 0, mean: null, lo: null, hi: null, median: null }
  const h = d.n > 1 ? tCritical(d.n - 1) * d.se : 0
  return { n: d.n, mean: d.mean, lo: d.mean - h, hi: d.mean + h, median: d.median }
}

// ---------- 1. PSQI：AD vs LLD ----------
const PSQI_CMPS = [
  { id: 'base', label: 'Baseline', short: 'Baseline', title: 'Baseline', file: 'Baseline', ad: 'baseline', lld: 'baseline' },
  { id: 'second', label: '第 2 次（約 1 個月）', short: '第 2 次', title: '第 2 次評估（AD T1-E vs LLD T1-4W）', file: '第2次_AD-T1E_vs_LLD-T1-4W', ad: 'T1-E', lld: 'T1-4W' },
  { id: 'end', label: 'AD T1-E vs LLD T1-E', short: '結束', title: '結束時（AD T1-E vs LLD T1-E）', file: '結束_AD-T1E_vs_LLD-T1E', ad: 'T1-E', lld: 'T1-E' }
]
const pCmp = ref('base')
const pc = computed(() => PSQI_CMPS.find((c) => c.id === pCmp.value))
const cvsAt = (ser, t) => ser.subjects.filter((s) => s.t[t]).map((s) => s.t[t])
const idsAt = (ser, t) => ser.subjects.filter((s) => s.t[t])
function psqiCompare(c) {
  const A = cvsAt(pA.value, c.ad), L = cvsAt(pL.value, c.lld)
  return withFam([['總分', S.compareIndep([S.PSQI_TOTAL], A, L)], ['7 個分項', S.compareIndep(S.PSQI_VARS.slice(1), A, L)]])
}
const pRowsAll = computed(() => Object.fromEntries(PSQI_CMPS.map((c) => [c.id, psqiCompare(c)])))
const pRows = computed(() => pRowsAll.value[pCmp.value] || [])
const pKey = ref('psqiscore')
const pVar = computed(() => varOf(pKey.value) || S.PSQI_TOTAL)
const pSel = computed(() => pRows.value.find((r) => r.key === pKey.value))
const pBoxGroups = computed(() => [['AD', pA.value, pc.value.ad], ['LLD', pL.value, pc.value.lld]].map(([g, ser, t]) => {
  const pts = idsAt(ser, t).map((s) => ({ id: s.id, v: pVar.value.get(s.t[t]) })).filter((p) => p.v != null)
  return { name: `${g}（n=${pts.length}）`, color: GROUP_COLOR[g], points: pts }
}))

const POOR_CATS = [{ key: 'good', label: '睡眠品質良好（≤ 5）', color: '#10b981' }, { key: 'poor', label: '睡眠品質不良（> 5）', color: '#be123c' }]
function poorOf(c) {
  const cnt = (ser, t) => {
    const v = cvsAt(ser, t).map(S.PSQI_TOTAL.get).filter((x) => x != null)
    return { n: v.length, poor: v.filter((x) => x > S.PSQI_CUT).length }
  }
  const a = cnt(pA.value, c.ad), l = cnt(pL.value, c.lld)
  return {
    a, l, p: a.n && l.n ? fisherExact2xK([a.poor, l.poor], [a.n, l.n]) : null,
    rows: [{ name: 'AD', color: GROUP_COLOR.AD, counts: { good: a.n - a.poor, poor: a.poor } }, { name: 'LLD', color: GROUP_COLOR.LLD, counts: { good: l.n - l.poor, poor: l.poor } }]
  }
}
const poor = computed(() => poorOf(pc.value))

// 隨時間變化：AD 的 T1-E 與 LLD 的 T1-4W 都約在 1 個月，畫在同一個位置
const P_X = { AD: { baseline: 0, 'T1-E': 1 }, LLD: { baseline: 0, 'T1-4W': 1, 'T1-E': 2 } }
const pTraj = computed(() => [['AD', pA.value], ['LLD', pL.value]].map(([g, ser]) => ({
  name: g, color: GROUP_COLOR[g],
  points: Object.entries(P_X[g]).map(([t, x]) => ({ x, label: t, ...meanCi(cvsAt(ser, t).map(pVar.value.get)) }))
})))
const pTrajTicks = computed(() => [
  { x: 0, label: 'Baseline' },
  { x: 1, label: '約 1 個月', sub: `AD T1-E ${day(pA.value, 'T1-E')} 天・LLD T1-4W ${day(pL.value, 'T1-4W')} 天` },
  { x: 2, label: '約 2 個月', sub: `LLD T1-E ${day(pL.value, 'T1-E')} 天` }
])

// 組內前後變化
const pWithin = computed(() => [
  { id: 'AD', group: 'AD', label: 'AD：Baseline → T1-E', file: 'AD_Baseline-T1E', ser: pA.value, t2: 'T1-E', labels: ['Baseline', 'T1-E'] },
  { id: 'LLD4', group: 'LLD', label: 'LLD：Baseline → T1-4W', file: 'LLD_Baseline-T1-4W', ser: pL.value, t2: 'T1-4W', labels: ['Baseline', 'T1-4W'] },
  { id: 'LLDE', group: 'LLD', label: 'LLD：Baseline → T1-E', file: 'LLD_Baseline-T1E', ser: pL.value, t2: 'T1-E', labels: ['Baseline', 'T1-E'] }
])
const pairsOf = (ser, t1, t2) => ser.subjects.filter((s) => s.t[t1] && s.t[t2]).map((s) => [s.t[t1], s.t[t2], s.id])
const pWithinRows = computed(() => Object.fromEntries(pWithin.value.map((w) => {
  const pr = pairsOf(w.ser, 'baseline', w.t2)
  return [w.id, withFam([['總分', S.comparePaired([S.PSQI_TOTAL], pr)], ['7 個分項', S.comparePaired(S.PSQI_VARS.slice(1), pr)]])]
})))
const pwSel = ref('AD')
const pwCur = computed(() => pWithin.value.find((w) => w.id === pwSel.value))
const pwRow = computed(() => pWithinRows.value[pwSel.value]?.find((r) => r.key === pKey.value))

const GROUPING_AD_LLD = [{ id: 'grp', label: '組別', groups: [{ name: 'AD', color: GROUP_COLOR.AD }, { name: 'LLD', color: GROUP_COLOR.LLD }], groupOf: (s) => s.group, roc: ['LLD', 'AD'] }]
const pFigSubjects = computed(() => [
  ...idsAt(pA.value, pc.value.ad).map((s) => ({ id: s.id, group: 'AD', values: valuesOf(s.t[pc.value.ad], S.PSQI_VARS) })),
  ...idsAt(pL.value, pc.value.lld).map((s) => ({ id: s.id, group: 'LLD', values: valuesOf(s.t[pc.value.lld], S.PSQI_VARS) }))
])

// ---------- 2. NPI-Q：AD 前後測 ----------
const npiPairs = computed(() => pairsOf(npi.value, 'baseline', 'T1-E'))
const npiRows = computed(() => withFam([
  ['總分', S.comparePaired([S.NPI_SEV, S.NPI_BUR], npiPairs.value)],
  ['次症候群（嚴重度加總）', S.comparePaired(S.NPI_SUB_VARS, npiPairs.value)],
  ['12 個症狀領域（嚴重度）', S.comparePaired(S.NPI_DOMAIN_VARS, npiPairs.value)]
]))
const nKey = ref('severitytotal')
const nRow = computed(() => npiRows.value.find((r) => r.key === nKey.value))
const TIME_GROUPS_2 = [{ name: 'Baseline', color: '#94a3b8' }, { name: 'T1-E', color: GROUP_COLOR.AD }]
const npiPrev = computed(() => S.NPI_DOMAIN_VARS.map((v) => {
  const pr = npiPairs.value.map(([x, y]) => [v.present(x), v.present(y)]).filter(([x, y]) => x != null && y != null)
  const N = pr.length
  const n1 = pr.filter(([x]) => x).length, n2 = pr.filter(([, y]) => y).length
  const b = pr.filter(([x, y]) => x && !y).length, c = pr.filter(([x, y]) => !x && y).length
  return {
    key: v.key, label: v.label, p: N ? mcnemarExact(b, c) : null, n1, n2, N, b, c,
    bars: [{ group: 'Baseline', color: TIME_GROUPS_2[0].color, n: n1, N, pct: pct(n1, N) }, { group: 'T1-E', color: TIME_GROUPS_2[1].color, n: n2, N, pct: pct(n2, N) }]
  }
}).sort((a, b) => b.bars[0].pct - a.bars[0].pct))

const T_NAME = { baseline: 'Baseline', 'T1-4W': 'T1-4W', 'T1-E': 'T1-E' }
const groupingTimes = (times) => [{ id: 'time', label: '時間點', groups: times.map((t) => ({ name: T_NAME[t], color: TIME_COLOR[t] })), groupOf: (s) => s.time }]
const recordsOf = (ser, times, vars) => ser.subjects.flatMap((s) => times.filter((t) => s.t[t]).map((t) => ({ id: `${s.id}（${T_NAME[t]}）`, pid: s.id, time: T_NAME[t], values: valuesOf(s.t[t], vars) })))
const GROUPING_NPI = groupingTimes(['baseline', 'T1-E'])
const GROUPING_HAMD = groupingTimes(S.TIMES)
const FIG_PSQI = figVars(S.PSQI_VARS)
const FIG_NPI = figVars([S.NPI_SEV, S.NPI_BUR, ...S.NPI_SUB_VARS])
const FIG_HAMD = figVars([S.HAMD_TOTAL, ...S.HAMD_FACTOR_VARS])
const nFigSubjects = computed(() => recordsOf(npi.value, ['baseline', 'T1-E'], [S.NPI_SEV, S.NPI_BUR, ...S.NPI_SUB_VARS]))

// ---------- 3. HAMD：LLD 三個時間點 ----------
const hamdN = computed(() => S.hamdItemsInTotal(sheetOf('LLD', 'hamd')))
const hdCount = computed(() => {
  const k = (s) => S.TIMES.filter((t) => s.t[t]).length
  return { all3: hd.value.subjects.filter((s) => k(s) === 3).length, two: hd.value.subjects.filter((s) => k(s) === 2).length, one: hd.value.subjects.filter((s) => k(s) === 1).length }
})
const PW = [['baseline', 'T1-4W'], ['baseline', 'T1-E'], ['T1-4W', 'T1-E']]
function holm(ps) {
  const idx = ps.map((p, i) => [p, i]).filter(([p]) => p != null).sort((a, b) => a[0] - b[0])
  const out = ps.map(() => null)
  let prev = 0
  idx.forEach(([p, i], k) => { prev = Math.max(prev, Math.min(1, p * (idx.length - k))); out[i] = prev })
  return out
}
function hamdRow(v) {
  const S2 = hd.value.subjects
  const d = Object.fromEntries(S.TIMES.map((t) => [t, S.describe(S2.filter((s) => s.t[t]).map((s) => v.get(s.t[t])))]))
  const comp = S2.map((s) => S.TIMES.map((t) => (s.t[t] ? v.get(s.t[t]) : null))).filter((r) => r.every((x) => x != null))
  const fr = comp.length >= 3 ? friedman(comp) : null
  const pw = PW.map(([a, b]) => {
    const pr = S2.filter((s) => s.t[a] && s.t[b]).map((s) => [v.get(s.t[a]), v.get(s.t[b])]).filter(([x, y]) => x != null && y != null)
    const w = pr.length >= 3 ? wilcoxonSigned(pr) : null
    return { id: `${a}-${b}`, a, b, label: `${T_NAME[a]} → ${T_NAME[b]}`, n: pr.length, dMed: medOf(pr.map(([x, y]) => y - x)), dMean: S.describe(pr.map(([x, y]) => y - x)).mean, r: w?.r ?? null, p: w?.p ?? null }
  })
  const ph = holm(pw.map((w) => w.p))
  pw.forEach((w, i) => { w.pH = ph[i] })
  return { key: v.key, label: v.label, v, d, fr, pw, q: null }
}
function famQ(rows) {
  const idx = rows.map((r, i) => (r.fr ? i : -1)).filter((i) => i >= 0)
  const qs = bh(idx.map((i) => rows[i].fr.p))
  idx.forEach((i, k) => { rows[i].q = qs[k] })
  return rows
}
const hRowsFactor = computed(() => withFam([['總分', famQ([hamdRow(S.HAMD_TOTAL)])], ['六因素', famQ(S.HAMD_FACTOR_VARS.map(hamdRow))]]))
const hRowsItem = computed(() => withFam([['21 題', famQ(S.HAMD_ITEM_VARS.map(hamdRow))]]))
const hFam = ref('factor')
const hShown = computed(() => (hFam.value === 'factor' ? hRowsFactor.value : hRowsItem.value))
const hKey = ref('total')
watch(hFam, () => { if (!hShown.value.some((r) => r.key === hKey.value)) hKey.value = hShown.value[0]?.key })
const hRow = computed(() => [...hRowsFactor.value, ...hRowsItem.value].find((r) => r.key === hKey.value))
const H_X = { baseline: 0, 'T1-4W': 1, 'T1-E': 2 }
const hTraj = computed(() => {
  const v = hRow.value?.v
  if (!v) return []
  return [{
    name: 'LLD', color: GROUP_COLOR.LLD,
    points: S.TIMES.map((t) => ({ x: H_X[t], label: T_NAME[t], ...meanCi(hd.value.subjects.filter((s) => s.t[t]).map((s) => v.get(s.t[t]))) })),
    subjects: hd.value.subjects.map((s) => ({ id: s.id, pts: S.TIMES.filter((t) => s.t[t] && v.get(s.t[t]) != null).map((t) => ({ x: H_X[t], v: v.get(s.t[t]), label: T_NAME[t] })) }))
  }]
})
const hTicks = computed(() => [{ x: 0, label: 'Baseline' }, { x: 1, label: 'T1-4W', sub: `距 baseline ${day(hd.value, 'T1-4W')} 天` }, { x: 2, label: 'T1-E', sub: `距 baseline ${day(hd.value, 'T1-E')} 天` }])
const levelOf = (v) => S.HAMD_LEVELS.find((l) => l.test(v))?.key
const hLevels = computed(() => S.TIMES.map((t) => {
  const vals = cvsAt(hd.value, t).map(S.HAMD_TOTAL.get).filter((x) => x != null)
  const counts = {}
  vals.forEach((x) => { const k = levelOf(x); counts[k] = (counts[k] || 0) + 1 })
  return { name: T_NAME[t], color: TIME_COLOR[t], counts }
}))
// 反應（下降 ≥ 50%）與緩解（≤ 7）：baseline 有憂鬱（≥ 8）且有該時間點分數者
const respOf = (t) => {
  const pr = hd.value.subjects.filter((s) => s.t.baseline && s.t[t]).map((s) => [S.HAMD_TOTAL.get(s.t.baseline), S.HAMD_TOTAL.get(s.t[t])]).filter(([b]) => b >= 8)
  return { N: pr.length, resp: pr.filter(([b, e]) => (b - e) / b >= 0.5).length, rem: pr.filter(([, e]) => e <= 7).length }
}
const H_FOREST = [
  { id: 'E', short: 'Baseline → T1-E', label: 'Baseline → T1-E', to: 'T1-E', file: 'Baseline-T1E' },
  { id: '4W', short: 'Baseline → T1-4W', label: 'Baseline → T1-4W', to: 'T1-4W', file: 'Baseline-T1-4W' }
]
const hfSel = ref('E')
const hfCur = computed(() => H_FOREST.find((f) => f.id === hfSel.value))
const hForest = computed(() => {
  const pr = pairsOf(hd.value, 'baseline', hfCur.value.to)
  return hFam.value === 'factor'
    ? withFam([['總分', S.comparePaired([S.HAMD_TOTAL], pr)], ['六因素', S.comparePaired(S.HAMD_FACTOR_VARS, pr)]])
    : S.comparePaired(S.HAMD_ITEM_VARS, pr)
})
const hFigSubjects = computed(() => recordsOf(hd.value, S.TIMES, [S.HAMD_TOTAL, ...S.HAMD_FACTOR_VARS]))

// ---------- KPI、資料說明 ----------
const kpis = computed(() => {
  const pb = poorOf(PSQI_CMPS[0])
  const nt = npiRows.value.find((r) => r.key === 'severitytotal')
  const ht = hRowsFactor.value[0]
  const rs = respOf('T1-E')
  return [
    { label: 'AD 睡眠品質不良', val: `${pb.a.poor}/${pb.a.n}`, sub: `${pct(pb.a.poor, pb.a.n).toFixed(1)}%（Baseline PSQI > 5）`, color: GROUP_COLOR.AD },
    { label: 'LLD 睡眠品質不良', val: `${pb.l.poor}/${pb.l.n}`, sub: `${pct(pb.l.poor, pb.l.n).toFixed(1)}%（Baseline PSQI > 5）`, color: GROUP_COLOR.LLD },
    { label: 'AD NPI-Q 嚴重度', val: nt?.n ? `${fmtS(nt.a.median)} → ${fmtS(nt.b.median)}` : '—', sub: nt?.p != null ? `中位數 Baseline → T1-E（${pText(nt.p)}）` : '中位數 Baseline → T1-E', color: '#0f172a' },
    { label: 'LLD HAMD 總分', val: ht ? S.TIMES.map((t) => fmtS(ht.d[t].median)).join(' → ') : '—', sub: ht?.fr ? `中位數；Friedman ${pText(ht.fr.p)}` : '中位數', color: '#0f172a' },
    { label: 'LLD HAMD 緩解（≤ 7）', val: rs.N ? `${rs.rem}/${rs.N}` : '—', sub: rs.N ? `T1-E，${pct(rs.rem, rs.N).toFixed(1)}%（baseline ≥ 8 者）` : 'T1-E', color: '#059669' }
  ]
})
const notes = computed(() => {
  const out = []
  const sets = [['AD PSQI', pA.value], ['LLD PSQI', pL.value], ['AD NPI-Q', npi.value], ['LLD HAMD', hd.value]]
  for (const [n, s] of sets) {
    if (s.noData.length) out.push(`${n} 有 ${s.noData.length} 位完全沒有分數（${s.noData.join('、')}），不納入`)
    if (s.dup.length) out.push(`${n} 有 ${s.dup.length} 位同一時間點有兩筆（${s.dup.join('、')}），取第一筆`)
    const ex = Object.values(s.extra).reduce((a, b) => a + b, 0)
    if (ex) out.push(`${n} 有 ${ex} 筆補測／換腕動儀等非標準時間點，不納入分析`)
  }
  return out
})
// 缺失說明：AD 應有 PSQI、NPI-Q 的 Baseline、T1-E；LLD 應有 PSQI、HAMD 的 Baseline、T1-4W、T1-E
const missing = computed(() => {
  const plan = [
    ['AD', [['PSQI', 'psqi', pA.value], ['NPI-Q', 'npiq', npi.value]], ['baseline', 'T1-E']],
    ['LLD', [['PSQI', 'psqi', pL.value], ['HAMD', 'hamd', hd.value]], S.TIMES]
  ]
  const items = []
  const rows = []
  for (const [g, scales, times] of plan) {
    const present = scales.filter(([, sc]) => sheetOf(g, sc))
    if (!present.length) continue
    const ids = [...new Set(present.flatMap(([, sc]) => sheetOf(g, sc).rows.map((r) => r.id)))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    const has = (ser, id, t) => !!ser.subjects.find((x) => x.id === id)?.t[t]
    for (const [name, , ser] of present) for (const t of times) items.push({ label: `${g} ${name} ${T_NAME[t]}`, of: ids.length, ids: ids.filter((id) => !has(ser, id, t)) })
    for (const id of ids) {
      const m = present.flatMap(([name, , ser]) => times.filter((t) => !has(ser, id, t)).map((t) => `${name} ${T_NAME[t]}`))
      if (m.length) rows.push({ id, missing: m })
    }
  }
  return { items, rows }
})
const mismatch = computed(() => (data.value?.sheets || []).flatMap((s) => S.checkTotals(s).map((m) => ({ ...m, sheet: s.name }))))

// ---------- 圖說 ----------
const hiOf = (k) => varOf(k)?.hi?.replace(/越/g, '較')
const loOf = (k) => varOf(k)?.lo?.replace(/越/g, '較')
const md = (d) => fmtS(d?.median)
function indepCaption(rows, c) {
  const tot = rows.find((r) => r.key === 'psqiscore')
  if (!tot || tot.p == null) return ''
  const pp = poorOf(c)
  let s = `${c.title}，AD（n = ${tot.a.n}）與 LLD（n = ${tot.b.n}）的 PSQI 總分中位數分別為 ${md(tot.a)} 與 ${md(tot.b)} 分，` +
    (tot.p < 0.05 ? `${tot.r > 0 ? 'AD' : 'LLD'} 顯著較高（Mann–Whitney U，${pText(tot.p)}，r = ${rhoText(tot.r)}），代表 ${tot.r > 0 ? 'AD' : 'LLD'} 整體睡眠品質較差` : `兩組無顯著差異（Mann–Whitney U，${pText(tot.p)}，r = ${rhoText(tot.r)}）`) +
    `；兩組睡眠品質不良（PSQI > 5）的比例分別為 ${pct(pp.a.poor, pp.a.n).toFixed(1)}% 與 ${pct(pp.l.poor, pp.l.n).toFixed(1)}%。`
  const comps = rows.filter((r) => r.key !== 'psqiscore' && r.p != null)
  const sig = comps.filter((r) => r.p < 0.05).sort((a, b) => a.p - b.p)
  if (!sig.length) return s + `7 個分項皆無顯著差異（p ≥ .05），兩組的睡眠問題型態相近。`
  s += `7 個分項中，` + sig.map((r) => `${r.label} ${r.r > 0 ? 'AD' : 'LLD'} 較高（中位數 ${md(r.a)} vs ${md(r.b)}；r = ${rhoText(r.r)}，${pText(r.p)}，${qText(r.q)}）`).join('、')
  const means = sig.filter((r) => hiOf(r.key)).map((r) => `${r.r > 0 ? 'AD' : 'LLD'} ${hiOf(r.key)}`)
  s += means.length ? `，代表${means.join('、')}` : ''
  const fdr = sig.filter((r) => r.q < 0.05)
  s += fdr.length ? `；其中 ${fdr.map((r) => r.label).join('、')} 經 FDR 校正後仍顯著` : '；但經 FDR 校正後皆未達顯著，屬探索性發現'
  return s + `，其餘分項無顯著差異。`
}
function boxCaption(r, c) {
  if (!r || r.p == null) return ''
  const iqr = (d) => `${fmtS(d.q1)}–${fmtS(d.q3)}`
  const base = `${c.title}，AD ${r.label} 中位數 ${md(r.a)} 分（IQR ${iqr(r.a)}，n = ${r.a.n}），LLD ${md(r.b)} 分（IQR ${iqr(r.b)}，n = ${r.b.n}）`
  const st = `Mann–Whitney U = ${r.U.toFixed(1)}，${pText(r.p)}，r = ${rhoText(r.r)}（95% CI ${rhoText(r.lo)} 至 ${rhoText(r.hi)}）`
  if (r.p >= 0.05) return `${base}，兩組無顯著差異（${st}）。`
  return `${base}，${r.r > 0 ? 'AD' : 'LLD'} 顯著較高（${st}），即 ${r.r > 0 ? 'AD' : 'LLD'} ${hiOf(r.key) || ''}${r.q >= 0.05 ? '；FDR 校正後未達顯著，宜視為探索性結果' : ''}。`
}
function forestCaption(rows, aName, bName, paired) {
  const ok = rows.filter((r) => r.r != null)
  if (!ok.length) return ''
  const sig = ok.filter((r) => r.p != null && r.p < 0.05)
  const big = [...ok].sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0]
  const size = (r) => (Math.abs(r) >= 0.5 ? '大' : Math.abs(r) >= 0.3 ? '中' : Math.abs(r) >= 0.1 ? '小' : '可忽略')
  let s = `森林圖呈現 ${ok.length} 項指標的效果量（${paired ? '配對 ' : ''}rank-biserial r，|r| ≥ .1／.3／.5 分別為小／中／大效果；橫線為 bootstrap 95% CI）。`
  if (!sig.length) s += `所有指標皆未達顯著（p ≥ .05），表示 ${aName} 與 ${bName} 之間沒有明確差異；效果量最大的是 ${big.label}（r = ${rhoText(big.r)}，${size(big.r)}效果）。`
  else {
    s += `達顯著（p < .05，圖中玫瑰色）的有 ` + sig.map((r) => `${r.label}（r = ${rhoText(r.r)} [${rhoText(r.lo)}, ${rhoText(r.hi)}]，${size(r.r)}效果）`).join('、') + `，`
    s += paired
      ? `${sig.every((r) => r.r < 0) ? `皆為 ${aName} 較低，代表這些症狀在追蹤期間減輕` : sig.every((r) => r.r > 0) ? `皆為 ${aName} 較高，代表這些症狀在追蹤期間加重` : '方向不一，部分症狀減輕、部分加重'}。`
      : `${sig.map((r) => `${r.r > 0 ? aName : bName} 的 ${r.label} 較高`).join('、')}。`
  }
  return s + '效果量可與 p 值互補：樣本小時，p 值不顯著不代表沒有差異，可參考效果量的大小與方向；有變化的人很少時（例如多數人前後都是 0 分），r 容易出現 ±1 且信賴區間不穩定。'
}
function slopeCaption(r, who, labels) {
  if (!r || !r.n) return ''
  const dir = r.diff.mean < 0 ? '下降' : r.diff.mean > 0 ? '上升' : '不變'
  let s = `${who} ${r.n} 位兩次都有分數者，${r.label} 由 ${labels[0]} 中位數 ${md(r.a)} 分（平均 ${r.a.mean.toFixed(1)}）到 ${labels[1]} ${md(r.b)} 分（平均 ${r.b.mean.toFixed(1)}），平均${dir} ${Math.abs(r.diff.mean).toFixed(2)} 分；${r.up} 位上升、${r.down} 位下降、${r.n - r.up - r.down} 位不變。`
  if (r.p == null) return s
  s += r.p < 0.05
    ? `前後差異達顯著（Wilcoxon 符號等級檢定，${pText(r.p)}，r = ${rhoText(r.r)}${r.q != null ? `，${qText(r.q)}` : ''}），代表${r.r < 0 ? loOf(r.key) || '分數下降' : hiOf(r.key) || '分數上升'}。`
    : `前後差異未達顯著（Wilcoxon 符號等級檢定，${pText(r.p)}，r = ${rhoText(r.r)}），分數大致維持。`
  return s
}
function pairedTableCaption(rows, who, t1, t2) {
  const tested = rows.filter((r) => r.p != null)
  if (!tested.length) return ''
  const main = tested.filter((r) => r.fam === '總分')
  const s1 = main.map((r) => `${r.label} 中位數由 ${md(r.a)} 到 ${md(r.b)} 分（平均變化 ${chg(r.diff.mean)}；${pText(r.p)}，r = ${rhoText(r.r)}）`).join('、')
  const sig = tested.filter((r) => r.fam !== '總分' && r.p < 0.05).sort((a, b) => a.p - b.p)
  let s = `${who} ${main[0]?.n || tested[0].n} 位 ${t1} 與 ${t2} 都有評估者，${s1}。`
  const mainSig = main.filter((r) => r.p < 0.05)
  if (mainSig.length) s += `${mainSig.map((r) => r.label).join('、')} 顯著${mainSig[0].r < 0 ? '下降' : '上升'}，代表${mainSig.map((r) => (r.r < 0 ? loOf(r.key) : hiOf(r.key))).join('、')}${mainSig.some((r) => r.q >= 0.05) ? '（FDR 校正後未達顯著）' : ''}。`
  if (sig.length) {
    s += `分項中 ` + sig.map((r) => `${r.label}${r.r < 0 ? '下降' : '上升'}（平均變化 ${chg(r.diff.mean)}，${pText(r.p)}，${qText(r.q)}）`).join('、') + ' 達顯著'
    s += sig.some((r) => r.q < 0.05) ? `，其中 ${sig.filter((r) => r.q < 0.05).map((r) => r.label).join('、')} 經 FDR 校正後仍顯著。` : '，但經 FDR 校正後皆未達顯著，屬探索性發現。'
  } else s += '各分項的前後差異皆未達顯著。'
  return s
}

const cap = computed(() => {
  const c = {}
  if (pA.value.subjects.length && pL.value.subjects.length) {
    c.psqiTable = indepCaption(pRows.value, pc.value)
    c.psqiBox = boxCaption(pSel.value, pc.value)
    const pp = poor.value
    if (pp.a.n && pp.l.n) {
      c.psqiPoor = `${pc.value.title}，AD ${pp.a.n} 位中有 ${pp.a.poor} 位（${pct(pp.a.poor, pp.a.n).toFixed(1)}%）、LLD ${pp.l.n} 位中有 ${pp.l.poor} 位（${pct(pp.l.poor, pp.l.n).toFixed(1)}%）PSQI > 5（睡眠品質不良；Buysse et al., 1989）` +
        (pp.p < 0.05 ? `，兩組比例有顯著差異（Fisher 精確檢定，${pText(pp.p)}），${pp.a.poor / pp.a.n > pp.l.poor / pp.l.n ? 'AD' : 'LLD'} 睡眠不良的比例較高。` : `，兩組比例無顯著差異（Fisher 精確檢定，${pText(pp.p)}）${Math.min(pct(pp.a.poor, pp.a.n), pct(pp.l.poor, pp.l.n)) >= 50 ? '，兩組都有過半數的人睡眠品質不良' : ''}。`)
    }
    c.psqiForest = forestCaption(pRows.value, 'AD', 'LLD', false)
    const tr = pTraj.value
    const seg = tr.map((g) => `${g.name} ${g.points.filter((p) => p.n).map((p) => `${p.label} ${p.mean.toFixed(1)}`).join(' → ')}`).join('；')
    const wa = pWithinRows.value.AD?.find((r) => r.key === pKey.value), wl = pWithinRows.value.LLD4?.find((r) => r.key === pKey.value), we = pWithinRows.value.LLDE?.find((r) => r.key === pKey.value)
    const wp = (r, n) => (r?.p != null ? `${n} ${pText(r.p)}` : null)
    c.psqiTraj = `${pVar.value.label} 各時間點的平均分數（95% CI）：${seg}。AD 的 T1-E 與 LLD 的 T1-4W 都約在 baseline 後 1 個月，畫在同一位置以便比較。` +
      `組內前後變化（Wilcoxon 符號等級檢定）：${[wp(wa, 'AD Baseline → T1-E'), wp(wl, 'LLD Baseline → T1-4W'), wp(we, 'LLD Baseline → T1-E')].filter(Boolean).join('、')}` +
      `${[wa, wl, we].some((r) => r?.p < 0.05) ? '。' : '，兩組在追蹤期間皆無顯著變化。'}各時間點的人數不同（只用當時有分數的人），平均值的差異可能部分來自人數變化。`
    c.psqiSlope = slopeCaption(pwRow.value, pwCur.value?.group, pwCur.value?.labels || [])
  }
  if (npi.value.subjects.length) {
    c.npiTable = pairedTableCaption(npiRows.value, 'AD', 'Baseline', 'T1-E')
    c.npiSlope = slopeCaption(nRow.value, 'AD', ['Baseline', 'T1-E'])
    const pv = npiPrev.value
    const top = pv.slice(0, 3).map((r) => `${r.label}（${r.bars[0].pct.toFixed(0)}%）`)
    const sig = pv.filter((r) => r.p < 0.05)
    c.npiPrev = `${pv[0]?.N || 0} 位 AD 受試者中，Baseline 最常見的精神行為症狀為 ${top.join('、')}。` +
      (sig.length ? `與 Baseline 相比，T1-E 時 ${sig.map((r) => `${r.label}由 ${r.n1} 位變為 ${r.n2} 位（McNemar ${pText(r.p)}）`).join('、')}，盛行率有顯著改變。` : '各症狀領域在 T1-E 的盛行率與 Baseline 相比皆無顯著改變（McNemar 精確檢定，p ≥ .05）。') +
      '盛行率只反映「有沒有」該症狀，嚴重度的變化請見左側表格與森林圖。'
    c.npiForest = forestCaption(npiRows.value, 'T1-E', 'Baseline', true)
  }
  if (hd.value.subjects.length) {
    const t = hRowsFactor.value[0]
    const fs = hRowsFactor.value.slice(1).filter((r) => r.fr?.p < 0.05)
    if (t) {
      c.hamdTable = `LLD 的 HAMD 總分中位數在 Baseline、T1-4W、T1-E 分別為 ${S.TIMES.map((x) => `${md(t.d[x])} 分（n = ${t.d[x].n}）`).join('、')}。` +
        (t.fr ? `${t.fr.n} 位三次都有評估者，三個時間點${t.fr.p < 0.05 ? '有顯著差異' : '的整體差異未達顯著'}（Friedman χ² = ${t.fr.chi2.toFixed(2)}，${pText(t.fr.p)}，Kendall's W = ${t.fr.W.toFixed(2)}）。` : '') +
        `兩兩比較：${t.pw.map((w) => `${w.label} ${pText(w.p)}（n = ${w.n}，Holm 校正後 ${pq(w.pH)}）`).join('、')}。` +
        (fs.length ? `六因素中 ${fs.map((r) => `${r.label}（Friedman ${pText(r.fr.p)}，${qText(r.q)}）`).join('、')} 隨時間有顯著變化。` : '六因素隨時間皆無顯著變化（Friedman p ≥ .05）。') +
        '只評過一次或兩次者，只納入有資料的時間點與兩兩比較。'
    }
    const r = hRow.value
    if (r) {
      const sigPw = r.pw.filter((w) => w.p < 0.05)
      c.hamdTraj = `${r.label} 各時間點平均 ${hTraj.value[0]?.points.map((p) => `${p.label} ${p.mean == null ? '—' : p.mean.toFixed(1)}`).join(' → ')} 分。` +
        (r.fr ? `三個時間點整體${r.fr.p < 0.05 ? '有顯著差異' : '無顯著差異'}（Friedman ${pText(r.fr.p)}，n = ${r.fr.n}）。` : '') +
        (sigPw.length ? `兩兩比較中 ${sigPw.map((w) => `${w.label} 中位數變化 ${chg(w.dMed)}（${pText(w.p)}，Holm ${pq(w.pH)}）`).join('、')} 達顯著，代表${sigPw[0].dMean < 0 ? loOf(r.key) || '分數下降' : hiOf(r.key) || '分數上升'}。` : '兩兩比較皆未達顯著。') +
        '淡色細線為個別受試者的變化，可看出個體間的差異很大。'
    }
    const lv = hLevels.value
    const share = (row, keys) => { const tot = Object.values(row.counts).reduce((a, b) => a + b, 0); return tot ? (100 * keys.reduce((s, k) => s + (row.counts[k] || 0), 0)) / tot : 0 }
    const rs = respOf('T1-E'), r4 = respOf('T1-4W')
    c.hamdLevels = `依 HAMD 總分分級，中度以上憂鬱（≥ 17 分）的比例在 Baseline、T1-4W、T1-E 分別為 ${lv.map((row) => `${share(row, ['mod', 'sev']).toFixed(1)}%`).join('、')}，無憂鬱（≤ 7 分）的比例分別為 ${lv.map((row) => `${share(row, ['none']).toFixed(1)}%`).join('、')}。` +
      (rs.N ? `Baseline 有憂鬱（≥ 8 分）者中，T1-E 達緩解（≤ 7 分）${rs.rem}/${rs.N} 位（${pct(rs.rem, rs.N).toFixed(1)}%）、反應（下降 ≥ 50%）${rs.resp}/${rs.N} 位（${pct(rs.resp, rs.N).toFixed(1)}%）` : '') +
      (r4.N ? `；T1-4W 緩解 ${r4.rem}/${r4.N} 位、反應 ${r4.resp}/${r4.N} 位。` : '。') + `切點原用於 HAMD-17，此處為 ${hamdN.value} 題總分，僅供參考。`
    c.hamdForest = forestCaption(hForest.value, hfCur.value.to, 'Baseline', true)
  }
  const sp = spCur.value
  if (sp) {
    const st = sp.stat
    const f1 = (v) => (v == null ? '—' : Number(v.toFixed(1)).toString())
    const meds = sp.refs.filter((r) => r.median != null)
    c.spag = `${sp.group} 共 ${sp.subjects.length} 位受試者的 ${sp.v.label}個別軌跡，其中 ${st.multi} 位有兩次以上評估。` +
      (meds.length ? `中位數依序為 ${meds.map((r) => `${r.label} ${f1(r.median)} 分（中位第 ${r.day} 天）`).join(' → ')}。` : '') +
      (st.multi ? `以第一次與最後一次相比：改善（分數下降）${st.better} 位（${pct(st.better, st.multi).toFixed(1)}%）、不變 ${st.same} 位、惡化（分數上升）${st.worse} 位（${pct(st.worse, st.multi).toFixed(1)}%），變化量中位數 ${st.dMed > 0 ? '+' : ''}${f1(st.dMed)} 分。` : '') +
      (st.worst.length ? `分數上升最多的是 ${st.worst.map((w) => `${w.id}（+${f1(w.d)}）`).join('、')}，建議個別追蹤。` : '') +
      (st.gap.length ? `實際回診時間：${st.gap.map((g) => `${g.t} 為第 ${g.min}–${g.max} 天`).join('、')}。` : '') +
      '本圖呈現個別差異，組內是否有顯著變化請見前面的配對檢定。'
  }
  return c
})

// ---------- 匯出 ----------
const safe = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, '_')
async function exportPng(svgEl, name) {
  if (!svgEl) return ElMessage.error('找不到圖表，請稍後再試')
  try {
    await svgToPng(svgEl, `受試者量表分析_${safe(name)}_500dpi.png`, 500)
  } catch (e) {
    ElMessage.error('圖片產生失敗：' + e.message)
  }
}
const r4 = (v) => (v == null || !Number.isFinite(v) ? '' : Math.round(v * 1e4) / 1e4)
const r3p = (v) => (v == null ? '' : v < 0.001 ? '<.001' : Number(v.toFixed(3)))
const dd = (d) => (d?.n ? [d.n, r4(d.median), r4(d.q1), r4(d.q3), r4(d.mean), r4(d.sd)] : [d?.n || 0, '', '', '', '', ''])
const ddH = (n) => [`${n} n`, `${n} 中位數`, `${n} Q1`, `${n} Q3`, `${n} 平均`, `${n} SD`]

const indepSheet = (rows) => [
  ['分類', '指標', ...ddH('AD'), ...ddH('LLD'), 'Mann–Whitney U', 'p', 'q（BH-FDR，同分類內）', 'rank-biserial r', 'r 95% CI 下限', 'r 95% CI 上限'],
  ...rows.map((r) => [r.fam, r.label, ...dd(r.a), ...dd(r.b), r4(r.U), r3p(r.p), r3p(r.q), r4(r.r), r4(r.lo), r4(r.hi)])
]
const pairedSheet = (rows, t1, t2) => [
  ['分類', '指標', '配對 n', ...ddH(t1), ...ddH(t2), '平均變化', '變化 SD', '上升人數', '下降人數', 'Wilcoxon V', 'p', 'q（BH-FDR，同分類內）', '配對 rank-biserial r', 'r 95% CI 下限', 'r 95% CI 上限'],
  ...rows.map((r) => [r.fam || '', r.label, r.n, ...dd(r.a).slice(1), ...dd(r.b).slice(1), r4(r.diff.mean), r4(r.diff.sd), r.up, r.down, r4(r.V), r3p(r.p), r3p(r.q), r4(r.r), r4(r.lo), r4(r.hi)])
].map((row, i) => (i === 0 ? row.filter((_, j) => j !== 3 && j !== 9) : row))
const hamdSheet = (rows) => [
  ['分類', '指標', ...S.TIMES.flatMap((t) => ddH(T_NAME[t])), 'Friedman n', 'Friedman χ²', 'df', 'p', 'q（BH-FDR，同分類內）', "Kendall's W"],
  ...rows.map((r) => [r.fam, r.label, ...S.TIMES.flatMap((t) => dd(r.d[t])), r.fr?.n ?? '', r4(r.fr?.chi2), r.fr?.df ?? '', r3p(r.fr?.p), r3p(r.q), r4(r.fr?.W)])
]
const pwSheet = (rows) => [
  ['指標', '比較', 'n', '中位數變化', '平均變化', '配對 rank-biserial r', 'p', 'Holm 校正 p'],
  ...rows.flatMap((r) => r.pw.map((w) => [r.label, w.label, w.n, r4(w.dMed), r4(w.dMean), r4(w.r), r3p(w.p), r3p(w.pH)]))
]

async function downloadExcel() {
  downloading.value = true
  try {
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()
    const add = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = (widths || aoa[0].map((_, i) => (i < 2 ? 18 : 11))).map((w) => ({ wch: w }))
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31))
    }
    const sets = [['AD PSQI', pA.value], ['LLD PSQI', pL.value], ['AD NPI-Q', npi.value], ['LLD HAMD', hd.value]]
    add('樣本概況', [
      ['量表', '受試者人數', 'Baseline', 'T1-4W', 'T1-E', 'T1-4W 距 baseline 中位數（天）', 'T1-E 距 baseline 中位數（天）', '完全沒有分數（不納入）', '同一時間點兩筆（取第一筆）', '非標準時間點筆數（不納入）'],
      ...sets.map(([n, s]) => [n, s.subjects.length, ...S.TIMES.map((t) => s.subjects.filter((x) => x.t[t]).length), day(s, 'T1-4W'), day(s, 'T1-E'), s.noData.join('、'), s.dup.join('、'), Object.values(s.extra).reduce((a, b) => a + b, 0)]),
      [], ['來源檔案', data.value.fileName]
    ], [12, 10, 10, 10, 10, 16, 16, 22, 22, 18])
    for (const c of PSQI_CMPS) add(`PSQI_AD-LLD_${c.short}`, indepSheet(pRowsAll.value[c.id]))
    add('PSQI_睡眠不良比例', [['比較', 'AD n', 'AD PSQI>5', 'AD %', 'LLD n', 'LLD PSQI>5', 'LLD %', 'Fisher p'],
      ...PSQI_CMPS.map((c) => { const x = poorOf(c); return [c.title, x.a.n, x.a.poor, r4(pct(x.a.poor, x.a.n)), x.l.n, x.l.poor, r4(pct(x.l.poor, x.l.n)), r3p(x.p)] })], [34, 8, 10, 8, 8, 10, 8, 10])
    for (const w of pWithin.value) add(`PSQI_組內_${w.file}`, pairedSheet(pWithinRows.value[w.id], 'Baseline', w.t2))
    add('NPIQ_前後測', pairedSheet(npiRows.value, 'Baseline', 'T1-E'))
    add('NPIQ_症狀盛行率', [['症狀領域', '配對 n', 'Baseline 有症狀', 'Baseline %', 'T1-E 有症狀', 'T1-E %', '有→無', '無→有', 'McNemar 精確 p'],
      ...npiPrev.value.map((r) => [r.label, r.N, r.n1, r4(pct(r.n1, r.N)), r.n2, r4(pct(r.n2, r.N)), r.b, r.c, r3p(r.p)])], [16, 8, 12, 10, 12, 10, 8, 8, 12])
    add('HAMD_重複量測', hamdSheet([...hRowsFactor.value, ...hRowsItem.value]))
    add('HAMD_兩兩比較', pwSheet([...hRowsFactor.value, ...hRowsItem.value]), [22, 20, 6, 12, 12, 16, 10, 12])
    add('HAMD_嚴重度與緩解', [['時間點', ...S.HAMD_LEVELS.map((l) => l.label), '合計'],
      ...hLevels.value.map((r) => [r.name, ...S.HAMD_LEVELS.map((l) => r.counts[l.key] || 0), Object.values(r.counts).reduce((a, b) => a + b, 0)]),
      [], ['baseline ≥ 8 者', '人數', '緩解（≤ 7）', '反應（下降 ≥ 50%）'],
      ...['T1-4W', 'T1-E'].map((t) => { const x = respOf(t); return [t, x.N, x.rem, x.resp] })], [18, 14, 14, 14, 14, 8])
    const cp = cap.value
    add('圖說', [['圖表', '圖說'],
      ['PSQI：AD vs LLD 表格', cp.psqiTable || ''], [`PSQI：${pVar.value.label} 盒鬚圖`, cp.psqiBox || ''], ['PSQI：睡眠品質不良比例', cp.psqiPoor || ''],
      ['PSQI：效果量森林圖', cp.psqiForest || ''], [`PSQI：${pVar.value.label} 隨時間變化`, cp.psqiTraj || ''], [`PSQI：組內前後變化（${pwCur.value?.label}）`, cp.psqiSlope || ''],
      ['NPI-Q：前後測表格', cp.npiTable || ''], [`NPI-Q：${nRow.value?.label || ''} 配對斜線圖`, cp.npiSlope || ''], ['NPI-Q：症狀盛行率', cp.npiPrev || ''], ['NPI-Q：效果量森林圖', cp.npiForest || ''],
      ['HAMD：三個時間點表格', cp.hamdTable || ''], [`HAMD：${hRow.value?.label || ''} 軌跡圖`, cp.hamdTraj || ''], ['HAMD：嚴重度分級', cp.hamdLevels || ''], [`HAMD：效果量森林圖（${hfCur.value.label}）`, cp.hamdForest || ''],
      ...(spCur.value ? [[`個別軌跡（Spaghetti plot）：${spCur.value.title}`, cp.spag || '']] : [])
    ], [34, 120])
    const clean = S.buildScaleWorkbook(XLSX, data.value)
    clean.SheetNames.forEach((n) => XLSX.utils.book_append_sheet(wb, clean.Sheets[n], `資料_${n}`.slice(0, 31)))
    add('缺失說明', [['項目', '缺失人數', '應有人數', '缺失的受試者'], ...missing.value.items.map((it) => [it.label, it.ids.length, it.of, it.ids.join('、')]),
      [], ['編號', '缺失項目'], ...missing.value.rows.map((r) => [r.id, r.missing.map((m) => `${m} 缺失`).join('、')])], [20, 10, 10, 90])
    if (mismatch.value.length) add('資料檢查', [['工作表', '編號', '時間點', '項目', 'Excel 總分', '分項加總'], ...mismatch.value.map((m) => [m.sheet, m.id, m.time, m.what, m.excel, m.calc])])
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    const d = new Date()
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    saveBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `受試者量表分析_分析結果_${ymd}.xlsx`)
  } catch (e) {
    ElMessage.error('下載失敗：' + e.message)
  } finally {
    downloading.value = false
  }
}

// ---------- 單一表格下載（Word 表格＋圖說／Excel） ----------
const dlBusy = ref(false)
function tableSpec(kind) {
  const cp = cap.value
  if (kind === 'psqi') {
    return {
      title: `PSQI：AD vs LLD（${pc.value.title}）`, file: `PSQI_AD-vs-LLD_${pc.value.file}`, caption: cp.psqiTable, landscape: true,
      note: 'Mann–Whitney U 檢定；q 為 Benjamini–Hochberg FDR 校正（總分、7 個分項分別校正）；r 為 rank-biserial 效果量（> 0 代表 AD 較高），95% CI 為 bootstrap 2,000 次',
      headers: ['指標', 'AD n', 'AD 中位數 [IQR]', 'LLD n', 'LLD 中位數 [IQR]', 'U', 'r [95% CI]', 'p', 'q'],
      rows: pRows.value.map((r) => [r.label, String(r.a.n || 0), mi(r.a), String(r.b.n || 0), mi(r.b), r.U == null ? '—' : r.U.toFixed(1), rci(r), pq(r.p), pq(r.q)]),
      aoa: indepSheet(pRows.value)
    }
  }
  if (kind === 'npi') {
    return {
      title: 'NPI-Q：AD Baseline vs T1-E', file: 'NPIQ_Baseline-vs-T1E', caption: cp.npiTable, landscape: true,
      note: 'Wilcoxon 符號等級檢定（排除差異為 0 者，常態近似含同值與連續性校正）；q 為 BH-FDR 校正（總分、次症候群、症狀領域分別校正）；r 為配對 rank-biserial（< 0 代表 T1-E 較低）',
      headers: ['指標', 'n', 'Baseline 中位數 [IQR]', 'T1-E 中位數 [IQR]', '平均變化', 'r [95% CI]', 'p', 'q'],
      rows: npiRows.value.map((r) => [r.label, String(r.n), mi(r.a), mi(r.b), chg(r.diff.mean), rci(r), pq(r.p), pq(r.q)]),
      aoa: pairedSheet(npiRows.value, 'Baseline', 'T1-E')
    }
  }
  if (kind === 'hamd') {
    const rows = hShown.value
    return {
      title: `HAMD：LLD 三個時間點（${hFam.value === 'factor' ? '總分與六因素' : '21 題'}）`, file: `HAMD_三個時間點_${hFam.value === 'factor' ? '總分與六因素' : '21題'}`, caption: cp.hamdTable, landscape: true,
      note: '中位數 [IQR] 為各時間點有分數者；Friedman 檢定只用三次都有評估者，q 為 BH-FDR 校正；兩兩比較見 Excel（Wilcoxon 符號等級檢定，Holm 校正）',
      headers: ['指標', 'Baseline', 'T1-4W', 'T1-E', 'Friedman χ²（n）', 'p', 'q', 'Baseline→T1-E p'],
      rows: rows.map((r) => [r.label, ...S.TIMES.map((t) => mi(r.d[t])), r.fr ? `${r.fr.chi2.toFixed(2)}（${r.fr.n}）` : '—', pq(r.fr?.p), pq(r.q), pq(r.pw[1]?.p)]),
      aoa: [...hamdSheet(rows), [], ...pwSheet(rows)]
    }
  }
  return null
}
async function dlTable(kind, fmt) {
  const t = tableSpec(kind)
  if (!t) return
  dlBusy.value = true
  try {
    const name = `受試者量表分析_${t.file}`
    if (fmt === 'word') {
      const [D, X] = await Promise.all([import('docx'), import('@/lib/exportDocx')])
      const doc = X.buildSimpleTableDoc(D, { title: t.title, headers: t.headers, rows: t.rows, caption: t.caption || '', note: t.note || '', numFrom: 1, landscape: !!t.landscape })
      saveBlob(await D.Packer.toBlob(doc), `${name}.docx`)
    } else {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet([...t.aoa, ...(t.caption ? [[], ['圖說', t.caption]] : [])])
      ws['!cols'] = t.aoa[0].map((_, i) => ({ wch: i < 2 ? 18 : 12 }))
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
</script>

<style scoped>
.empty { min-height: 220px; }
.rpt .tbl-dl { display: flex; gap: 6px; }
.rpt .grid-cmp { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 18px; align-items: start; margin-bottom: 18px; }
@media (max-width: 1100px) { .rpt .grid-cmp { grid-template-columns: 1fr; } }
.rpt .grid-2 { margin-bottom: 18px; }
.rpt .callout { margin-bottom: 14px; }
.rpt .callout.warn { border-left-color: #d97706; background: #fffbeb; }
.rpt .head-tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.rpt .sub-title { margin: 8px 0 10px; font-size: 15px; font-weight: 700; color: #1e293b; }
.rpt .table-wrap.tall { max-height: 560px; overflow-y: auto; }
.rpt .cmp-table td, .rpt .cmp-table th { white-space: nowrap; padding: 7px 8px; font-size: 13px; }
.rpt .cmp-table tbody tr { cursor: pointer; }
.rpt .cmp-table tr.sig td { color: #166534; font-weight: 600; }
.rpt .cmp-table tr.picked td { background: #eef2ff; }
.rpt .cmp-table tr.fam td { background: #f8fafc; color: var(--text-light); font-size: 12px; font-weight: 700; cursor: default; padding-top: 6px; padding-bottom: 6px; }
.rpt .mini-table { margin-top: 10px; width: 100%; }
.rpt .mini-table th, .rpt .mini-table td { padding: 4px 8px; white-space: nowrap; }
.rpt .mini-table tr.sig td { color: #166534; font-weight: 600; }
.rpt :deep(.hero-actions .el-upload) { display: inline-flex; }
</style>
