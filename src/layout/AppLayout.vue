<template>
  <el-container class="layout">
    <!-- 手機版：側欄改成抽屜 -->
    <div v-if="isMobile && !collapsed" class="mask" @click="collapsed = true" />

    <el-aside :width="asideWidth" class="aside" :class="{ mobile: isMobile, hidden: isMobile && collapsed }">
      <div class="logo">
        <el-icon :size="22"><FirstAidKit /></el-icon>
        <span v-show="!collapsed || isMobile">患者管理系統</span>
      </div>
      <el-menu
        :default-active="route.path"
        :collapse="collapsed && !isMobile"
        background-color="#1e293b"
        text-color="#cbd5e1"
        active-text-color="#a5b4fc"
        router
        @select="isMobile && (collapsed = true)"
      >
        <el-menu-item index="/">
          <el-icon><DataAnalysis /></el-icon><template #title>首頁</template>
        </el-menu-item>
        <el-sub-menu index="patients-group">
          <template #title><el-icon><Document /></el-icon><span>患者管理</span></template>
          <el-menu-item index="/today"><el-icon><Calendar /></el-icon><template #title>門診患者管理</template></el-menu-item>
          <el-menu-item index="/patient-notes"><el-icon><Notebook /></el-icon><template #title>門診患者備註</template></el-menu-item>
        </el-sub-menu>
        <el-sub-menu index="meds-group">
          <template #title><el-icon><User /></el-icon><span>受試者管理</span></template>
          <el-menu-item index="/subjects"><el-icon><Collection /></el-icon><template #title>受試者名單</template></el-menu-item>
          <el-menu-item index="/patients"><el-icon><List /></el-icon><template #title>受試者用藥清單</template></el-menu-item>
        </el-sub-menu>
        <el-sub-menu index="analysis-group">
          <template #title><el-icon><FirstAidKit /></el-icon><span>受試者分析</span></template>
          <el-menu-item index="/med-analysis"><el-icon><Notebook /></el-icon><template #title>受試者藥物分析</template></el-menu-item>
          <el-menu-item index="/subject-analysis"><el-icon><DataBoard /></el-icon><template #title>受試者指標分析</template></el-menu-item>
          <el-menu-item index="/scale-analysis"><el-icon><Histogram /></el-icon><template #title>受試者量表分析</template></el-menu-item>
        </el-sub-menu>
        <el-menu-item index="/temp-files">
          <el-icon><FolderOpened /></el-icon><template #title>資料暫存區</template>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container class="main-wrap">
      <el-header class="header">
        <el-icon class="toggle" :size="20" @click="collapsed = !collapsed">
          <Expand v-if="collapsed" /><Fold v-else />
        </el-icon>
        <el-breadcrumb separator="/">
          <el-breadcrumb-item :to="{ path: '/' }">首頁</el-breadcrumb-item>
          <el-breadcrumb-item v-if="route.name !== 'dashboard'">{{ route.meta.title }}</el-breadcrumb-item>
        </el-breadcrumb>
        <div class="spacer" />
        <el-tag v-if="isDemo" type="warning" effect="plain" size="small">示範模式</el-tag>
        <!-- 外部系統：PTMS（另開新分頁） -->
        <a :href="PTMS_URL" target="_blank" rel="noopener noreferrer" class="ext-link" title="開啟 PTMS（新分頁）">
          <el-button type="primary" plain size="small" :icon="Monitor">
            <span class="ext-text">PTMS</span>
          </el-button>
        </a>
        <!-- 外部工具：量表計算機（另開新分頁） -->
        <a :href="PSQI_URL" target="_blank" rel="noopener noreferrer" class="ext-link" title="開啟量表計算機（新分頁）">
          <el-button type="primary" plain size="small" :icon="Link">
            <span class="ext-text">量表計算</span>
          </el-button>
        </a>
        <!-- 外部連結：實驗室網頁（另開新分頁） -->
        <a :href="LAB_URL" target="_blank" rel="noopener noreferrer" class="ext-link" title="開啟實驗室網頁（新分頁）">
          <el-button type="primary" plain size="small" :icon="House">
            <span class="ext-text">實驗室網頁</span>
          </el-button>
        </a>
        <el-dropdown @command="onCommand">
          <span class="user" :title="auth.user?.email">
            <el-avatar :size="30" :icon="UserFilled" />
            <span class="email">{{ displayName(auth.user) }}</span>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item disabled class="who">{{ auth.user?.email }}</el-dropdown-item>
              <el-dropdown-item command="rename" divided :icon="EditPen">更改名稱</el-dropdown-item>
              <el-dropdown-item v-if="isDemo" command="reset">清空所有資料</el-dropdown-item>
              <el-dropdown-item command="logout">登出</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </el-header>

      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { EditPen, House, Link, Monitor, UserFilled } from '@element-plus/icons-vue'

/** 右上角的外部工具連結 */
const PTMS_URL = 'https://cmuh.cims.tw/wiPtms/index.html'
const PSQI_URL = 'https://cmubh.github.io/PSQImath/'
const LAB_URL = 'https://cmubhwetlab.github.io/lab-web/'
import { auth, displayName, signOut, updateDisplayName } from '@/lib/auth'
import { isDemo } from '@/lib/supabase'
import { resetDemo } from '@/api/demo'
import { runPurge } from '@/lib/purge'
import { isOutdated } from '@/lib/version'

const route = useRoute()
const router = useRouter()

const isMobile = ref(false)
const collapsed = ref(false)
const asideWidth = computed(() => (isMobile.value ? '220px' : collapsed.value ? '64px' : '220px'))

function onResize() {
  const m = window.innerWidth < 768
  if (m !== isMobile.value) collapsed.value = m
  isMobile.value = m
}
// 自動清除（看診名單：週一、週四 18:00；資料暫存區：每天 18:00）：登入後馬上檢查一次，之後每分鐘檢查
// 先確認這個分頁是最新版：網站重新部署後，舊分頁不可以再用舊規則清除資料（曾因此把提前上傳的名單刪掉）
let purgeTimer
let outdatedNotified = false
async function tick() {
  if (await isOutdated()) {
    // 沒有開著的對話框（不會打斷編輯）或分頁在背景 → 直接重新載入成新版；否則提醒一次
    const busy = document.querySelector('.el-overlay:not([style*="display: none"])')
    if (document.visibilityState === 'hidden' || !busy) location.reload()
    else if (!outdatedNotified) {
      outdatedNotified = true
      ElNotification({ title: '網站已更新', message: '請存好正在編輯的資料後重新整理（F5）。', type: 'warning', duration: 0 })
    }
    return // 舊版不執行自動清除
  }
  runPurge()
}
onMounted(() => {
  onResize()
  window.addEventListener('resize', onResize)
  tick()
  purgeTimer = setInterval(tick, 60 * 1000)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  clearInterval(purgeTimer)
})

async function onCommand(cmd) {
  if (cmd === 'rename') {
    let value
    try {
      ;({ value } = await ElMessageBox.prompt('右上角會顯示這個名稱（留空 = 顯示信箱）', '更改名稱', {
        inputValue: auth.user?.user_metadata?.display_name || '',
        inputPlaceholder: '例如：王小明',
        inputValidator: (v) => String(v || '').trim().length <= 20 || '名稱最多 20 個字',
        confirmButtonText: '儲存',
        cancelButtonText: '取消'
      }))
    } catch { return }
    try {
      await updateDisplayName(value)
      ElMessage.success(String(value || '').trim() ? '名稱已更新' : '已改回顯示信箱')
    } catch (e) {
      ElMessage.error('更改失敗：' + e.message)
    }
  } else if (cmd === 'logout') {
    await signOut()
    router.push('/login')
  } else if (cmd === 'reset') {
    try {
      await ElMessageBox.confirm('這個瀏覽器裡的所有名單、患者、受試者資料和原始 PDF 都會被刪除，無法復原。確定嗎？', '清空所有資料', { type: 'warning' })
    } catch { return }
    await resetDemo()
    location.reload()
  }
}
</script>

<style scoped>
.layout { height: 100%; }
.aside {
  background: var(--sidebar-bg);
  transition: width 0.2s;
  overflow-x: hidden;
}
.aside.mobile {
  position: fixed;
  z-index: 20;
  top: 0;
  bottom: 0;
  left: 0;
  transition: transform 0.2s;
}
.aside.hidden { transform: translateX(-100%); }
.mask { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 15; }
.aside .el-menu { border-right: none; }
.logo {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #fff;
  font-weight: 600;
  font-size: 17px;
  white-space: nowrap;
}
.main-wrap { min-width: 0; }
.header {
  display: flex;
  align-items: center;
  gap: 14px;
  background: #fff;
  border-bottom: 1px solid #e6e6e6;
  height: 56px;
}
.toggle { cursor: pointer; }
.spacer { flex: 1; }
.user { display: flex; align-items: center; gap: 8px; cursor: pointer; outline: none; }
.main { padding: 16px; }
.ext-link { text-decoration: none; display: inline-flex; }
/* 側欄：目前頁面加淺靛藍底與左側色條 */
.aside :deep(.el-menu-item.is-active) { background: rgba(99, 102, 241, 0.18); box-shadow: inset 3px 0 0 #818cf8; }
@media (max-width: 768px) {
  .email { display: none; }
  .main { padding: 12px 8px; }
  .ext-text { display: none; } /* 手機只顯示圖示 */
}
</style>
