<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

const props = defineProps<{
  modelValue: boolean
  submitPassword: (payload: ChangePasswordInput) => Promise<void>
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const form = reactive<ChangePasswordInput>({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})
const submitting = ref(false)
const errorMessage = ref('')

function resetForm(): void {
  form.currentPassword = ''
  form.newPassword = ''
  form.confirmPassword = ''
  errorMessage.value = ''
}

watch(() => props.modelValue, () => {
  resetForm()
})

function close(): void {
  if (submitting.value) return
  resetForm()
  emit('update:modelValue', false)
}

function handleVisibleChange(visible: boolean): void {
  if (!visible) close()
}

function validate(): string {
  if (!form.currentPassword) return '请输入原密码。'
  if (!form.newPassword.trim() || form.newPassword.length < 6 || new TextEncoder().encode(form.newPassword).length > 72) {
    return '新密码至少 6 位，不能全为空白，且不能超过 72 字节。'
  }
  if (!form.confirmPassword) return '请再次输入新密码。'
  if (form.confirmPassword !== form.newPassword) return '两次输入的新密码不一致。'
  if (form.newPassword === form.currentPassword) return '新密码不能与原密码相同。'
  return ''
}

async function submit(): Promise<void> {
  if (submitting.value) return
  const validationError = validate()
  if (validationError) {
    errorMessage.value = validationError
    return
  }
  submitting.value = true
  errorMessage.value = ''
  try {
    await props.submitPassword({
      currentPassword: form.currentPassword,
      newPassword: form.newPassword,
      confirmPassword: form.confirmPassword,
    })
    resetForm()
    emit('update:modelValue', false)
    ElMessage.success('密码修改成功')
  } catch (error) {
    errorMessage.value = error instanceof Error && error.message.trim()
      ? error.message.trim()
      : '修改密码失败，请稍后重试。'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-if="modelValue"
    :model-value="modelValue"
    title="修改密码"
    class="change-password-dialog"
    width="420px"
    :style="{ maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box' }"
    append-to-body
    destroy-on-close
    :close-on-click-modal="!submitting"
    :close-on-press-escape="!submitting"
    :show-close="!submitting"
    @update:model-value="handleVisibleChange"
  >
    <el-form label-position="top" class="change-password-dialog__form" @submit.prevent="submit">
      <el-alert
        v-if="errorMessage"
        class="change-password-dialog__alert"
        type="error"
        :title="errorMessage"
        :closable="false"
        show-icon
      />
      <el-form-item label="原密码" for="change-password-current" required>
        <el-input
          id="change-password-current"
          v-model="form.currentPassword"
          type="password"
          show-password
          autocomplete="current-password"
          placeholder="请输入原密码"
          :disabled="submitting"
        />
      </el-form-item>
      <el-form-item label="新密码" for="change-password-new" required>
        <el-input
          id="change-password-new"
          v-model="form.newPassword"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="请输入至少 6 位新密码"
          :disabled="submitting"
        />
      </el-form-item>
      <el-form-item label="确认新密码" for="change-password-confirm" required>
        <el-input
          id="change-password-confirm"
          v-model="form.confirmPassword"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="请再次输入新密码"
          :disabled="submitting"
          @keyup.enter="submit"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="button-group change-password-dialog__footer">
        <el-button :disabled="submitting" @click="close">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">确认修改</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./ChangePasswordDialog.scss"></style>
