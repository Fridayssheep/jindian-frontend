<script setup lang="ts">
import { computed } from 'vue'
import type { FormFieldErrors } from '../../../composable/useFormSubmitValidation'
import type { CreateIncomeBankAccount, IncomeRegistrationBankFields } from '../../../types/finance/IncomeRegistrationFormTypes'
import FinanceAccountManagementLink from './FinanceAccountManagementLink/FinanceAccountManagementLink.vue'
import FinanceBankAccountFields from '../FinanceBankAccountFields/FinanceBankAccountFields.vue'
import FinanceIncomeBankAccountCreate from './FinanceIncomeBankAccountCreate/FinanceIncomeBankAccountCreate.vue'

type Field = keyof IncomeRegistrationBankFields
const props = withDefaults(defineProps<{
  fields?: IncomeRegistrationBankFields
  role: 'PAYMENT' | 'RECEIPT'
  readonly?: boolean
  required?: boolean | Partial<Record<Field, boolean>>
  labels?: Partial<Record<Field, string>>
  placeholders?: Partial<Record<Field, string>>
  validationKeys?: Partial<Record<Field, string>>
  fieldErrors?: FormFieldErrors
  maxLengths?: Partial<Record<'accountName' | 'bankName', number>>
  create?: CreateIncomeBankAccount
  createUnavailableReason?: string
  createTarget?: string
  createLabel?: string
  createScope?: string
  classification?: boolean
  corporateOnly?: boolean
  busy?: boolean
  managementPath?: string
  managementLabel?: string
  managementNewTab?: boolean
}>(), { required: true, classification: true, createLabel: '保存到账户档案' })
const emit = defineEmits<{ change: [patch: Partial<IncomeRegistrationBankFields>] }>()
const prefix = computed(() => props.role === 'PAYMENT' ? '付款' : '收款')
const keys = computed(() => ({
  accountName: props.validationKeys?.accountName || 'accountName',
  bankCard: props.validationKeys?.maskedAccountNumber || 'maskedAccountNumber',
  bankName: props.validationKeys?.bankName || 'bankName',
}))
const errors = computed(() => ({
  [keys.value.accountName]: props.fieldErrors?.accountName || '',
  [keys.value.bankCard]: props.fieldErrors?.maskedAccountNumber || '',
  [keys.value.bankName]: props.fieldErrors?.bankName || '',
}))
</script>
<template>
  <div class="full-row finance-account-panel">
    <FinanceAccountManagementLink :to="managementPath" :label="managementLabel" :new-tab="managementNewTab" />
    <slot />
    <div v-if="fields" class="finance-account-bank-fields">
      <FinanceBankAccountFields :account-name="fields.accountName" :bank-card="fields.maskedAccountNumber" :bank-name="fields.bankName"
        :labels="{ accountName: labels?.accountName ?? prefix + '账户户名', bankCard: labels?.maskedAccountNumber ?? prefix + '银行卡号', bankName: labels?.bankName ?? prefix + '开户银行' }"
        :placeholders="{ ...placeholders, bankCard: placeholders?.maskedAccountNumber }"
        :required="typeof required === 'boolean' ? required : { ...required, bankCard: required.maskedAccountNumber }"
        :max-lengths="{ accountName: maxLengths?.accountName ?? 300, bankName: maxLengths?.bankName ?? 300 }"
        :field-errors="errors" :validation-keys="keys" :readonly="readonly || busy"
        @update:account-name="emit('change', { accountName: $event })"
        @update:bank-card="emit('change', { maskedAccountNumber: $event })"
        @update:bank-name="emit('change', { bankName: $event })" />
    </div>
    <FinanceIncomeBankAccountCreate v-if="(create && createTarget) || createUnavailableReason" :key="createScope || createTarget"
      :create="create" :target="createTarget" :unavailable-reason="createUnavailableReason"
      :label="createLabel" :classification="classification" :corporate-only="corporateOnly" :disabled="busy" :prefill="readonly ? undefined : fields" />
    <slot name="actions" />
  </div>
</template>
<style scoped lang="scss" src="../FinanceBankAccountFields/FinanceAccountLayout.scss"></style>
