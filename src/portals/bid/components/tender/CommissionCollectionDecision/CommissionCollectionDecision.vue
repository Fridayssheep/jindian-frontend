<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import { computed, ref, watch } from 'vue'
import { useMutation, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { submitInternalNoCommissionCollection, reviewInternalNoCommissionCollection } from '../../../services/task/tenderTasks'
import type { NoCollectionSubmission } from '../../../services/task/tenderTaskTypes'
import { financeRequestError } from '../../../services/financeDispositionApi'
import { useFormSubmitValidation } from '../../../../../shared/composable/useFormSubmitValidation'
import './CommissionCollectionDecision.scss'

const props = withDefaults(defineProps<{ taskId: string; taskVersion: number; mode?: 'complete' | 'review'; modelValue?: boolean; allowedActions?: string[]; submissions?: NoCollectionSubmission[] }>(), { mode: 'complete', modelValue: true, allowedActions: () => [], submissions: () => [] })
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [] }>()
const client = useQueryClient()
const reason = ref(''), opinion = ref(''), error = ref(''), busy = ref(false)
const requestKey = ref(createUuid())
const current = computed(() => [...props.submissions].sort((a, b) => b.taskVersion - a.taskVersion)[0])
const pending = computed(() => props.submissions.find(row => row.decision === null))
const canSubmit = computed(() => props.allowedActions.includes('SUBMIT_NO_COLLECTION'))
const canReview = computed(() => props.allowedActions.includes('REVIEW_NO_COLLECTION') && Boolean(pending.value))
const returning = ref(false)
const { formRoot, fieldErrors, validate, reset } = useFormSubmitValidation((): Record<string, string> => {
  if (props.mode === 'review') return { opinion: returning.value && !opinion.value.trim() ? '请填写退回意见' : '' }
  return { reason: !props.modelValue && !reason.value.trim() ? '请填写不收取情况说明' : '' }
})
watch([() => props.taskId, internalAuthorizationKey], () => {
  reason.value = ''; opinion.value = ''; error.value = ''; requestKey.value = createUuid(); reset()
  emit('update:modelValue', true)
}, { immediate: true })
watch(() => current.value?.submissionId, () => {
  const row = current.value
  if (row) { reason.value = row.reason; emit('update:modelValue', row.decision === 'NO_COLLECTION_RETURNED' && !canSubmit.value) }
}, { immediate: true })
watch([canSubmit, () => current.value?.decision], ([allowed, decision]) => {
  if (!allowed && decision === 'NO_COLLECTION_RETURNED') emit('update:modelValue', true)
})
watch([reason, opinion], () => { requestKey.value = createUuid() })
const mutation = useMutation(async (input: { approved?: boolean; taskId: string; taskVersion: number; reason: string; key: string; submissionId?: string }) => {
  if (input.approved === undefined) return submitInternalNoCommissionCollection(input.taskId, input.taskVersion, input.reason, input.key)
  if (!input.submissionId) throw new Error('待审核说明已变化，请刷新任务')
  return reviewInternalNoCommissionCollection(input.taskId, input.submissionId, input.taskVersion, input.approved, input.reason, input.key)
}, { retry: false })
async function submit(approved?: boolean) {
  if (busy.value || (approved === undefined ? !canSubmit.value : !canReview.value)) return
  returning.value = approved === false
  if (!(await validate()) || busy.value) return
  const identity = internalAuthorizationKey(), taskId = props.taskId
  busy.value = true; error.value = ''
  try {
    await mutation.mutateAsync({ approved, taskId, taskVersion: props.taskVersion, reason: approved === undefined ? reason.value.trim() : opinion.value.trim(), key: requestKey.value, submissionId: pending.value?.submissionId })
    if (identity !== internalAuthorizationKey() || taskId !== props.taskId) return
    requestKey.value = createUuid()
    ElMessage.success(approved === undefined ? '不收取说明已提交审核' : approved ? '不收取说明审核通过' : '已退回补充')
    emit('saved')
    await Promise.all([client.invalidateQueries(['internal', 'tender']), client.invalidateQueries(['internal', 'task-flow']), client.invalidateQueries(['internal', 'finance'])])
  } catch (cause) {
    if (identity === internalAuthorizationKey() && taskId === props.taskId) error.value = financeRequestError(cause, '不收取说明办理失败，请重试或刷新任务')
  } finally { busy.value = false }
}
</script>

<template>
  <section ref="formRoot" class="commission-collection-decision" data-testid="commission-collection-decision">
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <template v-if="mode === 'complete'">
      <el-form label-position="top" :disabled="busy">
      <el-form-item label="委托金收取"><el-radio-group :model-value="modelValue" :disabled="busy || !canSubmit && current?.decision !== 'NO_COLLECTION_RETURNED'" aria-label="委托金收取" @update:model-value="emit('update:modelValue', Boolean($event))"><el-radio :value="true">收取</el-radio><el-radio :value="false" :disabled="!canSubmit">不收取</el-radio></el-radio-group></el-form-item>
        <template v-if="!modelValue">
          <p>未发生财务记录时，可提交不收取说明；经任务审核通过后完成，不产生收款流水。</p>
          <el-form-item label="不收取情况说明" required :error="fieldErrors.reason"><el-input v-model="reason" type="textarea" :rows="3" maxlength="1000" aria-label="不收取情况说明" :readonly="!canSubmit" /></el-form-item>
          <el-button v-if="canSubmit" type="primary" :loading="busy" @click="submit()">提交不收取说明</el-button>
          <p v-else-if="current?.decision === null">不收取说明待审核。</p>
          <p v-else-if="current?.decision === 'NO_COLLECTION_APPROVED'">不收取说明已审核通过。</p>
        </template>
      </el-form>
    </template>
    <template v-else-if="pending">
      <h3>审核不收取委托金</h3>
      <p>不收取情况说明：{{ pending.reason }}</p>
      <p>提交时间：{{ pending.occurredAt }}</p>
      <el-form label-position="top" :disabled="busy"><el-form-item label="审核意见" :error="fieldErrors.opinion"><el-input v-model="opinion" type="textarea" :rows="3" maxlength="1000" aria-label="不收取审核意见" placeholder="退回时必须填写原因" /></el-form-item></el-form>
      <div v-if="canReview" class="collection-review-actions button-group"><el-button type="primary" :loading="busy" @click="submit(true)">审核通过</el-button><el-button :disabled="busy" @click="submit(false)">退回补充</el-button></div>
    </template>
  </section>
</template>
