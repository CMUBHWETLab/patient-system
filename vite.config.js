import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
  },
  server: {
    // 資料夾裡的文件（例如被 PDF 閱讀器開著的檔案）會被鎖定，監看時會讓開發伺服器當掉
    watch: { ignored: ['**/*.pdf', '**/*.docx', '**/*.xlsx', '**/*.png', '**/*.jpg'] }
  },
  build: {
    // 正式版不產生 sourcemap，瀏覽器裡看不到還原後的原始碼
    sourcemap: false,
    chunkSizeWarningLimit: 1500
  }
})
