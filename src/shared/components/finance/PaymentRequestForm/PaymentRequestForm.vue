<script setup lang="ts" generic="Line extends PaymentRequestFeeLine">
import { computed, toRef, watch } from 'vue'
import { submitFormOnEnter, useFormSubmitValidation, type FormFieldErrors } from '../../../composable/useFormSubmitValidation'
import { financeDirectoryBankErrors } from '../../../mappings/financeDirectoryValidation'
import { manualFinancePayeeAccount } from '../../../mappings/financePayee'
import FinanceApplicationSummary from '../FinanceApplicationSummary/FinanceApplicationSummary.vue'
import type { FinanceApplicationInfo } from '../../../types/finance/FinanceApplicationInfo'
import FinanceRegistrationActions from '../FinanceRegistrationActions/FinanceRegistrationActions.vue'
import FinanceBankAccountPanel from '../FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import PaymentRequestFeeEditor from './PaymentRequestFeeEditor/PaymentRequestFeeEditor.vue'
import { usePaymentRequestForm } from '../../../composable/finance/usePaymentRequestForm'
import type { PaymentRequestFeeOptions, PaymentRequestFeeLine, PaymentRequestFormFields, PaymentRequestFieldPatch } from '../../../types/finance/PaymentRequestFormTypes'
import type { FinanceManualBankAccountInput } from '../../../types/finance/FinancePayee'
import type { CreateIncomeBankAccount, IncomeRegistrationBankFields } from '../../../types/finance/IncomeRegistrationFormTypes'

const props = withDefaults(defineProps<{
  applicationInfo?: FinanceApplicationInfo
  fields: PaymentRequestFormFields<Line>
  feeOptions?: PaymentRequestFeeOptions
  bankLabels?: { accountName: string; bankCard: string; bankName: string }
  bankMaxLengths?: { accountName?: number; bankName?: number }
  bankReadonly?: boolean
  saveBankAccountLabel?: string
  saveBankAccountLoading?: boolean
  createBankAccount?: CreateIncomeBankAccount
  bankAccountCreateUnavailableReason?: string
  bankAccountClassification?: boolean
  bankAccountCorporateOnly?: boolean
  bankAccountScope?: string
  accountManagementPath?: string
  remarkLabel?: string
  remarkPlaceholder?: string
  remarkMaxLength?: number
  addLabel?: string
  showAdd?: boolean
  busy?: boolean
  saveDisabled?: boolean
  submitDisabled?: boolean
  showSubmit?: boolean
  saveLabel?: string
  /** 门户按自身必填规则传入未完成项；不传则不显示底部提示。 */
  missingItems?: readonly string[]
  fieldErrors?: FormFieldErrors
}>(), {
  remarkLabel: '请款说明（选填）', remarkPlaceholder: '请填写请款用途及补充说明（选填）',
  addLabel: '＋ 新增款项明细', showAdd: true, showSubmit: true, saveLabel: '保存草稿',
  accountManagementPath: '/account-sets',
  bankLabels: () => ({ accountName: '收款账户户名', bankCard: '收款银行卡号', bankName: '收款开户银行' }),
  bankMaxLengths: () => ({ accountName: 300, bankName: 300 }),
})
const emit = defineEmits<{
  change: [patch: PaymentRequestFieldPatch]
  updateLine: [index: number, patch: Partial<Pick<Line, 'remark' | 'amount'>>]
  removeLine: [index: number]
  addLine: []
  bankInput: []
  saveBankAccount: [input: FinanceManualBankAccountInput]
  cancel: []
  save: []
  submit: []
}>()
const { updateField } = usePaymentRequestForm(toRef(props, 'fields'), patch => emit('change', patch))
const manualBankAccount = computed(() => manualFinancePayeeAccount(props.fields))
const bankFieldsReadonly = computed(() => props.bankReadonly || props.saveBankAccountLoading ||
  (!manualBankAccount.value && (!props.createBankAccount || !!props.fields.payeeAccountReferenceId)))
const canSaveBankAccount = computed(() => Boolean(props.saveBankAccountLabel && !props.bankReadonly && manualFinancePayeeAccount(props.fields)))
const bankAccountInput = computed(() => ({ accountName: props.fields.payeeAccountName.trim(), accountNumber: props.fields.payeeBankCard.trim(), bankName: props.fields.payeeBankName.trim() }))
const bankAccountTarget = computed(() => [props.fields.payeeType, props.fields.personalPayeeId, props.fields.payeeCounterpartyCategory, props.fields.payeeCounterpartyObjectId].join(':'))
function changeBank(patch: Partial<IncomeRegistrationBankFields>) {
  if (patch.accountName !== undefined) updateField('payeeAccountName', patch.accountName)
  if (patch.maskedAccountNumber !== undefined) updateField('payeeBankCard', patch.maskedAccountNumber)
  if (patch.bankName !== undefined) updateField('payeeBankName', patch.bankName)
  emit('bankInput')
}
const { formRoot: bankFieldsRoot, fieldErrors: bankFieldErrors, validate: validateBankAccount, reset: resetBankValidation } = useFormSubmitValidation(() => {
  const errors = financeDirectoryBankErrors(bankAccountInput.value)
  const fields: Record<string, string> = {}
  if (errors.accountName) fields.payeeAccountName = errors.accountName
  if (errors.accountNumber) fields.payeeBankCard = errors.accountNumber
  if (errors.bankName) fields.payeeBankName = errors.bankName
  return fields
})
watch([bankAccountTarget, canSaveBankAccount], resetBankValidation)
async function saveBankAccount() {
  if (!canSaveBankAccount.value || props.saveBankAccountLoading || props.busy) return
  const target = bankAccountTarget.value
  if (!await validateBankAccount() || !canSaveBankAccount.value || props.saveBankAccountLoading || props.busy || target !== bankAccountTarget.value) return
  emit('saveBankAccount', bankAccountInput.value)
}
</script>

<template>
  <div class="shared-payment-form" data-testid="shared-payment-request-form" @keydown.enter="submitFormOnEnter($event, () => emit('submit'), busy || saveBankAccountLoading || submitDisabled || !showSubmit)">
    <template v-if="applicationInfo || $slots.application"><div class="form-divider">01 申请信息</div>
    <div class="prototype-form-card prototype-application-card"><FinanceApplicationSummary v-if="applicationInfo" :info="applicationInfo" /><slot name="application" /></div></template>
    <slot name="before-payment" />
    <div class="prototype-form-card prototype-payment-info-card">
      <div class="form-divider">02 请款信息</div>
      <PaymentRequestFeeEditor :field-errors="fieldErrors" :lines="fields.feeLines" :fee-options="feeOptions" :show-add="showAdd" :add-label="addLabel"
        @update-line="(index, patch) => emit('updateLine', index, patch)" @remove="emit('removeLine', $event)" @add="emit('addLine')">
        <template v-if="$slots['fee-controls']" #controls><slot name="fee-controls" /></template>
        <template v-if="$slots['fee-before-remark']" #before-remark><slot name="fee-before-remark" /></template>
        <template v-if="$slots['fee-before-amount']" #before-amount><slot name="fee-before-amount" /></template>
        <template v-if="$slots['fee-amount']" #amount="{ row, index }"><slot name="fee-amount" :row="row" :index="index" /></template>
      </PaymentRequestFeeEditor>
      <el-form label-position="top" class="finance-fields finance-section prototype-fields two-columns payment-form-grid">
        <slot name="payment-fields" />
        <el-form-item :label="remarkLabel" class="full-row">
          <el-input :model-value="fields.businessRemark" type="textarea" :rows="3" :maxlength="remarkMaxLength" :placeholder="remarkPlaceholder" @update:model-value="updateField('businessRemark', $event)" />
        </el-form-item>
      </el-form>
      <slot name="after-fees" />
    </div>
    <div class="form-divider">03 收款账户信息</div>
    <div ref="bankFieldsRoot" class="prototype-form-card prototype-payee-card">
      <el-form label-position="top" class="finance-fields finance-section prototype-fields two-columns payment-form-grid">
        <FinanceBankAccountPanel role="RECEIPT" :management-path="accountManagementPath" :readonly="bankFieldsReadonly" :required="manualBankAccount && !bankFieldsReadonly" :busy="busy || saveBankAccountLoading"
          :fields="{ accountName: fields.payeeAccountName, maskedAccountNumber: fields.payeeBankCard, bankName: fields.payeeBankName }"
          :labels="{ accountName: bankLabels.accountName, maskedAccountNumber: bankLabels.bankCard, bankName: bankLabels.bankName }"
          :validation-keys="{ accountName: 'payeeAccountName', maskedAccountNumber: 'payeeBankCard', bankName: 'payeeBankName' }"
          :field-errors="{ accountName: bankFieldErrors.payeeAccountName || fieldErrors?.payeeAccountName || '', maskedAccountNumber: bankFieldErrors.payeeBankCard || fieldErrors?.payeeBankCard || '', bankName: bankFieldErrors.payeeBankName || fieldErrors?.payeeBankName || '' }"
          :max-lengths="bankMaxLengths" :placeholders="bankFieldsReadonly ? undefined : { maskedAccountNumber: '填写8至30位完整账号' }"
          :create="bankReadonly ? undefined : createBankAccount" :create-target="fields.payeeName" :create-scope="JSON.stringify([bankAccountScope, bankAccountTarget])"
          :create-unavailable-reason="bankAccountCreateUnavailableReason"
          :classification="bankAccountClassification" :corporate-only="bankAccountCorporateOnly" @change="changeBank">
        <slot name="payee-fields" />
        <el-form-item v-if="fields.payeeAccountAttribute === 'PRIVATE_RESERVE'" label="收款账户实际持有人" required :error="fieldErrors?.payeeAccountHolder" data-validation-field="payeeAccountHolder"><el-input :model-value="fields.payeeAccountHolder" aria-label="收款账户实际持有人" :readonly="bankFieldsReadonly" :disabled="bankFieldsReadonly" maxlength="300" @update:model-value="updateField('payeeAccountHolder', $event)" /></el-form-item>
          <template v-if="canSaveBankAccount && !createBankAccount && !bankAccountCreateUnavailableReason" #actions><el-button :loading="saveBankAccountLoading" :disabled="busy" @click="saveBankAccount">{{ saveBankAccountLabel }}</el-button></template>
        </FinanceBankAccountPanel>
      </el-form>
    </div>
    <slot name="attachments" />
    <slot name="before-actions" />
    <FinanceRegistrationActions :busy="busy || saveBankAccountLoading" :save-disabled="saveDisabled" :submit-disabled="submitDisabled" :show-submit="showSubmit" :save-label="saveLabel" submit-label="提交请款" :missing-items="missingItems" @cancel="emit('cancel')" @save="emit('save')" @submit="emit('submit')" />
  </div>
</template>

<style scoped lang="scss" src="./PaymentRequestForm.scss"></style>
