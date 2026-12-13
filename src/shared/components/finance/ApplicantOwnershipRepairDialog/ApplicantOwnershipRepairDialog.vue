<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FinanceApplicantRepairCandidate } from '../../../types/finance/FinanceApplicantRepair'
import './ApplicantOwnershipRepairDialog.scss'

const props = defineProps<{
  modelValue: boolean
  recordNumber: string
  candidates: FinanceApplicantRepairCandidate[]
  loading?: boolean
  saving?: boolean
  error?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [value: { applicantAccountId: string; reason: string }]
}>()
const applicantAccountId = ref('')
const reason = ref('')
const canSubmit = computed(() => applicantAccountId.value.length > 0 && reason.value.trim().length > 0 && !props.saving)

watch(() => props.modelValue, (open) => {
  if (open) {
    applicantAccountId.value = ''
    reason.value = ''
  }
})

function candidateLabel(candidate: FinanceApplicantRepairCandidate): string {
  const name = candidate.displayName?.trim() || '姓名未记录'
  return `${name}（${candidate.username}）`
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="修复申请人归属"
    width="560px"
    :close-on-click-modal="true"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="applicant-ownership-repair">
      <div class="applicant-ownership-repair-record">{{ recordNumber }}</div>
      <el-form label-position="top">
        <el-form-item label="申请人账号" required>
          <el-select v-model="applicantAccountId" filterable placeholder="选择本方有效业务账号" :loading="loading">
            <el-option v-for="candidate in candidates" :key="candidate.accountId" :label="candidateLabel(candidate)" :value="candidate.accountId" />
          </el-select>
        </el-form-item>
        <el-form-item label="修复原因" required>
          <el-input v-model="reason" type="textarea" :rows="4" maxlength="500" show-word-limit placeholder="填写归属修复原因" />
        </el-form-item>
      </el-form>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <el-empty v-else-if="!loading && candidates.length === 0" description="本方暂无可选的有效业务账号" :image-size="72" />
    </div>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :disabled="!canSubmit || candidates.length === 0" :loading="saving" @click="emit('submit', { applicantAccountId, reason: reason.trim() })">确认修复</el-button>
    </template>
  </el-dialog>
</template>
