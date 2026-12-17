<script setup lang="ts">
import { computed } from 'vue'
import type { FormFieldErrors } from '../../../../../../shared/composable/useFormSubmitValidation'
import type { EntrustmentChoice } from '../../../../../../shared/mappings/FinanceEntrustmentStatus/index'

type Participant = {
  role: string
  counterpartyKind: string | null
  counterpartyId: string | null
  financeSubjectId: string | null
  nameSnapshot: string
  resolutionStatus: string
}

const props = defineProps<{
  fieldErrors?: FormFieldErrors
  entrusted: EntrustmentChoice
  participants: Participant[]
  departmentSubjectId: string
  departmentSubjectName: string
  trustorChoice: 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null
  trusteeChoice: 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null
  trusteeBrand?: { id: string; name: string }
  trusteeBrandOptions: { id: string; name: string }[]
  trusteeBrandsLoading: boolean
  trusteeBrandsError: boolean
  relationshipError: string
  editable: boolean
}>()

const emit = defineEmits<{
  (event: 'update:trustorChoice', value: 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null): void
  (event: 'update:trusteeSubject', value: string): void
}>()

function updateTrustorChoice(value: string | number | undefined) {
  emit('update:trustorChoice', value === 'CURRENT_SUBJECT' || value === 'BOUND_AGENT' ? value : null)
}

function updateTrusteeChoice(value: string | number | undefined) {
  if (typeof value === 'string') emit('update:trusteeSubject', value)
}

function participant(role: string) {
  return props.participants.find(row => row.role === role
    && row.resolutionStatus === 'RESOLVED'
    && Boolean(row.counterpartyId)
    && Boolean(row.financeSubjectId))
}

const customer = computed(() => participant('CUSTOMER'))
const agent = computed(() => participant('AGENT'))
const chosenTrustee = computed(() => props.trusteeChoice === 'CURRENT_SUBJECT'
  ? { id: props.departmentSubjectId, name: props.departmentSubjectName }
  : props.trusteeChoice === 'BOUND_AGENT' ? props.trusteeBrand : undefined)
const visibleTrusteeBrands = computed(() => {
  const saved = props.trusteeBrand
  return saved && !props.trusteeBrandOptions.some(option => option.id === saved.id)
    ? [saved, ...props.trusteeBrandOptions] : props.trusteeBrandOptions
})
const readinessError = computed(() => {
  if (props.relationshipError) return props.relationshipError
  if (!props.departmentSubjectId || !props.departmentSubjectName) return '当前部门核算主体尚未加载，请稍后重试。'
  if (!customer.value) return '案卷客户尚未绑定有效财务主体，请先补齐案卷财务参与方。'
  return ''
})
</script>

<template>
  <section class="full-row finance-registration-relationship-editor">
    <div v-if="entrusted" class="finance-registration-relationship-editor__parties">
      <el-form-item label="委托方" :error="fieldErrors?.registrationTrustorChoice" data-validation-field="registrationTrustorChoice" required>
        <el-select :model-value="trustorChoice || ''" :disabled="!editable" @update:model-value="updateTrustorChoice">
          <el-option :label="departmentSubjectName || '本部核算主体待确认'" value="CURRENT_SUBJECT" :disabled="!departmentSubjectId || trusteeChoice === 'CURRENT_SUBJECT'" />
          <el-option :label="agent?.nameSnapshot || '案卷承揽方／品牌公司'" value="BOUND_AGENT" :disabled="trusteeChoice === 'BOUND_AGENT' || !agent" />
        </el-select>
      </el-form-item>
      <el-form-item label="受托方" :error="fieldErrors?.registrationTrusteeChoice" data-validation-field="registrationTrusteeChoice" required>
        <el-select :model-value="chosenTrustee?.id || ''" :disabled="!editable" :loading="trusteeBrandsLoading"
          filterable placeholder="请选择受托方" @update:model-value="updateTrusteeChoice">
          <el-option :label="departmentSubjectName || '本部核算主体待确认'" :value="departmentSubjectId" :disabled="!departmentSubjectId || trustorChoice === 'CURRENT_SUBJECT'" />
          <el-option v-for="brand in visibleTrusteeBrands" :key="brand.id" :label="brand.name" :value="brand.id"
            :disabled="trustorChoice === 'BOUND_AGENT'" />
        </el-select>
        <small v-if="editable && trusteeBrandsError">受托品牌读取失败，请刷新后重试。</small>
      </el-form-item>
    </div>
    <el-alert v-if="readinessError" type="error" :closable="false" :title="readinessError" />
    <slot />
  </section>
</template>

<style lang="scss" src="./FinanceRegistrationRelationshipEditor.scss"></style>
