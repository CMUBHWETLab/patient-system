<template>
  <details class="miss" :open="open">
    <summary>
      <span class="miss-title">缺失說明</span>
      <span class="miss-meta">
        <template v-if="rows.length">{{ rows.length }} 位受試者、共 {{ total }} 項缺失</template>
        <template v-else>資料完整，沒有缺失</template>
      </span>
      <span class="miss-hint">點開查看</span>
    </summary>

    <div class="miss-body">
      <p v-if="note" class="miss-note">{{ note }}</p>

      <!-- 依項目彙總 -->
      <table class="miss-sum">
        <thead><tr><th>項目</th><th class="n">缺失</th><th>缺失的受試者</th></tr></thead>
        <tbody>
          <tr v-for="it in items" :key="it.label">
            <td class="lbl">{{ it.label }}</td>
            <td class="n">{{ it.ids.length }} / {{ it.of }}</td>
            <td class="ids">{{ it.ids.length ? it.ids.join('、') : '—' }}</td>
          </tr>
        </tbody>
      </table>

      <!-- 依受試者列出 -->
      <div v-if="rows.length" class="miss-list">
        <div class="miss-tools">
          <input v-model="kw" class="miss-search" type="search" placeholder="搜尋編號" aria-label="搜尋編號" />
          <span class="miss-count">{{ shown.length }} 位</span>
        </div>
        <ul>
          <li v-for="r in shown" :key="r.id">
            <span class="id">{{ r.id }}</span>
            <span class="what">{{ r.missing.map((m) => `${m} 缺失`).join('、') }}</span>
          </li>
        </ul>
      </div>
    </div>
  </details>
</template>

<script setup>
// 缺失說明（可展開）：上方依項目彙總，下方逐位列出「編號：○○ 缺失」
import { computed, ref } from 'vue'

const props = defineProps({
  /** 依項目：[{ label, of（應有人數）, ids: [缺失編號] }] */
  items: { type: Array, required: true },
  /** 依受試者：[{ id, missing: ['PSQI T1-E', …] }] */
  rows: { type: Array, required: true },
  note: { type: String, default: '' },
  open: { type: Boolean, default: false }
})
const kw = ref('')
const total = computed(() => props.rows.reduce((s, r) => s + r.missing.length, 0))
const shown = computed(() => {
  const k = kw.value.trim().toUpperCase()
  return k ? props.rows.filter((r) => r.id.includes(k)) : props.rows
})
</script>

<style scoped>
.miss { border: 1px solid #e2e8f0; border-radius: var(--radius); background: #fff; margin-bottom: 16px; }
.miss > summary {
  display: flex; align-items: baseline; gap: 12px; padding: 12px 16px; cursor: pointer; list-style: none;
  font-size: 14px; color: #0f172a;
}
.miss > summary::-webkit-details-marker { display: none; }
.miss > summary::before { content: ''; width: 7px; height: 7px; border-right: 1.5px solid #64748b; border-bottom: 1.5px solid #64748b; transform: rotate(-45deg); transition: transform 0.15s; align-self: center; }
.miss[open] > summary::before { transform: rotate(45deg); }
.miss > summary:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 2px; border-radius: 8px; }
.miss-title { font-weight: 600; }
.miss-meta { color: #475569; font-variant-numeric: tabular-nums; }
.miss-hint { margin-left: auto; font-size: 12px; color: #64748b; }
.miss[open] .miss-hint { display: none; }
.miss-body { padding: 0 16px 16px; border-top: 1px solid #f1f5f9; }
.miss-note { margin: 12px 0 0; font-size: 13px; color: #475569; line-height: 1.7; }
.miss-sum { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
.miss-sum th { text-align: left; font-weight: 600; color: #475569; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
.miss-sum td { padding: 7px 8px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
.miss-sum .lbl { white-space: nowrap; font-weight: 500; }
.miss-sum .n { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; width: 80px; }
.miss-sum .ids { color: #334155; line-height: 1.7; overflow-wrap: anywhere; }
.miss-list { margin-top: 14px; }
.miss-tools { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.miss-search { height: 30px; padding: 0 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; width: 160px; }
.miss-search:focus { outline: 2px solid #1d4ed8; outline-offset: 0; border-color: transparent; }
.miss-count { font-size: 12px; color: #64748b; }
.miss-list ul { list-style: none; margin: 0; padding: 0; columns: 2 360px; column-gap: 24px; }
.miss-list li { break-inside: avoid; display: flex; gap: 10px; padding: 5px 0; border-bottom: 1px dashed #eef2f6; font-size: 13px; }
.miss-list .id { flex: none; width: 72px; font-weight: 600; font-variant-numeric: tabular-nums; color: #0f172a; }
.miss-list .what { color: #b45309; }
</style>
