import { createRouter, createWebHashHistory } from 'vue-router'
import { auth } from '@/lib/auth'
import AppLayout from '@/layout/AppLayout.vue'

// 使用 hash 路由（網址帶 #），放在任何靜態託管平台都不需要額外設定重新導向
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/login', name: 'login', component: () => import('@/views/Login.vue'), meta: { public: true } },
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', name: 'dashboard', component: () => import('@/views/Dashboard.vue'), meta: { title: '首頁' } },
        { path: 'today', name: 'today', component: () => import('@/views/TodayPatients.vue'), meta: { title: '門診患者管理', desc: '依日期與時段檢視門診名單，記錄報到與看診狀態。' } },
        { path: 'patient-notes', name: 'patient-notes', component: () => import('@/views/PatientNotes.vue'), meta: { title: '門診患者備註', desc: '門診患者的固定註記，會自動帶入「門診患者管理」同名患者的備註欄。' } },
        { path: 'patients', name: 'patients', component: () => import('@/views/PatientMeds.vue'), meta: { title: '受試者用藥清單', desc: '各組受試者的用藥紀錄，可匯入或下載 Excel；用藥分析見「受試者藥物分析」。' } },
        { path: 'med-analysis', name: 'med-analysis', component: () => import('@/views/MedAnalysis.vue'), meta: { title: '受試者藥物分析' } },
        { path: 'temp-files', name: 'temp-files', component: () => import('@/views/TempFiles.vue'), meta: { title: '資料暫存區' } },
        { path: 'subjects', name: 'subjects', component: () => import('@/views/Subjects.vue'), meta: { title: '受試者名單', desc: '各組受試者的基本資料、註記與報告連結。' } },
        { path: 'subject-analysis', name: 'subject-analysis', component: () => import('@/views/SubjectAnalysis.vue'), meta: { title: '受試者指標分析' } },
        { path: 'scale-analysis', name: 'scale-analysis', component: () => import('@/views/ScaleAnalysis.vue'), meta: { title: '受試者量表分析' } }
      ]
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

router.beforeEach((to) => {
  if (!to.meta.public && !auth.user) return { name: 'login', query: { redirect: to.fullPath } }
  if (to.name === 'login' && auth.user) return { name: 'dashboard' }
})

export default router
