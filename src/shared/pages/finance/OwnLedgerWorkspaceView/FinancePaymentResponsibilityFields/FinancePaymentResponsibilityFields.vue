<script setup lang="ts">
import type { FormFieldErrors } from '../../../../composable/useFormSubmitValidation'
import { statusLabel } from '../../../../labels/statusCatalog'
import type { FinanceExecutionRole } from '../../../../types/finance/FinanceModels'
import FinanceDelegationParties from '../../../../components/finance/FinanceDelegationParties/FinanceDelegationParties.vue'

type PaymentRole = Exclude<FinanceExecutionRole, 'OWN_RECEIPT'>
withDefaults(defineProps<{
  fieldErrors?: FormFieldErrors
  role: PaymentRole
  principalId: string
  agentId: string
  options: readonly { subjectId: string; subjectName: string }[]
  disabled?: boolean
  allowOwn?: boolean
  loading?: boolean
  error?: string
}>(), { disabled: false, allowOwn: true, loading: false, error: '' })
const emit = defineEmits<{
  'update:role': [value: PaymentRole]
  'update:principalId': [value: string]
  'update:agentId': [value: string]
}>()
</script>
<template>
  <el-form-item label="付款责任方式" required :error="fieldErrors?.paymentRole" data-validation-field="paymentRole">
    <el-select :model-value="role" aria-label="付款责任方式" :disabled="disabled" @update:model-value="emit('update:role', $event as PaymentRole)">
      <el-option v-for="value in (allowOwn ? ['OWN_PAYMENT', 'DELEGATED_PAYMENT', 'ENTRUSTED_PAYMENT'] : ['DELEGATED_PAYMENT', 'ENTRUSTED_PAYMENT'])" :key="value" :value="value" :label="statusLabel('finance.executionRole', value)" />
    </el-select>
  </el-form-item>
  <template v-if="role !== 'OWN_PAYMENT'">
    <FinanceDelegationParties :field-errors="fieldErrors" :principal-id="principalId" :agent-id="agentId" :options="options" :disabled="disabled || loading"
      @update:principal-id="emit('update:principalId', $event)" @update:agent-id="emit('update:agentId', $event)" />
    <p v-if="error" class="finance-payment-responsibility-error" role="alert">{{ error }}</p>
  </template>
</template>
<style scoped lang="scss" src="./FinancePaymentResponsibilityFields.scss"></style>
