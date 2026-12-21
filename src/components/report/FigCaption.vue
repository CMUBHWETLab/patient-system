<template>
  <div v-if="text" class="fig-cap">
    <span class="fig-cap-label">圖說</span>
    <p class="fig-cap-text">{{ text }}</p>
    <button class="fig-cap-copy" :class="{ done: copied }" title="複製這段圖說，貼到論文或報告" @click="copy">{{ copied ? '已複製' : '複製' }}</button>
  </div>
</template>

<script setup>
// 圖說：一句話說明這張圖，可一鍵複製貼到論文或報告
import { ref } from 'vue'

const props = defineProps({ text: { type: String, default: '' } })
const copied = ref(false)
let timer

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text)
  } catch {
    // 舊瀏覽器或非 https：用隱藏的 textarea 複製
    const t = document.createElement('textarea')
    t.value = props.text
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
  copied.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (copied.value = false), 1500)
}
</script>

<style scoped>
.fig-cap {
  display: flex; align-items: flex-start; gap: 10px;
  margin-top: 12px; padding: 10px 12px;
  background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
}
.fig-cap-label {
  flex: none; padding: 1px 8px; border-radius: 10px;
  background: #e0e7ff; color: #4338ca; font-size: 12px; line-height: 20px; font-weight: 600;
}
.fig-cap-text { flex: 1; margin: 0; font-size: 13px; line-height: 1.7; color: #334155; }
.fig-cap-copy {
  flex: none; padding: 2px 10px; font-size: 12px; line-height: 20px; cursor: pointer;
  border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; color: #334155;
}
.fig-cap-copy:hover { border-color: #6366f1; color: #4338ca; }
.fig-cap-copy.done { border-color: #10b981; color: #047857; background: #ecfdf5; }
</style>
