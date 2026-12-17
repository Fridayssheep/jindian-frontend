<script setup lang="ts">
import { redirectToLogin } from '../../../../shared/bootstrap/loginUrl'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { hasInternalSession, internalIdentity, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { loginInternal, logoutInternal, refreshInternalSession } from '../../services/identityaccess/session'

const { sessionError: internalSessionError, busy } = storeToRefs(useSessionInteractionStore())
const dialog = ref(false), username = ref(''), password = ref('')

async function connect() {
  if (busy.value) return
  await refreshInternalSession()
  if (hasInternalSession.value) return
  if (internalSessionError.value) { ElMessage.error(internalSessionError.value); return }
  dialog.value = true
}

async function login() {
  if (busy.value) return
  try {
    await loginInternal(username.value.trim(), password.value)
    password.value = ''
    dialog.value = false
    ElMessage.success('已连接内部业务会话。委托列表与表单使用后端数据。')
  } catch (error) { ElMessage.error((error as Error).message) }
  finally { password.value = '' }
}

async function logout() {
  if (busy.value) return
  try {
    await logoutInternal()
    redirectToLogin()
  }
  catch (error) { ElMessage.error((error as Error).message) }
}
</script>

<template>
  <div v-if="internalIntegrationEnabled" class="internal-session-control">
    <template v-if="hasInternalSession">
      <span class="session-identity" :title="'后端会话：' + internalIdentity?.accountId">后端：{{ internalIdentity?.displayName }}</span>
      <el-button text :disabled="busy" @click="logout">退出联调</el-button>
      <el-tooltip content="委托新建、保存、提交、审核和详情使用后端接口；其他业务页面仍是原型演示。" placement="bottom">
        <el-tag size="small" type="success">委托联调</el-tag>
      </el-tooltip>
    </template>
    <template v-else>
      <el-button text type="primary" :disabled="busy" @click="connect">连接后端</el-button>
      <el-tooltip v-if="internalSessionError" :content="internalSessionError" placement="bottom">
        <el-tag size="small" type="danger">后端不可用</el-tag>
      </el-tooltip>
    </template>

    <el-dialog v-model="dialog" title="连接内部业务会话" width="420px" :close-on-click-modal="true">
      <p class="session-help">使用现有内部账号登录。密码只用于本次请求，不会保存在浏览器本地。</p>
      <el-form label-position="top" @submit.prevent="login">
        <el-form-item label="账号"><el-input v-model="username" autocomplete="username" @keyup.enter="login" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="password" type="password" show-password autocomplete="current-password" @keyup.enter="login" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="busy" :disabled="!username.trim() || !password" @click="login">登录</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss" src="./InternalSessionControl.scss"></style>
