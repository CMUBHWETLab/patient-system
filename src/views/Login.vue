<template>
  <div class="login-page">
    <el-card class="login-card" shadow="always">
      <h2>患者管理系統</h2>
      <el-alert v-if="isDemo" type="warning" :closable="false" show-icon class="tip"
        title="示範模式：尚未設定 Supabase，輸入任意帳密即可登入，資料只存在這個瀏覽器。" />
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="submit">
        <el-form-item label="電子郵件" prop="email">
          <el-input v-model="form.email" autocomplete="username" placeholder="you@example.com" />
        </el-form-item>
        <el-form-item label="密碼" prop="password">
          <el-input v-model="form.password" type="password" show-password autocomplete="current-password" />
        </el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading" class="full">登入</el-button>
      </el-form>
    </el-card>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { signIn } from '@/lib/auth'
import { isDemo } from '@/lib/supabase'

const router = useRouter()
const route = useRoute()
const formRef = ref()
const loading = ref(false)
const form = reactive({ email: isDemo ? 'demo@example.com' : '', password: isDemo ? 'demo' : '' })
const rules = {
  email: [{ required: true, message: '請輸入電子郵件', trigger: 'blur' }],
  password: [{ required: true, message: '請輸入密碼', trigger: 'blur' }]
}

async function submit() {
  if (!(await formRef.value.validate().catch(() => false))) return
  loading.value = true
  try {
    await signIn(form.email, form.password)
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
  background: linear-gradient(135deg, #304156, #1f2d3d);
  padding: 16px;
}
.login-card { width: 100%; max-width: 380px; }
h2 { text-align: center; margin: 4px 0 20px; }
.tip { margin-bottom: 16px; }
.full { width: 100%; margin-top: 8px; }
</style>
