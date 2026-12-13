<script setup lang="ts">
import ActionButton from '../../../../components/ActionButton/ActionButton.vue'
import OwnLedgerPaymentAccount from '../OwnLedgerPaymentAccount/OwnLedgerPaymentAccount.vue'
import FinanceSubjectFields from '../../../../components/finance/FinanceSubjectFields/FinanceSubjectFields.vue'
import { financeBankAccountIssue, financeBankAccountTypeLabel } from '../../../../mappings/financeBankAccount'
import { computed, ref } from 'vue'
import FinancePaymentResponsibilityFields from '../FinancePaymentResponsibilityFields/FinancePaymentResponsibilityFields.vue'
import FinanceRegistrationAttachments from '../../../../components/finance/FinanceRegistrationAttachments/FinanceRegistrationAttachments.vue'
import PaymentRequestForm from '../../../../components/finance/PaymentRequestForm/PaymentRequestForm.vue'
import FinancePayeeSelector from '../../../../components/finance/FinancePayeeSelector/FinancePayeeSelector.vue'
import type { PaymentRequestFieldPatch } from '../../../../types/finance/PaymentRequestFormTypes'
import IncomeRegistrationForm from '../../../../components/finance/IncomeRegistrationForm/IncomeRegistrationForm.vue'
import './OwnLedgerRegistrationForm.scss'
import type { BrandFinanceDraft, BrandFinanceRegistrationInput as RegistrationInput } from '../../../../types/finance/OwnLedgerRegistrationTypes'
import type { FinancePayeeSelectionKey } from '../../../../types/finance/FinancePayee'
import { financePayeeAccountSaveLabel, maskFinanceAccountNumber } from '../../../../mappings/financePayee'
import { useBrandFinanceRegistrationForm, type BrandFinanceRegistrationFormProps } from '../../../../composable/finance/useOwnLedgerRegistrationForm'
import type { CreateIncomeBankAccount } from '../../../../types/finance/IncomeRegistrationFormTypes'
import type { FinanceAttachmentDisplayRow } from '../../../../types/finance/FinanceDocumentEvidence'
const props = defineProps<BrandFinanceRegistrationFormProps & {
  pendingProjectName?: string
  createOwnAccount?: CreateIncomeBankAccount
  accountCreateScope?: string
  uploadedAttachments?: FinanceAttachmentDisplayRow[]
}>()
function accountUsable(account: BrandFinanceRegistrationFormProps['accounts'][number]) {
  return !financeBankAccountIssue(account)
}
function accountLabel(account: BrandFinanceRegistrationFormProps['accounts'][number]) {
  return `${account.accountName} · ${account.bankName} · ${maskFinanceAccountNumber(account.maskedAccountNumber)} · ${financeBankAccountTypeLabel(account)}${accountUsable(account) ? '' : '（账户资料待补齐，请在账套管理维护）'}`
}
const emit = defineEmits<{
  save: [input: RegistrationInput]
  submit: [input: RegistrationInput]
  cancel: []
  clearPendingPrimary: [input: BrandFinanceDraft]
  createCustomer: [name: string]
  payeeChange: [selection: FinancePayeeSelectionKey]
  createPayee: [input: { personId?: string; displayName: string }]
  createPayeeAccount: [input: { accountName: string; bankName: string; accountNumber: string }]
  removeAttachment: [id: string]
  replaceAttachment: [id: string]
}>()
const {
  financeSubjects,
  captureDraft,
  markManual,
  invoiceMode,
  paymentRole,
  principalId,
  agentId,
  delegatedPayment,
  changePaymentRole,
  localError,
  applicationDate,
  counterpartyCategory,
  counterpartyObjectId,
  counterpartyOptions,
  showNewCustomer,
  newCustomerName,
  addCustomer,
  remitterName,
  accountReferenceId,
  amount,
  interestAmount,
  principal,
  incomeRemark,
  files,
  selectFiles,
  paymentFields,
  applicantPayees,
  paymentRemark,
  feeLines,
  removeLine,
  addLine,
  total,
  canSave,
  save,
  formRoot,
  fieldErrors,
  submit,
  changePayeeType,
  pickPayee,
  pickAccount,
  clearPayeeAccount,
  clearPayeeObject,
  pickUnitObject,
  createPayee,
  createPayeeAccount,
} = useBrandFinanceRegistrationForm(props, emit)
const applicationInfo = computed(() => ({
  applicationDate: props.kind === 'PAYMENT' ? applicationDate.value : String(props.record?.details?.applicationDate || '保存时系统记录').slice(0, 10),
  applicantName: props.applicantName || '姓名未记录',
  organizationLabel: '品牌主体',
  organizationName: props.subjectName || '—',
  registrationNumber: props.record?.id,
  registrationNumberLabel: props.kind === 'PAYMENT' ? '请款登记编号' : '收款登记编号',
}))
const delegationParties = computed(() => (props.delegationOptions || []).map(option => ({ subjectId: option.subjectId, subjectName: option.name })))
const paymentAccount = computed(() => props.accounts.find(account => account.accountReferenceId === accountReferenceId.value))
const dailyExpense = ref(false)
function setDailyExpense(value: boolean | string | number) {
  dailyExpense.value = value === true
  if (dailyExpense.value && props.pendingProjectName) emit('clearPendingPrimary', captureDraft())
}
const taskBindingDisabledReason = computed(() => props.loading ? '正在办理，请稍后再调整任务关联。'
  : props.kind === 'PAYMENT' && dailyExpense.value ? '部门日常费用不关联项目任务。'
  : props.kind === 'PAYMENT' && feeLines.value.length > 1 ? '一笔任务来源登记只能关联一个二级任务。请先自行整理为一条费用明细，系统不会合并或删除已填写的内容。' : '')
const incomeFields = computed(() => ({ remitterName: remitterName.value, amount: amount.value, interestAmount: interestAmount.value, remark: incomeRemark.value }))
function updateIncomeFields(patch: import('../../../../types/finance/IncomeRegistrationFormTypes').IncomeRegistrationFieldPatch) {
  if (patch.remitterName !== undefined) { remitterName.value = patch.remitterName; markManual('remitter') }
  if (patch.amount !== undefined) { amount.value = patch.amount ?? 0; markManual('amount') }
  if (patch.interestAmount !== undefined) { interestAmount.value = patch.interestAmount ?? 0; markManual('interest') }
  if (patch.remark !== undefined) incomeRemark.value = patch.remark
}
function updatePaymentFields(patch: PaymentRequestFieldPatch) {
  if (Object.keys(patch).some(field => field !== 'businessRemark')) markManual('recipient')
  Object.assign(paymentFields, patch)
}
function selectOwnAccount(value: string | undefined) {
  accountReferenceId.value = value || ''
  markManual('account')
}
function changeSubjects(patch: Partial<typeof financeSubjects.selection>) {
  Object.assign(financeSubjects.selection, patch)
  markManual('subjects')
}
const addOwnAccount: CreateIncomeBankAccount = async input => {
  const saved = await props.createOwnAccount?.(input)
  if (saved) selectOwnAccount(saved)
}
</script>

<template>
  <section ref="formRoot" class="brand-registration-page">
    <el-alert v-if="localError" :title="localError" type="error" show-icon :closable="false" />

    <PaymentRequestForm :application-info="applicationInfo" v-if="kind === 'PAYMENT'" :fields="paymentFields"
  remark-label="请款说明" remark-placeholder="填写请款用途及补充说明" :remark-max-length="2000"
  :bank-labels="{ accountName: '收款账户户名', bankCard: '收款账号', bankName: '开户银行' }"
  :bank-max-lengths="{ accountName: 300, bankName: 200 }"
  :fee-options="{ indexWidth: 58, remarkMinWidth: 150, amountWidth: 175, remarkPlaceholder: '填写费用内容和用途', remarkMaxLength: 2000, removeDisabled: feeLines.length <= 1, removeLabel: '移除明细', removeTone: 'primary' }"
  :busy="loading" :save-disabled="!canSave" :field-errors="fieldErrors"
  :save-label="mode === 'EDIT' ? '保存修改' : '保存草稿'" :show-submit="mode === 'CREATE' || !!record?.allowedActions.includes('SUBMIT')"
  :bank-readonly="loading"
  :save-bank-account-label="financePayeeAccountSaveLabel(paymentFields, canMaintainBankAccounts, canMaintainUnitBankAccounts)"
  :save-bank-account-loading="payeeActionBusy" @save-bank-account="createPayeeAccount"
  @change="updatePaymentFields" @update-line="(index, patch) => { Object.assign(feeLines[index]!, patch); if (patch.amount !== undefined) markManual('amount') }"
  @remove-line="removeLine" @add-line="addLine" @cancel="emit('cancel')" @save="save" @submit="submit">

  <template v-if="mode === 'CREATE'" #fee-controls>
    <el-form label-position="top">
      <el-form-item label="费用归属">
        <el-switch :model-value="dailyExpense" active-text="部门日常费用（不关联项目）" aria-label="部门日常费用（不关联项目）" :disabled="loading" @update:model-value="setDailyExpense" />
      </el-form-item>
    </el-form>
  </template>
  <template #payment-fields>
    <el-form-item label="是否委托" required class="full-row">
      <el-radio-group :model-value="paymentRole !== 'OWN_PAYMENT'" :disabled="loading" @update:model-value="changePaymentRole($event ? 'DELEGATED_PAYMENT' : 'OWN_PAYMENT')">
        <el-radio :value="true">是</el-radio><el-radio :value="false">否</el-radio>
      </el-radio-group>
    </el-form-item>
    <FinancePaymentResponsibilityFields v-if="paymentRole !== 'OWN_PAYMENT'" :allow-own="false" :field-errors="fieldErrors" :role="paymentRole" v-model:principal-id="principalId" v-model:agent-id="agentId" :options="delegationParties" :disabled="loading" :loading="delegationOptionsLoading" :error="delegationOptionsError" @update:role="changePaymentRole" />
    <OwnLedgerPaymentAccount v-if="!delegatedPayment" :selected="paymentAccount" :scope="accountCreateScope"
      :subject-name="subjectName" :disabled="loading" :create="createOwnAccount ? addOwnAccount : undefined">
      <el-form-item label="付款账号" class="full-row" required :error="accountsError || fieldErrors.accountReferenceId" data-validation-field="accountReferenceId">
         <template #label><span class="finance-account-field-label">付款账号<small class="finance-account-subject-hint">主体：{{ subjectName }}</small></span></template>
        <el-select :model-value="accountReferenceId" @update:model-value="selectOwnAccount" aria-label="品牌主体付款账户" filterable clearable :loading="accountsLoading" placeholder="请选择有效的本方账户"
          :no-data-text="accountsError ? '本方账户读取失败' : '当前品牌主体暂无启用账户，请前往账套管理查看'">
          <el-option v-for="account in accounts" :key="account.accountReferenceId" :value="account.accountReferenceId" :label="accountLabel(account)" :disabled="!accountUsable(account)" />
        </el-select>
      </el-form-item>
    </OwnLedgerPaymentAccount>
    <FinanceSubjectFields :registration-kind="kind" :selection="financeSubjects.selection" :dictionaries="financeDictionaries || []" :loading="financeDictionariesLoading" :resource-error="financeDictionariesError" :field-errors="fieldErrors" @change="changeSubjects" />
    <el-form-item label="票据办理方式" data-validation-field="invoiceMode"><el-select v-model="invoiceMode" aria-label="票据办理方式" :disabled="loading"><el-option label="无需开票" value="NO_INVOICE" /><el-option label="先票后款" value="INVOICE_FIRST" /><el-option label="先款后票" value="PAID_BEFORE_INVOICE" /></el-select></el-form-item>
  </template>
  <template #fee-before-remark>
    <slot v-if="!dailyExpense && $slots['task-columns']" name="task-columns" :capture-draft="captureDraft" :disabled="!!taskBindingDisabledReason" :disabled-reason="taskBindingDisabledReason" />
    <el-table-column v-else-if="!dailyExpense" label="一级任务" min-width="175">
      <template #default="{ $index }">
        <slot v-if="$index === 0" name="task-binding" :capture-draft="captureDraft" :disabled="!!taskBindingDisabledReason" :disabled-reason="taskBindingDisabledReason" />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column v-if="!dailyExpense && !$slots['task-columns']" label="二级任务" min-width="155">
      <template #default><el-input model-value="" placeholder="请先选择一级任务" readonly disabled /></template>
    </el-table-column>
  </template>
  <template #fee-before-amount><el-table-column v-if="!dailyExpense" label="项目名称" min-width="150"><template #default><el-input :model-value="pendingProjectName || ''" readonly disabled /></template></el-table-column></template>
  <template #payee-fields>
          <FinancePayeeSelector :validation-scope-key="subjectId"
            :can-maintain-payees="canMaintainPayees" :can-maintain-bank-accounts="canMaintainBankAccounts"
            :fields="paymentFields"
            :field-errors="fieldErrors"
            :applicant-name="applicantName"
            :applicant-person-id="applicantPersonId"
            :personal-payees="personalPayees || []"
            :applicant-payees="applicantPayees"
            :personal-accounts="personalAccounts || []"
            :unit-options="unitPayeeOptions || []"
            :unit-accounts="unitPayeeAccounts || []"
            :unit-options-loading="unitPayeeOptionsLoading"
            :personal-payees-loading="personalPayeesLoading"
            :personal-accounts-loading="personalAccountsLoading"
            :unit-accounts-loading="unitPayeeAccountsLoading"
            :personal-payees-error="personalPayeesError"
            :personal-accounts-error="personalAccountsError"
            :unit-options-error="unitPayeeOptionsError || ''"
            :unit-accounts-error="unitPayeeAccountsError"
            :create-payee-loading="payeeActionBusy"
            :create-account-loading="payeeActionBusy"
            :create-error="payeeActionError"
            :disabled="loading"
            @change-type="changePayeeType"
            @select-payee="pickPayee"
            @select-account="pickAccount"
            @clear-account="clearPayeeAccount"
            @clear-payee="clearPayeeObject"
            @select-unit-object="pickUnitObject"
            @create-payee="createPayee"
            @create-account="createPayeeAccount"
          />
        </template>
  <template #attachments><div class="brand-form-section">
          <div class="brand-form-divider">04 申请附件</div>
          <FinanceRegistrationAttachments :busy="loading" :error="fieldErrors.invoiceAttachments" validation-field="invoiceAttachments" v-if="invoiceMode === 'INVOICE_FIRST'" :files="files" :attachments="uploadedAttachments" :existing-count="invoiceAttachmentCount" input-label="+ 上传申请票据" hint="申请票据用于票据审核，不能代替实际收付款凭证。" @select="selectFiles" @remove-pending="files.splice($event, 1)" @remove="emit('removeAttachment', $event)" @replace="emit('replaceAttachment', $event)" />
          <el-alert :title="delegatedPayment ? '主管审核后由原发起人核实并确认委托完成，本方不做财务付款确认；成功后建立正式往来。' : '主管审核后由本方财务确认实际付款；先款后票还须完成票据审核，责任确认完成后建立正式往来。'" type="info" :closable="false" />
        </div></template>
</PaymentRequestForm>
<IncomeRegistrationForm :application-info="applicationInfo" v-else class="brand-registration-form" :fields="incomeFields" :bank-fields="{ accountName: paymentAccount?.accountName || '', maskedAccountNumber: maskFinanceAccountNumber(paymentAccount?.maskedAccountNumber), bankName: paymentAccount?.bankName || '' }" bank-readonly :minimum="0.01" interest-label="其中利息（元）"
  :account-create="createOwnAccount ? addOwnAccount : undefined" :account-create-scope="accountCreateScope" :account-create-target="subjectName"
  remark-placeholder="填写款项来源或补充说明" :busy="loading" :save-disabled="!canSave" :field-errors="fieldErrors"
  :save-label="mode === 'EDIT' ? '保存修改' : '保存草稿'" :show-submit="mode === 'CREATE' || !!record?.allowedActions.includes('SUBMIT')"
  @change="updateIncomeFields" @cancel="emit('cancel')" @save="save" @submit="submit">
  <template #after-income><slot name="task-binding" :capture-draft="captureDraft" :receipt-amount="incomeFields.amount" :disabled="!!taskBindingDisabledReason" :disabled-reason="taskBindingDisabledReason" /></template>

  <template #income-fields><FinanceSubjectFields :registration-kind="kind" :selection="financeSubjects.selection" :dictionaries="financeDictionaries || []" :loading="financeDictionariesLoading" :resource-error="financeDictionariesError" :field-errors="fieldErrors" @change="changeSubjects" />            <el-form-item label="往来对象类型" required :error="fieldErrors.counterpartyCategory" data-validation-field="counterpartyCategory"><el-select v-model="counterpartyCategory" placeholder="选择往来对象类型" @change="counterpartyObjectId = ''"><el-option label="品牌客户" value="CUSTOMER" /><el-option label="内部部门" value="DEPARTMENT" /></el-select></el-form-item>
            <el-form-item label="往来对象" required :error="fieldErrors.counterpartyObjectId" data-validation-field="counterpartyObjectId"><el-select v-model="counterpartyObjectId" filterable clearable :disabled="!counterpartyCategory" :loading="counterpartiesLoading" placeholder="先选择对象类型，再选择具体对象"><el-option v-for="item in counterpartyOptions" :key="item.objectId" :label="item.name" :value="item.objectId" /><template #empty>{{ counterpartyError || (counterpartyCategory === 'CUSTOMER' ? '当前品牌主体暂无客户，请新增品牌客户。' : '当前没有可选的内部部门。') }}</template></el-select><el-alert v-if="counterpartyError" class="brand-counterparty-error" :title="counterpartyError" type="error" :closable="false" /></el-form-item>
            <div v-if="counterpartyCategory === 'CUSTOMER'" class="brand-customer-create"><ActionButton v-if="!showNewCustomer"  type="primary" @click="showNewCustomer = true">新增品牌客户</ActionButton><div class="button-layout" v-else><el-input v-model="newCustomerName" maxlength="300" placeholder="填写品牌客户名称" @keyup.enter="addCustomer" /><el-button type="primary" @click="addCustomer">保存客户</el-button><el-button @click="showNewCustomer = false">取消</el-button></div></div>
</template>
  <template #account-picker>
    <el-form-item label="品牌主体收款账户" required :error="fieldErrors.accountReferenceId" data-validation-field="accountReferenceId">
       <template #label><span class="finance-account-field-label">收款账号<small class="finance-account-subject-hint">主体：{{ subjectName }}</small></span></template>
       <el-select aria-label="品牌主体收款账户" :model-value="accountReferenceId" @update:model-value="selectOwnAccount" filterable clearable placeholder="选择实际收款账户" :loading="accountsLoading"><el-option v-for="account in accounts" :key="account.accountReferenceId" :label="accountLabel(account)" :disabled="!accountUsable(account)" :value="account.accountReferenceId" /><template #empty>{{ createOwnAccount ? '当前品牌主体暂无可用收款账户，可在表单中新增。' : '当前品牌主体暂无可用收款账户，请联系管理员维护。' }}</template></el-select></el-form-item>
  </template>
  <template #receipts><FinanceRegistrationAttachments :busy="loading" :error="fieldErrors.receipts" validation-field="receipts" :files="files" :attachments="uploadedAttachments" :existing-count="record?.attachmentIds?.length" multiple
    hint="提交收款登记前必须上传回单。" @select="selectFiles" @remove-pending="files.splice($event, 1)" @remove="emit('removeAttachment', $event)" @replace="emit('replaceAttachment', $event)" /></template>
</IncomeRegistrationForm>
  </section>
</template>
