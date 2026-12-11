<template>
  <!-- 圖片有縮圖就顯示縮圖；其他檔案畫成 Office 風格的文件圖示（白紙＋彩色字母方塊） -->
  <span class="fi" :style="{ width: size + 'px', height: size + 'px' }">
    <img v-if="thumb" :src="thumb" class="thumb" alt="" loading="lazy" draggable="false" />
    <svg v-else :viewBox="'0 0 32 32'" :width="size" :height="size" aria-hidden="true">
      <path d="M8 2.5h11.5L26 9v20a.5.5 0 0 1-.5.5h-17A.5.5 0 0 1 8 29V3a.5.5 0 0 1 .5-.5Z" fill="#fff" stroke="#c8c6c4" />
      <path d="M19.5 2.5V8.5a.5.5 0 0 0 .5.5h6" fill="none" stroke="#c8c6c4" />
      <template v-if="kind === 'image'">
        <rect x="11" y="13" width="12" height="10" rx="1" fill="none" :stroke="info.color" stroke-width="1.4" />
        <circle cx="15" cy="16.5" r="1.4" :fill="info.color" />
        <path d="M11.8 22.2l3.6-3.6 2.4 2.4 1.8-1.8 2.6 3" fill="none" :stroke="info.color" stroke-width="1.3" stroke-linejoin="round" />
      </template>
      <template v-else>
        <line v-for="y in [14, 17.5, 21, 24.5]" :key="y" x1="15" :y1="y" x2="23" :y2="y" stroke="#c8c6c4" stroke-width="1.2" />
        <rect x="3" :y="info.letter.length > 1 ? 15 : 13" :width="info.letter.length > 1 ? 17 : 13" :height="info.letter.length > 1 ? 10 : 13" rx="1.5" :fill="info.color" />
        <text :x="info.letter.length > 1 ? 11.5 : 9.5" :y="info.letter.length > 1 ? 22.6 : 22.8" text-anchor="middle" fill="#fff"
          :font-size="info.letter.length > 1 ? 6.4 : 9" font-weight="700" font-family="Segoe UI, Arial, sans-serif">{{ info.letter }}</text>
      </template>
    </svg>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { KINDS } from '@/lib/tempFiles'

const props = defineProps({
  kind: { type: String, default: 'text' },
  size: { type: Number, default: 32 },
  thumb: { type: String, default: '' }
})
const info = computed(() => KINDS[props.kind] || KINDS.text)
</script>

<style scoped>
.fi { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.thumb { width: 100%; height: 100%; object-fit: cover; border-radius: 4px; border: 1px solid #e1dfdd; background: #faf9f8; }
</style>
