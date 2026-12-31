<template>
  <div class="login-page">
    <el-card class="login-card" shadow="never">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">患</span>
        <div>
          <h1>患者管理系統</h1>
          <p>請以實驗室帳號登入</p>
        </div>
      </div>
      <el-alert v-if="isDemo" type="warning" :closable="false" show-icon class="tip"
        title="示範模式：尚未設定 Supabase，輸入任意帳密即可登入，資料只存在這個瀏覽器。" />
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="submit">
        <el-form-item label="電子郵件" prop="email">
          <el-input v-model="form.email" autocomplete="username" placeholder="you@example.com" />
        </el-form-item>
        <el-form-item label="密碼" prop="password">
          <el-input ref="passwordRef" v-model="form.password" type="password" show-password autocomplete="current-password" />
        </el-form-item>
        <div class="options">
          <el-checkbox v-model="form.remember">記住帳號</el-checkbox>
          <el-tooltip content="關掉瀏覽器後仍維持登入。公用電腦請不要勾選，關掉瀏覽器就會自動登出。" placement="top">
            <el-checkbox v-model="form.stay">保持登入</el-checkbox>
          </el-tooltip>
        </div>
        <p v-if="!form.stay" class="hint">關掉瀏覽器後會自動登出</p>
        <el-button type="primary" native-type="submit" :loading="loading" class="full">登入</el-button>
      </el-form>
    </el-card>
  </div>
</template>

<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { signIn } from '@/lib/auth'
import { isDemo } from '@/lib/supabase'
import { rememberedEmail, setRememberedEmail, setStaySignedIn, staySignedIn } from '@/lib/authStorage'

const router = useRouter()
const route = useRoute()
const formRef = ref()
const passwordRef = ref()
const loading = ref(false)
const saved = rememberedEmail()
const form = reactive({
  email: saved || (isDemo ? 'demo@example.com' : ''),
  password: isDemo ? 'demo' : '',
  remember: !!saved, // 上次有勾「記住帳號」才預設勾選
  stay: staySignedIn()
})

// 已記住帳號時，直接把游標放在密碼欄
onMounted(() => { if (saved) nextTick(() => passwordRef.value?.focus()) })
const rules = {
  email: [{ required: true, message: '請輸入電子郵件', trigger: 'blur' }],
  password: [{ required: true, message: '請輸入密碼', trigger: 'blur' }]
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  loading.value = true
  try {
    setStaySignedIn(form.stay) // 要在登入前設定，登入狀態才會存到對的地方
    await signIn(form.email.trim(), form.password)
    setRememberedEmail(form.remember ? form.email.trim() : '')
    router.replace(route.query.redirect || '/')
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--c-bg);
  padding: 16px;
}
.login-card { width: 100%; max-width: 380px; border-color: var(--c-border); }
.login-card :deep(.el-card__body) { padding: 28px 28px 24px; }
.brand { display: flex; align-items: center; gap: 12px; margin-bottom: 22px; }
.brand-mark { flex: none; width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; background: var(--c-accent); color: #fff; font-weight: 600; font-size: 17px; }
.brand h1 { margin: 0; font-size: 19px; font-weight: 600; line-height: 1.35; }
.brand p { margin: 0; font-size: 13px; color: var(--c-text-light); }
.tip { margin-bottom: 16px; }
.full { width: 100%; margin-top: 8px; }
.options { display: flex; justify-content: space-between; margin: -4px 0 4px; }
.hint { margin: 0 0 4px; font-size: 12px; color: var(--c-text-light); }
</style>
