<script setup lang="ts">
import ActionButton from '../../ActionButton/ActionButton.vue'
import { createFormRowKey, type FormFieldErrors } from '../../../composable/useFormSubmitValidation'
import { financeBankAccountIssue } from '../../../mappings/financeBankAccount'
import FinanceBankTransactionFields from './FinanceBankTransactionFields/FinanceBankTransactionFields.vue'
import type { FinanceBankTransactionDraft, FinanceConfirmationAccount, FinanceConfirmationBankLine, FinanceConfirmationEvidence } from '../../../types/finance/FinancePaymentConfirmation'

const props = withDefaults(defineProps<{
  confirmation: FinanceBankTransactionDraft
  lines: FinanceConfirmationBankLine[]
  firstEvidenceIds: string[]
  accounts: FinanceConfirmationAccount[]
  evidence: FinanceConfirmationEvidence[]
  subjectName: string
  requestedAmount: string
  transferTotal: string
  allowManualAccount?: boolean
  dateValueFormat?: string
  accountsLoading?: boolean
  accountsError?: string
  evidenceLoading?: boolean
  inlineUpload?: boolean
  kind?: 'PAYMENT' | 'INCOME'
  allowMultiple?: boolean
  expectedAmount?: number
  validationMessage?: string
  fieldErrors?: FormFieldErrors
}>(), { allowManualAccount: false, dateValueFormat: 'YYYY-MM-DDTHH:mm:ss', accountsLoading: false, accountsError: '', evidenceLoading: false, inlineUpload: false, kind: 'PAYMENT', allowMultiple: true, validationMessage: '' })
const rowKey = createFormRowKey()
const emit = defineEmits<{
  change: [patch: Partial<FinanceBankTransactionDraft>]
  changeLine: [index: number, patch: Partial<FinanceBankTransactionDraft>]
  selectAccount: [id: string]
  selectLineAccount: [index: number, id: string]
  manualAccount: []
  manualLineAccount: [index: number]
  updateFirstEvidence: [ids: string[]]
  updateLineEvidence: [index: number, ids: string[]]
  addLine: []
  removeLine: [index: number]
  retryAccounts: []
  removeEvidence: [id: string]
  replaceEvidence: [id: string]
}>()
</script>

<template>
  <section class="finance-payment-confirmation" data-testid="shared-payment-confirmation">
    <div v-if="accountsLoading" class="finance-confirmation-query-state" role="status"><p>正在读取当前单据可用账户…</p><el-skeleton :rows="3" animated /></div>
    <div v-else-if="accountsError || !accounts.length" class="finance-confirmation-query-state" role="alert">
      <strong>{{ accountsError ? '无法读取实际收付账户' : '当前单据暂无可用账户' }}</strong>
      <p>{{ accountsError || '请先维护本方有效银行账户，再重试。' }}</p>
      <el-button @click="emit('retryAccounts')">重新读取账户</el-button>
    </div>
    <div v-if="!accountsLoading && !accountsError && accounts.length && !accounts.some(account => !financeBankAccountIssue(account))" class="finance-confirmation-query-state" role="alert">
      <strong>当前单据暂无可用账户</strong>
      <p>账户已停用或资料待补齐，请维护后重新读取；下方仍可查看各账户不可用的原因。</p>
      <el-button @click="emit('retryAccounts')">重新读取账户</el-button>
    </div>
    <div v-show="!accountsLoading && !accountsError && accounts.length" class="finance-confirmation-content">
    <FinanceBankTransactionFields :line="confirmation" :evidence-ids="firstEvidenceIds" :accounts="accounts" :evidence="evidence" :subject-name="subjectName" first
      :field-errors="fieldErrors" field-prefix="bankTransactions.0" :kind="kind" :date-value-format="dateValueFormat" :allow-manual-account="allowManualAccount" :accounts-loading="accountsLoading" :evidence-loading="evidenceLoading" :inline-upload="inlineUpload"
      @change="emit('change', $event)" @select-account="emit('selectAccount', $event)" @manual-account="emit('manualAccount')" @update-evidence="emit('updateFirstEvidence', $event)"
      @remove-evidence="emit('removeEvidence', $event)" @replace-evidence="emit('replaceEvidence', $event)">
      <template v-if="$slots.upload" #upload><slot name="upload" /></template>
      <template v-if="$slots['empty-evidence']" #empty-evidence><slot name="empty-evidence" /></template>
    </FinanceBankTransactionFields>
    <el-card v-for="(line, index) in lines" :key="rowKey(line)" shadow="never" class="finance-confirmation-bank-line">
      <template #header><div class="finance-confirmation-line-header"><strong>银行流水 {{ index + 2 }}</strong><ActionButton type="danger" @click="emit('removeLine', index)">删除</ActionButton></div></template>
      <FinanceBankTransactionFields :line="line" :evidence-ids="line.evidenceAttachmentIds" :accounts="accounts" :evidence="evidence" :subject-name="subjectName"
        :field-errors="fieldErrors" :field-prefix="`bankTransactions.${index + 1}`" :kind="kind" :date-value-format="dateValueFormat" :allow-manual-account="allowManualAccount" :accounts-loading="accountsLoading" :evidence-loading="evidenceLoading"
        @change="emit('changeLine', index, $event)" @select-account="emit('selectLineAccount', index, $event)" @manual-account="emit('manualLineAccount', index)" @update-evidence="emit('updateLineEvidence', index, $event)" />
    </el-card>
    <div v-if="allowMultiple" class="finance-confirmation-line-footer"><span v-if="lines.length">实际{{ kind === 'INCOME' ? '到账' : '付款' }}合计：{{ transferTotal }} / 登记金额：{{ requestedAmount }}</span><ActionButton type="primary" @click="emit('addLine')">{{ lines.length ? '继续添加银行流水' : kind === 'INCOME' ? '分多笔到账' : '分多笔付款' }}</ActionButton></div>
    <el-form label-position="top"><el-form-item v-if="fieldErrors?.bankTransactionTotal" :error="fieldErrors.bankTransactionTotal" data-validation-field="bankTransactionTotal" tabindex="0"><span>请核对上方各笔实际收付金额。</span></el-form-item></el-form>
    <slot name="allocations" />
    <p v-if="validationMessage && fieldErrors === undefined && !allowManualAccount" class="finance-confirmation-issue" role="status">{{ validationMessage }}</p>
    </div>
  </section>
</template>
<style scoped lang="scss" src="./FinancePaymentConfirmation.scss"></style>
