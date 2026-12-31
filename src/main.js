import { createApp } from 'vue'
import ElementPlus from 'element-plus'
import zhTw from 'element-plus/es/locale/lang/zh-tw'
import 'element-plus/dist/index.css'
import * as Icons from '@element-plus/icons-vue'
import App from './App.vue'
import router from './router'
import { initAuth } from './lib/auth'
import '@fontsource/fira-sans/latin-400.css'
import '@fontsource/fira-sans/latin-500.css'
import '@fontsource/fira-sans/latin-600.css'
import '@fontsource/fira-code/latin-400.css'
import '@fontsource/fira-code/latin-500.css'
import '@fontsource/fira-code/latin-600.css'
import './styles.css'

initAuth().then(() => {
  const app = createApp(App)
  for (const [name, comp] of Object.entries(Icons)) app.component(name, comp)
  app.use(ElementPlus, { locale: zhTw })
  app.use(router)
  app.mount('#app')
})
