<script setup lang="ts">
import FinanceBankAccountPanel from '../../../../../../shared/components/finance/FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import type { CreateIncomeBankAccount, IncomeRegistrationBankFields } from '../../../../../../shared/types/finance/IncomeRegistrationFormTypes'
import type { FormFieldErrors } from '../../../../../../shared/composable/useFormSubmitValidation'

defineProps<{
  scope: string
  fields: IncomeRegistrationBankFields
  referenceId: string
  subjectName: string
  options: { accountReferenceId: string; accountName: string; bankName: string; maskedAccountNumber: string }[]
  loading: boolean
  disabled: boolean
  required: boolean
  referenceRequired: boolean
  referenceError: string
  external: boolean
  managementPath: string
  corporateOnly: boolean
  fieldErrors: FormFieldErrors
  error?: string
  create?: CreateIncomeBankAccount
  createUnavailableReason: string
  select: (id: string | number | undefined) => void
  change: (patch: Partial<IncomeRegistrationBankFields>) => void
}>()
</script>

<template>
  <FinanceBankAccountPanel :key="scope" class="full-row" role="PAYMENT" :fields="fields" :field-errors="fieldErrors"
    :readonly="disabled || (corporateOnly && !create)" :required="required && !referenceId" :create-scope="scope"
    :validation-keys="{accountName: 'paymentAccountName', maskedAccountNumber: 'paymentBankCard', bankName: 'paymentBankName'}"
    :create="create" :create-target="subjectName" :create-unavailable-reason="createUnavailableReason"
    :management-path="managementPath" :classification="!external" :corporate-only="corporateOnly" @change="change">
    <el-form-item :required="referenceRequired" :error="referenceError" data-validation-field="paymentAccountReferenceId">
      <template #label><span class="finance-account-field-label">{{ referenceRequired ? '付款账号' : '付款账号（选填）' }}<small class="finance-account-subject-hint">主体：{{ subjectName }}</small></span></template>
      <el-select :model-value="referenceId" clearable filterable :loading="loading" :disabled="disabled"
        :placeholder="disabled ? '请先确定付款主体' : '选择账号快捷填入下方信息'" @update:model-value="select">
        <el-option v-for="item in options" :key="item.accountReferenceId" :value="item.accountReferenceId"
          :label="`${item.accountName} · ${item.maskedAccountNumber} · ${item.bankName}`" />
      </el-select>
      <el-text v-if="corporateOnly" size="small">付款须使用受托品牌已入档的对公账户。</el-text>
      <el-text v-else-if="referenceRequired" size="small">提交请款时须选择本部门已入档的付款账户。</el-text>
      <el-text v-if="error" type="danger" size="small">{{ error }}</el-text>
    </el-form-item>
  </FinanceBankAccountPanel>
</template>
