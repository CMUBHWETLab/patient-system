<template>
  <el-dialog :model-value="modelValue" :title="med" width="min(920px, 96vw)" top="5vh" @update:model-value="(v) => emit('update:modelValue', v)">
    <div v-loading="loading" class="wrap">
      <template v-if="result">
        <!-- 解析結果 -->
        <div class="parsed">
          <span>成分 <b>{{ result.med.word || '—' }}</b></span>
          <span>劑量 <b>{{ result.med.strength || '—' }}</b></span>
          <el-tag v-if="result.level === 'exact'" type="success" size="small">成分＋劑量相符</el-tag>
          <el-tag v-else-if="result.level === 'ingredient'" type="warning" size="small">沒有劑量相同的藥品，以下為相同成分</el-tag>
          <el-tag v-else-if="result.level === 'fuzzy'" type="danger" size="small">
            依拼字相近比對：{{ result.med.word }} → {{ result.matchedWord }}，請確認
          </el-tag>
        </div>

        <!-- 本系統使用 -->
        <div v-if="chosen" class="chosen">
          <div class="chosen-label"><el-icon><CircleCheckFilled /></el-icon> 本系統使用</div>
          <div class="chosen-body">
            <a v-if="chosenItem" :href="imageUrl(data, chosenItem, true)" target="_blank" rel="noopener noreferrer" title="開啟原圖">
              <img :src="imageUrl(data, chosenItem)" :alt="chosenItem.z" class="chosen-img" />
            </a>
            <div class="chosen-info">
              <div class="name">{{ chosen.name_zh }}</div>
              <template v-if="chosenItem">
                <div class="en">{{ chosenItem.e }}</div>
                <ItemFacts :it="chosenItem" />
              </template>
              <div v-else class="muted">（這個許可證已不在最新的食藥署外觀資料中）</div>
              <div class="actions">
                <el-button size="small" @click="showCandidates = !showCandidates">{{ showCandidates ? '收起候選' : '更換' }}</el-button>
                <el-button size="small" type="danger" plain :loading="saving" @click="clearChoice">取消本系統選擇</el-button>
              </div>
            </div>
          </div>
        </div>

        <!-- 候選廠牌 -->
        <template v-if="!chosen || showCandidates">
          <el-empty v-if="result.level === 'none'" :image-size="70"
            description="查無外觀資料。食藥署外觀資料以口服錠劑、膠囊為主，吸入劑、針劑、眼藥水等大多沒有照片；也可能是藥名寫法和許可證不同。" />
          <template v-else>
            <div class="cand-head">
              <span>{{ chosen ? '更換為：' : '請選出本系統要使用的廠牌（選一次，全系統都會記住）' }}</span>
              <div class="spacer" />
              <el-input v-model="filter" size="small" clearable placeholder="篩選：品名 / 顏色 / 刻字" style="width: 200px" />
              <el-checkbox v-model="includeInvalid" size="small">含已註銷</el-checkbox>
            </div>
            <div class="muted count">共 {{ shown.length }} 項{{ hiddenInvalid ? `（另有 ${hiddenInvalid} 項許可證已註銷）` : '' }}</div>
            <div class="grid">
              <div v-for="it in shown" :key="it.l + it.i" class="card" :class="{ active: chosen?.license === it.l }">
                <a :href="imageUrl(data, it, true)" target="_blank" rel="noopener noreferrer" title="開啟原圖">
                  <img :src="imageUrl(data, it)" :alt="it.z" loading="lazy" class="thumb" />
                </a>
                <div class="name">{{ it.z }}</div>
                <ItemFacts :it="it" compact />
                <el-tag v-if="!it.v" size="small" type="info">許可證已註銷</el-tag>
                <el-button size="small" type="primary" :plain="chosen?.license !== it.l" :loading="saving && pending === it.l" class="pick" @click="choose(it)">
                  {{ chosen?.license === it.l ? '目前本系統使用' : '設為本系統使用' }}
                </el-button>
              </div>
            </div>
          </template>
        </template>
      </template>
      <el-alert v-else-if="error" type="error" :closable="false" :title="error" />
    </div>
    <template #footer>
      <span class="source">資料來源：{{ data?.source || '食藥署' }}（{{ data?.generatedAt || '' }}）。照片僅供辨識參考，實際用藥請以醫院藥品資訊為準。</span>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, h, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { CircleCheckFilled } from '@element-plus/icons-vue'
import { api } from '@/api'
import { buildIndex, findCandidates, imageUrl, medKey } from '@/lib/drugMatch'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  med: { type: String, default: '' },
  /** Map：med_key → 本系統選擇紀錄 */
  choices: { type: Map, default: () => new Map() }
})
const emit = defineEmits(['update:modelValue', 'changed'])

/** 外觀說明（顏色、形狀、刻字、刻痕、尺寸、許可證） */
const ItemFacts = (p) => {
  const it = p.it
  const rows = [
    ['外觀', [it.c, it.sh].filter(Boolean).join(' ')],
    ['刻字', it.m],
    ['刻痕', it.sc && it.sc !== '無' ? it.sc : ''],
    ['尺寸', it.sz ? `${it.sz} mm` : ''],
    ['許可證', p.compact ? '' : it.l]
  ].filter(([, v]) => v)
  return h('div', { class: 'facts' }, rows.map(([k, v]) => h('div', [h('span', { style: 'color:#898781' }, k + '：'), v])))
}
ItemFacts.props = ['it', 'compact']

// 外觀對照表只下載一次（約 500 KB），所有視窗共用
let indexPromise
function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch(`${import.meta.env.BASE_URL}drug-appearance.json`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(buildIndex)
      .catch((e) => { indexPromise = null; throw e })
  }
  return indexPromise
}

const loading = ref(false)
const error = ref('')
const index = ref(null)
const data = computed(() => index.value?.data)
const result = ref(null)
const filter = ref('')
const includeInvalid = ref(false)
const showCandidates = ref(false)
const saving = ref(false)
const pending = ref('')

const key = computed(() => medKey(props.med))
const chosen = computed(() => props.choices.get(key.value))
const chosenItem = computed(() => (chosen.value && data.value ? data.value.items.find((it) => it.l === chosen.value.license) : null))

const anyValid = computed(() => result.value?.list.some((it) => it.v))
const hiddenInvalid = computed(() => (includeInvalid.value || !anyValid.value ? 0 : result.value.list.filter((it) => !it.v).length))
const shown = computed(() => {
  if (!result.value) return []
  const f = filter.value.trim().toLowerCase()
  return result.value.list
    .filter((it) => includeInvalid.value || !anyValid.value || it.v)
    .filter((it) => !f || [it.z, it.e, it.c, it.sh, it.m].some((v) => String(v || '').toLowerCase().includes(f)))
})

watch(() => [props.modelValue, props.med], async ([open]) => {
  if (!open) return
  filter.value = ''
  includeInvalid.value = false
  showCandidates.value = false
  error.value = ''
  result.value = null
  loading.value = true
  try {
    index.value = await loadIndex()
    result.value = findCandidates(index.value, props.med)
  } catch (e) {
    error.value = '藥品外觀資料載入失敗：' + e.message
  } finally {
    loading.value = false
  }
}, { immediate: true })

async function choose(it) {
  saving.value = true
  pending.value = it.l
  try {
    await api.saveDrugChoice({ med_key: key.value, license: it.l, name_zh: it.z, image_id: it.i })
    ElMessage.success(`已設為本系統使用：${it.z}`)
    showCandidates.value = false
    emit('changed')
  } catch (e) {
    ElMessage.error('儲存失敗：' + e.message)
  } finally {
    saving.value = false
    pending.value = ''
  }
}

async function clearChoice() {
  saving.value = true
  try {
    await api.remove('drug_choices', chosen.value.id)
    ElMessage.success('已取消本系統選擇')
    emit('changed')
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.wrap { min-height: 160px; }
.parsed { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 12px; font-size: 14px; }
.muted { color: #898781; font-size: 13px; }
.chosen { border: 1px solid #b3e19d; background: #f0f9eb; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
.chosen-label { color: #529b2e; font-weight: 600; display: flex; align-items: center; gap: 4px; margin-bottom: 8px; }
.chosen-body { display: flex; gap: 16px; flex-wrap: wrap; }
.chosen-img { width: 320px; max-width: 100%; border-radius: 6px; background: #fff; display: block; }
.chosen-info { flex: 1; min-width: 220px; }
.name { font-weight: 600; line-height: 1.4; }
.en { color: #52514e; font-size: 12px; margin: 2px 0 6px; }
.actions { margin-top: 10px; display: flex; gap: 8px; }
.cand-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; }
.spacer { flex: 1; }
.count { margin: 6px 0 10px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; max-height: 60vh; overflow-y: auto; padding-right: 4px; }
.card { border: 1px solid #ebeef5; border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.card.active { border-color: #67c23a; box-shadow: 0 0 0 1px #67c23a inset; }
.thumb { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 4px; background: #f5f5f5; display: block; }
.card :deep(.facts) { font-size: 12px; color: #303133; }
.chosen :deep(.facts) { font-size: 13px; line-height: 1.7; }
.pick { margin-top: auto; }
.source { font-size: 12px; color: #898781; }
</style>
