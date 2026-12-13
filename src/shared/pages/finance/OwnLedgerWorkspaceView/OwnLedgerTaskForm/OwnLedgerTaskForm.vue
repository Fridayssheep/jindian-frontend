<script setup lang="ts">
import { useFinanceSubjectSelection } from '../../../../composable/finance/useFinanceSubjectSelection'
import type { FinanceSubjectResources } from '../../../../types/finance/FinanceSubjects'
import FinanceSubjectFields from '../../../../components/finance/FinanceSubjectFields/FinanceSubjectFields.vue'
import { financeBankAccountIssue, financeBankAccountTypeLabel } from '../../../../mappings/financeBankAccount'
import FinanceDelegationParties from '../../../../components/finance/FinanceDelegationParties/FinanceDelegationParties.vue'
import FinancePaymentResponsibilityFields from '../FinancePaymentResponsibilityFields/FinancePaymentResponsibilityFields.vue'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useFormSubmitValidation, type FormFieldErrors } from '../../../../composable/useFormSubmitValidation'
import type { BrandFinanceRecord, BrandBankAccount } from '../../../../types/finance/OwnLedgerApi'
import { taskAssistanceFinanceType } from '../../../../mappings/taskAssistanceFinanceType'
import { resolveFinanceTaskClassificationMapping } from '../../../../mappings/FinanceRelationshipMapping/taskClassification'
import type { BrandTaskAssistance } from '../../../../types/finance/OwnLedgerAssistance'
import type { BrandFinanceDraft, BrandFinanceRegistrationInput, OwnLedgerManualField, OwnLedgerManualFields } from '../../../../types/finance/OwnLedgerRegistrationTypes'
import type { FinanceExecutionRole, FinanceKind } from '../../../../types/finance/FinanceModels'
import type { FinancePayeeBankAccount, FinancePayeeSelectionKey, FinancePayeeType, FinancePersonalPayee, FinanceUnitPayeeOption } from '../../../../types/finance/FinancePayee'
import FinanceRegistrationAttachments from '../../../../components/finance/FinanceRegistrationAttachments/FinanceRegistrationAttachments.vue'
import PaymentRequestForm from '../../../../components/finance/PaymentRequestForm/PaymentRequestForm.vue'
import IncomeRegistrationForm from '../../../../components/finance/IncomeRegistrationForm/IncomeRegistrationForm.vue'
import FinancePayeeSelector from '../../../../components/finance/FinancePayeeSelector/FinancePayeeSelector.vue'
import OwnLedgerPaymentAccount from '../OwnLedgerPaymentAccount/OwnLedgerPaymentAccount.vue'
import type { PaymentRequestFieldPatch } from '../../../../types/finance/PaymentRequestFormTypes'
import type { CreateIncomeBankAccount, IncomeRegistrationFieldPatch, IncomeRegistrationFormFields } from '../../../../types/finance/IncomeRegistrationFormTypes'
import {
  FINANCE_PAYEE_TYPES, applicantFinancePayee, changeFinancePayeeType, emptyFinancePayeeSelection, financePayeeDetails,
  financePayeeAccountSaveLabel, financePayeeDisplayName, financePayeeFieldErrors, readFinancePayeeSelection,
  clearFinancePayeeAccount, clearFinancePayeeObject, maskFinanceAccountNumber, selectFinancePayeeAccount, selectFinancePersonalPayee, selectFinanceUnitObject,
} from '../../../../mappings/financePayee'

import type { FinanceAttachmentDisplayRow } from '../../../../types/finance/FinanceDocumentEvidence'
const props = defineProps<FinanceSubjectResources & {
  initialDraft?: BrandFinanceDraft | null
  kind?: FinanceKind; sourceTaskId?: string; sourceIssue?: string
  task?: BrandTaskAssistance; record?: BrandFinanceRecord | null; accounts: BrandBankAccount[]; accountsLoading: boolean; accountError: string; loading: boolean
  applicantName?: string; applicantPersonId?: string; subjectName?: string; subjectId?: string
  createOwnAccount?: CreateIncomeBankAccount
  accountCreateScope?: string
  canMaintainPayees?: boolean; canMaintainBankAccounts?: boolean; canMaintainUnitBankAccounts?: boolean
  personalPayees?: readonly FinancePersonalPayee[]; personalAccounts?: readonly FinancePayeeBankAccount[]
  unitPayeeOptions?: readonly FinanceUnitPayeeOption[]; unitPayeeAccounts?: readonly FinancePayeeBankAccount[]
  personalPayeesLoading?: boolean; personalAccountsLoading?: boolean; unitPayeeOptionsLoading?: boolean; unitPayeeAccountsLoading?: boolean
  personalPayeesError?: string; personalAccountsError?: string; unitPayeeOptionsError?: string; unitPayeeAccountsError?: string
  createdPayee?: FinancePersonalPayee | null; createdPayeeAccount?: FinancePayeeBankAccount | null
  payeeActionBusy?: boolean; payeeActionError?: string
  accountSelectionRevision?: number
  invoiceAttachmentCount?: number; invoiceAttachmentsLoading?: boolean; invoiceAttachmentsError?: string
  uploadedAttachments?: FinanceAttachmentDisplayRow[]
}>()
const emit = defineEmits<{
  save: [input: BrandFinanceRegistrationInput, draft: BrandFinanceDraft]; submit: [input: BrandFinanceRegistrationInput, draft: BrandFinanceDraft]; cancel: []
  payeeChange: [selection: FinancePayeeSelectionKey]
  createPayee: [input: { personId?: string; displayName: string }]
  createPayeeAccount: [input: { accountName: string; bankName: string; accountNumber: string }]
  removeAttachment: [id: string]
  replaceAttachment: [id: string]
}>()
const financeSubjects = useFinanceSubjectSelection(computed(() => props.financeDictionaries || []), computed(() => props.financeDictionariesError || (props.financeDictionariesLoading ? '正在加载财务科目，请稍后重试' : '')))
// Keep the values presented to the user until the workspace explicitly reapplies a changed source.
const source = shallowRef(props.task)
watch(() => props.task, task => {
  if (!source.value || task && task.sourceIdentity.taskId !== source.value.sourceIdentity.taskId) source.value = task
})
const manual = ref<OwnLedgerManualFields>({})
const beforeTaskDefaults = ref<NonNullable<BrandFinanceDraft['beforeTaskDefaults']>>({})
const sourceAccountId = computed(() => kind.value === 'PAYMENT' ? source.value?.paymentAccountReferenceId : source.value?.receiptDefaults?.accountReferenceId)
const accountDefaultNotice = computed(() => {
  if (props.record || !source.value || props.accountsLoading || props.accountError) return ''
  if (accountId.value) {
    return refund.value && !manual.value.account && accountId.value === sourceAccountId.value
      ? '已带入原保证金付款银行卡，如实际到账账号不同，请按回单更换。'
      : ''
  }
  if (sourceAccountId.value && !props.accounts.some(account => account.accountReferenceId === sourceAccountId.value && accountValid(account))) {
    return '来源账户已失效或不适用于当前登记，请重新选择本方账户。'
  }
  return source.value.accountDefaultIssue || ''
})
function markManual(field: OwnLedgerManualField) {
  manual.value[field] = true
  if (field !== 'recipient') delete beforeTaskDefaults.value[field]
}
const principalId = ref(''), agentId = ref(''), remitterName = ref(''), invoiceMode = ref('NO_INVOICE')
const amount = ref(0), interest = ref(0), accountId = ref(''), remark = ref(''), paymentRemark = ref(''), files = ref<BrandFinanceRegistrationInput['files']>([]), error = ref(''), sourceFieldNotice = ref('')
const payeeFields = reactive({ ...emptyFinancePayeeSelection(), payeeType: 'UNIT' as FinancePayeeType, businessRemark: '', feeLines: [{ remark: '', amount: 0 }] })
const applicationInfo = computed(() => ({
  applicationDate: String(props.record?.details?.applicationDate || props.initialDraft?.details.applicationDate || '保存时系统记录'),
  applicantName: props.applicantName || '姓名未记录',
  organizationLabel: '品牌主体', organizationName: props.subjectName || '—',
}))
const contract = computed(() => source.value ? taskAssistanceFinanceType(source.value.sourceIdentity.taskTypeCode, source.value.route) : null)
const taskId = computed(() => props.record?.taskId || props.sourceTaskId || source.value?.sourceIdentity.taskId || '')
const typeCode = computed(() => props.record?.typeCode || contract.value?.typeCode || '')
const kind = computed(() => props.record?.kind || props.kind || contract.value?.kind)
const projectCostDefaults = computed(() => source.value?.sourceIdentity.taskId === taskId.value ? source.value?.paymentDefaults : null)
const projectCostPayment = computed(() => props.record ? Boolean(props.record.details?.sourceTenderPaymentId) : Boolean(projectCostDefaults.value))
const projectCostPayee = computed(() => String(props.record?.details?.actualCashCounterpartyName || projectCostDefaults.value?.payeeName || ''))
const projectCostRecipient = computed(() => {
  const source = projectCostDefaults.value
  if (!props.record && source?.recipient) {
    return { ...emptyFinancePayeeSelection(), ...source.recipient, payeeName: source.payeeName }
  }
  const saved = props.record?.details
  if (saved?.sourceTenderPaymentId && saved.payeeName && saved.payeeType && saved.payeeBankCard) {
    return readFinancePayeeSelection(saved, true)
  }
  return null
})
const bondPayment = computed(() => kind.value === 'PAYMENT' && typeCode.value === 'BID_BOND')
const bondPaymentSource = computed(() => !props.record && bondPayment.value
  && source.value?.sourceIdentity.taskId === taskId.value ? source.value : undefined)
const bondPaymentRecipient = computed(() => {
  if (!bondPayment.value || manual.value.recipient) return null
  if (props.record?.details?.sourceBondPaymentRecipientRecordId) {
    return readFinancePayeeSelection(props.record.details, true)
  }
  const task = bondPaymentSource.value
  const snapshot = task?.bondPaymentRecipientDefaults
  return snapshot && task.sourceDefaultsRevision ? readFinancePayeeSelection(snapshot, true) : null
})
const bondPaymentRecipientNotice = computed(() => !manual.value.recipient && !bondPaymentRecipient.value
  ? bondPaymentSource.value?.bondPaymentRecipientDefaultIssue || '' : '')
const sourceRecipient = computed(() => projectCostRecipient.value || bondPaymentRecipient.value)
const paymentClassification = computed(() => {
  if (kind.value !== 'PAYMENT' || !source.value || source.value.sourceIdentity.taskId !== taskId.value) return
  return resolveFinanceTaskClassificationMapping({
    secondaryTaskType: source.value.sourceIdentity.taskTypeCode,
    taskContextCode: source.value.bondType || undefined,
    registrationKind: 'PAYMENT',
  })
})
const fixedPaymentSubjects = computed(() => {
  if (projectCostPayment.value) {
    const source = props.record?.details || projectCostDefaults.value
    return { financeCategoryCode: String(source?.financeCategoryCode || ''), financeSubcategoryCode: String(source?.financeSubcategoryCode || '') }
  }
  const policy = paymentClassification.value
  const fixed = policy?.accountingSubjectPolicy?.control === 'FIXED_BY_TASK' ? policy.accountingSubjectPolicy.choices[0] : undefined
  if (fixed) return { financeCategoryCode: fixed.primary, financeSubcategoryCode: fixed.secondary }
  if (policy?.primaryCategory.control !== 'FIXED_BY_TASK' || !policy.primaryCategory.code
    || policy.secondaryCategory.control !== 'FIXED_BY_TASK' || !policy.secondaryCategory.code) return
  return { financeCategoryCode: policy.primaryCategory.code, financeSubcategoryCode: policy.secondaryCategory.code }
})
const delegatedPayment = computed(() => kind.value === 'PAYMENT' && Boolean(props.subjectId)
  && principalId.value === props.subjectId && agentId.value !== props.subjectId)
const paymentRole = computed(() => delegatedPayment.value ? 'DELEGATED_PAYMENT' as const : 'ENTRUSTED_PAYMENT' as const)
const ownCashRequired = computed(() => !delegatedPayment.value)
function changePaymentRole(role: Exclude<FinanceExecutionRole, 'OWN_RECEIPT'>) {
  if (cashFrozen.value || props.loading || !props.subjectId) return
  markManual('parties')
  if (role === 'DELEGATED_PAYMENT') {
    principalId.value = props.subjectId
    if (agentId.value === props.subjectId) agentId.value = ''
  } else {
    agentId.value = props.subjectId
    if (principalId.value === props.subjectId) principalId.value = ''
  }
}
const cashFrozen = computed(() => Boolean(props.record && (props.record.actualAmount != null || props.record.confirmedByAccountId || props.record.occurredAt)))
const refund = computed(() => typeCode.value === 'BID_BOND_RETURN')
const refundPartiesLocked = computed(() => refund.value)
const refundablePrincipal = computed(() => refund.value ? source.value?.refundablePrincipalAmount : null)
const refundPrincipalIssue = computed(() => !cashFrozen.value && refundablePrincipal.value != null
  && Math.round(amount.value * 100) - Math.round(interest.value * 100) > Math.round(refundablePrincipal.value * 100)
  ? '回收本金不能超过原支付剩余可退本金' : '')
function updateParty(field: 'principal' | 'agent', value: string) {
  if (refundPartiesLocked.value || projectCostPayment.value) return
  markManual('parties')
  if (field === 'principal') principalId.value = value
  else agentId.value = value
}
function selectAccount(value: string | undefined) {
  accountId.value = value || ''
  markManual('account')
}
const paymentFields = computed(() => ({ ...payeeFields, ...sourceRecipient.value, businessRemark: paymentRemark.value,
  feeLines: [{ remark: remark.value, amount: amount.value }] }))
const incomeFields = computed<IncomeRegistrationFormFields>(() => ({ remitterName: remitterName.value, amount: amount.value, interestAmount: refund.value ? interest.value : 0, remark: remark.value }))
const applicantPayees = computed(() => (props.personalPayees || []).filter(item => item.personId === props.applicantPersonId))
const selectedUnitPayee = computed(() => (props.unitPayeeOptions || []).find(item =>
  item.category === payeeFields.payeeCounterpartyCategory && item.objectId === payeeFields.payeeCounterpartyObjectId))
const validatedPayeeFields = computed(() => ({ ...payeeFields,
  ...(payeeFields.payeeType === 'UNIT' && selectedUnitPayee.value ? { payeeName: selectedUnitPayee.value.name } : {}) }))
function updatePaymentFields(patch: PaymentRequestFieldPatch) {
  const { businessRemark, ...bankPatch } = patch
  if (Object.keys(bankPatch).length) {
    markManual('recipient')
    Object.assign(payeeFields, bankPatch)
  }
  if (businessRemark !== undefined) paymentRemark.value = businessRemark
}
function changePaymentAmount(value: number | undefined) {
  if (projectCostPayment.value) return
  markManual('amount')
  amount.value = value ?? 0
}
function updateIncomeFields(patch: IncomeRegistrationFieldPatch) {
  if (patch.remitterName !== undefined) { remitterName.value = patch.remitterName; markManual('remitter') }
  if (patch.amount !== undefined) { amount.value = patch.amount ?? 0; markManual('amount') }
  if (patch.interestAmount !== undefined) { interest.value = patch.interestAmount ?? 0; markManual('interest') }
  if (patch.remark !== undefined) remark.value = patch.remark
}
function updateReceiptAmount(value: number | null) {
  if (!props.loading && !cashFrozen.value) updateIncomeFields({ amount: value })
}
const accountValid = (account: BrandBankAccount) => !financeBankAccountIssue(account)
  && (!account.subjectId || account.subjectId === props.subjectId)
  && (account.accountAttribute !== 'PRIVATE_RESERVE' || typeCode.value === 'BID_COMMISSION_INCOME')
const selectedAccount = computed(() => props.accounts.find(account => account.accountReferenceId === accountId.value))
const canSave = computed(() => Boolean(!props.sourceIssue && relationValid.value && taskId.value && typeCode.value && amount.value > 0 && Number.isFinite(amount.value)
  && (!fixedPaymentSubjects.value || !Object.keys(financeSubjects.errors.value).length)
  && Math.round(amount.value * 100) <= Number.MAX_SAFE_INTEGER && interest.value >= 0 && interest.value <= amount.value && !refundPrincipalIssue.value
  && (cashFrozen.value || !ownCashRequired.value || !accountId.value || !props.accountError && !props.accountsLoading && selectedAccount.value && accountValid(selectedAccount.value))))
const delegationOptions = computed(() => {
  const rows = (source.value?.delegationParties || []).map(row => ({ subjectId: row.subjectId, subjectName: row.name }))
  for (const [key, nameKey] of [['principalSubjectId', 'principalSubjectName'], ['agentSubjectId', 'agentSubjectName']]) {
    const id = String(props.record?.details?.[key] || '')
    if (id && !rows.some(row => row.subjectId === id)) rows.push({ subjectId: id, subjectName: String(props.record?.details?.[nameKey] || '历史项目参与方') })
  }
  return rows
})
const relationValid = computed(() => !source.value?.delegationParties?.length && !principalId.value && !agentId.value
  || Boolean(principalId.value && agentId.value && principalId.value !== agentId.value
    && delegationOptions.value.some(row => row.subjectId === principalId.value)
    && delegationOptions.value.some(row => row.subjectId === agentId.value)
    && (!props.subjectId || principalId.value === props.subjectId || agentId.value === props.subjectId)))
const ownBankFields = computed(() => {
  const stored = cashFrozen.value ? props.record?.details : undefined
  const selected = stored || selectedAccount.value
  return { accountName: String(selected?.accountName || ''), bankName: String(selected?.bankName || ''), maskedAccountNumber: maskFinanceAccountNumber(selected?.maskedAccountNumber) }
})
const submitIssues = computed<FormFieldErrors>(() => {
  const ownAccountLabel = kind.value === 'PAYMENT' ? '本品牌付款账户' : '本品牌到账账户'
  const issues: Record<string, string> = { ...financeSubjects.errors.value }
  if (!relationValid.value) {
    if (!principalId.value) issues.principalId = '请选择委托方'
    else if (!delegationOptions.value.some(row => row.subjectId === principalId.value)) issues.principalId = '请选择有效的委托方'
    if (!agentId.value) issues.agentId = '请选择受托方'
    else if (!delegationOptions.value.some(row => row.subjectId === agentId.value)) issues.agentId = '请选择有效的受托方'
    if (principalId.value && principalId.value === agentId.value) issues.principalId = issues.agentId = '委托方与受托方不能相同'
    else if (principalId.value && agentId.value && props.subjectId && principalId.value !== props.subjectId && agentId.value !== props.subjectId)
      issues.principalId = issues.agentId = '委托方或受托方须为当前品牌'
  }
  if (kind.value === 'PAYMENT' && invoiceMode.value === 'INVOICE_FIRST' && !files.value.length && !props.invoiceAttachmentCount)
    issues.invoiceAttachments = props.invoiceAttachmentsError || (props.invoiceAttachmentsLoading ? '正在核验已上传的票据，请稍后重试' : '先票后款须上传申请票据，付款凭证不能代替票据')
  if (props.sourceIssue || !taskId.value || !typeCode.value) issues.sourceTask = props.sourceIssue || '来源任务或财务类型尚未加载完成，请稍后重试'
  if (!(amount.value > 0) || !Number.isFinite(amount.value) || Math.round(amount.value * 100) > Number.MAX_SAFE_INTEGER)
    issues.amount = '请填写有效且大于 0 的金额'
  if (kind.value === 'INCOME' && refund.value && (!Number.isFinite(interest.value) || interest.value < 0 || interest.value > amount.value))
    issues.interestAmount = '利息不能小于 0 或大于到账总额'
  if (refundPrincipalIssue.value) issues.amount ||= refundPrincipalIssue.value
  if (ownCashRequired.value) {
    if (props.accountError) issues.accountReferenceId = props.accountError
    else if (props.accountsLoading) issues.accountReferenceId = '正在读取账户资料，请稍后重试'
    else if (!selectedAccount.value) issues.accountReferenceId = `请选择有效的${ownAccountLabel}`
    else if (!accountValid(selectedAccount.value)) issues.accountReferenceId = '所选账户资料不完整、已停用或不适用于当前款项'
  }
  if (kind.value === 'PAYMENT' && !sourceRecipient.value) {
    Object.assign(issues, financePayeeFieldErrors(validatedPayeeFields.value))
    if (payeeFields.payeeAccountReferenceId && payeeFields.payeeType === 'UNIT' && props.unitPayeeAccountsError) issues.payeeAccountReferenceId = props.unitPayeeAccountsError
    if ((payeeFields.personalPayeeId || payeeFields.payeeType === 'APPLICANT') && props.personalPayeesError) issues.personalPayeeId = props.personalPayeesError
    if (payeeFields.payeeAccountReferenceId && payeeFields.payeeType !== 'UNIT' && props.personalAccountsError) issues.payeeAccountReferenceId = props.personalAccountsError
  } else if (kind.value === 'INCOME') {
    if (!remitterName.value.trim()) issues.remitterName = '请填写实际汇款账户户名'
    if (!files.value.length && !props.record?.attachmentIds?.length) issues.receipts = '请上传至少一份到账回单'
  }
  return issues
})
const { formRoot, fieldErrors, validate, reset: resetValidation } = useFormSubmitValidation(() => submitIssues.value)
watch([() => props.record?.id, () => props.record?.version, () => props.sourceTaskId || source.value?.sourceIdentity.taskId], () => {
  resetValidation()
  const details = props.record?.details || props.initialDraft?.details || {}
  financeSubjects.reset(details)
  manual.value = { ...props.initialDraft?.manual }
  beforeTaskDefaults.value = { ...props.initialDraft?.beforeTaskDefaults }
  const notices: string[] = []
  const candidateIds = new Set(delegationOptions.value.map(item => item.subjectId))
  function party(key: 'principalSubjectId' | 'agentSubjectId', fallback?: string) {
    const carried = String(details[key] || '')
    if (props.record || !carried || candidateIds.has(carried)) return carried || fallback || ''
    notices.push('原委托主体不适用于新任务，请重新选择委托方或受托方。')
    return ''
  }
  amount.value = Number(props.record?.requestedAmount ?? props.initialDraft?.amount ?? 0)
  principalId.value = party('principalSubjectId')
  agentId.value = party('agentSubjectId')
  remitterName.value = String(details.remitterName || '')
  invoiceMode.value = props.record?.invoiceMode || props.initialDraft?.invoiceMode || 'NO_INVOICE'
  const carriedInterest = Number(details.interestAmount || 0)
  interest.value = !typeCode.value || refund.value ? carriedInterest : 0
  if (carriedInterest && typeCode.value && !refund.value) notices.push('新任务不适用回收利息，利息已清空；到账总额已保留，请核对金额。')
  accountId.value = String(details.accountReferenceId ?? details.paymentAccountReferenceId ?? props.record?.accountReferenceId ?? '')
  const carriedAccount = props.accounts.find(account => account.accountReferenceId === accountId.value)
  if (!props.record && carriedAccount && !accountValid(carriedAccount)) {
    accountId.value = ''
    markManual('account')
    notices.push('原本方账户不适用于新任务，请重新选择有效账户。')
  }
  const firstLine = Array.isArray(details.feeLines) ? details.feeLines[0] as { remark?: unknown } | undefined : undefined
  remark.value = String(firstLine?.remark ?? details.remark ?? '')
  paymentRemark.value = String(details.businessRemark ?? details.remark ?? '')
  Object.assign(payeeFields, readFinancePayeeSelection(details, Boolean(props.record)))
  payeeFields.payeeType = payeeFields.payeeType || 'UNIT'
  payeeFields.businessRemark = paymentRemark.value
  payeeFields.feeLines = [{ remark: remark.value, amount: amount.value }]
  files.value = [...(props.initialDraft?.files || [])]; error.value = ''
  sourceFieldNotice.value = [...new Set(notices)].join(' ')
}, { immediate: true })
watch(source, task => {
  if (props.record || !task || task.sourceIdentity.taskId !== taskId.value) return
  if (!projectCostPayment.value && !refundPartiesLocked.value && (manual.value.parties || principalId.value || agentId.value)) return
  beforeTaskDefaults.value.parties ??= {
    principalSubjectId: String(props.initialDraft?.details.principalSubjectId || ''),
    agentSubjectId: String(props.initialDraft?.details.agentSubjectId || ''),
  }
  principalId.value = task.principalSubjectId || ''
  agentId.value = task.agentSubjectId || ''
}, { immediate: true })
watch([projectCostDefaults, () => props.record?.id], ([defaults]) => {
  const task = source.value
  if (!defaults || !task || props.record || task.sourceIdentity.taskId !== taskId.value) return
  beforeTaskDefaults.value.amount ??= amount.value
  amount.value = defaults.amount
}, { immediate: true })
watch([fixedPaymentSubjects, () => props.record?.id], ([subjects]) => {
  if (!subjects || cashFrozen.value) return
  beforeTaskDefaults.value.subjects ??= financeSubjects.details()
  financeSubjects.reset(subjects)
}, { immediate: true })
const fixedReceiptSubjects = computed(() => {
  if (kind.value !== 'INCOME' || !source.value) return
  const policy = resolveFinanceTaskClassificationMapping({ secondaryTaskType: source.value.sourceIdentity.taskTypeCode, registrationKind: 'RECEIPT' })?.accountingSubjectPolicy
  return policy?.control === 'FIXED_BY_TASK' ? policy.choices[0] : undefined
})
watch([() => props.record, () => props.financeDictionaries, fixedReceiptSubjects, fixedPaymentSubjects, cashFrozen], () => {
  if (cashFrozen.value) return
  financeSubjects.normalizeEditable()
  const fixed = fixedReceiptSubjects.value
  if (fixed) {
    beforeTaskDefaults.value.subjects ??= financeSubjects.details()
    financeSubjects.reset({ financeCategoryCode: fixed.primary, financeSubcategoryCode: fixed.secondary })
  }
}, { immediate: true, flush: 'post' })
watch([() => source.value, paymentClassification], ([task, classification]) => {
  if (props.record || kind.value !== 'PAYMENT' || !task || task.sourceIdentity.taskId !== taskId.value) return
  const isBond = classification?.taskFinanceTypeCode === 'BID_BOND'
  const isSupervision = task.sourceIdentity.taskTypeCode === 'SUPERVISION_PERFORMANCE_BOND_PAYMENT'
  const principal = isSupervision ? task.definedPrincipal : task.paymentAmount
  if (!manual.value.amount && beforeTaskDefaults.value.amount === undefined && amount.value === 0 && (isBond || isSupervision)
    && typeof principal === 'number' && Number.isFinite(principal) && principal > 0) {
    beforeTaskDefaults.value.amount = amount.value
    amount.value = principal
  }
}, { immediate: true })
watch([() => source.value, () => props.financeDictionaries, () => props.financeDictionariesLoading, () => props.financeDictionariesError], () => {
  if (props.record || !source.value || source.value.sourceIdentity.taskId !== taskId.value || kind.value !== 'INCOME') return
  const defaults = source.value.receiptDefaults
  const sourceAmount = defaults?.amount
  if (!manual.value.amount && !manual.value.interest && amount.value === 0 && typeof sourceAmount === 'number' && Number.isFinite(sourceAmount) && sourceAmount > 0) {
    beforeTaskDefaults.value.amount = amount.value
    amount.value = sourceAmount
    if (refund.value && defaults?.interestAmount != null) {
      beforeTaskDefaults.value.interest = interest.value.toFixed(2)
      interest.value = defaults.interestAmount
    }
  }
  if (!manual.value.remitter && !remitterName.value.trim() && defaults?.remitterName?.trim()) {
    beforeTaskDefaults.value.remitter = remitterName.value
    remitterName.value = defaults.remitterName.trim()
  }
  if (manual.value.subjects || financeSubjects.selection.primaryCode || financeSubjects.selection.secondaryCode
    || props.financeDictionariesLoading || props.financeDictionariesError) return
  const categoryCode = defaults?.financeCategoryCode || (typeCode.value === 'BID_COMMISSION_INCOME' ? 'BID_COMMISSION' : '')
  const subcategoryCode = defaults?.financeSubcategoryCode || (typeCode.value === 'BID_COMMISSION_INCOME' ? 'BID_COMMISSION_INCOME' : '')
  const dictionaries = props.financeDictionaries || []
  const primary = dictionaries.find(item => item.type === 'FIN_PAYMENT_CATEGORY' && item.code === categoryCode && item.status === 'ACTIVE' && !item.historical)
  const secondary = dictionaries.find(item => item.type === 'FIN_PAYMENT_SUBCATEGORY' && item.code === subcategoryCode && item.parentCode === primary?.code && item.status === 'ACTIVE' && !item.historical)
  if (primary && secondary) {
    beforeTaskDefaults.value.subjects ??= financeSubjects.details()
    financeSubjects.reset({ financeCategoryCode: primary.code, financeSubcategoryCode: secondary.code })
  }
}, { immediate: true })
function changeSubjects(patch: Partial<typeof financeSubjects.selection>) {
  markManual('subjects')
  Object.assign(financeSubjects.selection, patch)
}
watch(() => props.accountSelectionRevision, (next, previous) => {
  if (next === previous || cashFrozen.value) return
  if (accountId.value && !props.accounts.some(account => account.accountReferenceId === accountId.value && accountValid(account))) {
    accountId.value = ''
    markManual('account')
  }
})
watch(() => [kind.value, payeeFields.payeeType, payeeFields.personalPayeeId, payeeFields.payeeCounterpartyCategory, payeeFields.payeeCounterpartyObjectId] as const, () => {
  if (kind.value !== 'PAYMENT') return
  emit('payeeChange', {
    payeeType: payeeFields.payeeType,
    personalPayeeId: payeeFields.personalPayeeId,
    payeeCounterpartyCategory: payeeFields.payeeCounterpartyCategory,
    payeeCounterpartyObjectId: payeeFields.payeeCounterpartyObjectId,
  })
}, { immediate: true })
watch(() => source.value?.delegationParties, parties => {
  if (props.record || !parties) return
  const ids = new Set(parties.map(item => item.subjectId))
  if (principalId.value && !ids.has(principalId.value)) {
    principalId.value = ''
    sourceFieldNotice.value = '原委托方已不在当前任务有效候选中，请重新选择；金额、说明和附件已保留。'
  }
  if (agentId.value && !ids.has(agentId.value)) {
    agentId.value = ''
    sourceFieldNotice.value = '原受托方已不在当前任务有效候选中，请重新选择；金额、说明和附件已保留。'
  }
})
watch([() => props.accounts, () => props.accountsLoading, () => props.accountError, sourceAccountId, ownCashRequired], ([accounts, loading, accountError, sourceAccount, ownCash]) => {
  if (props.record || cashFrozen.value || loading || accountError || !ownCash) return
  if (accountId.value && !accounts.some(account => account.accountReferenceId === accountId.value && accountValid(account))) {
    accountId.value = ''
    markManual('account')
    sourceFieldNotice.value = '原本方账户已失效或不适用于当前任务，请重新选择；金额、说明和附件已保留。'
  }
  if (!manual.value.account && !accountId.value && sourceAccount
    && accounts.some(account => account.accountReferenceId === sourceAccount && accountValid(account))) {
    beforeTaskDefaults.value.account = accountId.value
    accountId.value = sourceAccount
  }
}, { immediate: true })
watch(() => props.createdPayee, payee => { if (payee) pickPayee(payee) })
watch(() => props.createdPayeeAccount, account => { if (account) pickPayeeAccount(account) })
watch(() => props.personalPayees, payees => {
  if (payeeFields.payeeType !== 'APPLICANT' || payeeFields.personalPayeeId) return
  const matched = applicantFinancePayee(payees || [], props.applicantPersonId || '')
  if (matched) selectFinancePersonalPayee(payeeFields, matched)
}, { immediate: true })
function changePayeeType(value: FinancePayeeType | '') {
  markManual('recipient')
  changeFinancePayeeType(payeeFields, value)
  if (value === 'APPLICANT') {
    const matched = applicantFinancePayee(props.personalPayees || [], props.applicantPersonId || '')
    if (matched) selectFinancePersonalPayee(payeeFields, matched)
  }
}
function editBondPaymentRecipient() {
  const payeeType = bondPaymentRecipient.value?.payeeType === 'UNIT' ? 'UNIT' : 'PERSON'
  markManual('recipient')
  Object.assign(payeeFields, emptyFinancePayeeSelection(), { payeeType, storedPayeeBankCard: '' })
}
function pickPayee(payee: FinancePersonalPayee) {
  markManual('recipient')
  selectFinancePersonalPayee(payeeFields, payee)
}
function pickPayeeAccount(account: FinancePayeeBankAccount) {
  markManual('recipient')
  selectFinancePayeeAccount(payeeFields, account)
}
function pickUnitObject(option: FinanceUnitPayeeOption) {
  markManual('recipient')
  selectFinanceUnitObject(payeeFields, option)
}
const addOwnAccount: CreateIncomeBankAccount = async input => {
  const saved = await props.createOwnAccount?.(input)
  if (saved) selectAccount(saved)
}
function clearPayeeAccount() {
  markManual('recipient')
  clearFinancePayeeAccount(payeeFields)
}
function clearPayeeObject() {
  markManual('recipient')
  clearFinancePayeeObject(payeeFields)
}
function selectFiles(selected: BrandFinanceRegistrationInput['files']) {
  files.value.push(...selected); error.value = ''
}
async function save(submit: boolean) {
  if (props.loading || submit && cashFrozen.value) return
  if (submit) {
    if (!await validate()) { ElMessage.warning('请检查标红的必填项'); return }
  } else if (!canSave.value) return
  if (props.loading || submit && cashFrozen.value) return
  const captured = captureDraft()
  const { manual: _manual, beforeTaskDefaults: _beforeTaskDefaults, ...registration } = captured
  // 草稿捕获保留普通表单的可恢复字段；实际任务保存只发送任务表单负责的字段。
  const taskDetailKeys = new Set([
    ...Object.keys(financeSubjects.details()),
    'accountReferenceId', 'paymentAccountReferenceId', 'principalAmount', 'interestAmount', 'remark', 'businessRemark', 'feeLines', 'applicationDate',
    'linkedTask', 'linkedPrimaryTaskNumber', 'linkedPrimaryTaskName', 'linkedProjectName', 'linkedTaskName', 'linkedTaskNumber', 'linkedPrimaryTaskTypeCode',
    'remitterName', 'principalSubjectId', 'agentSubjectId',
  ])
  if (!bondPaymentRecipient.value) {
    for (const key of Object.keys(financePayeeDetails(validatedPayeeFields.value))) taskDetailKeys.add(key)
  }
  const input = { ...registration, details: Object.fromEntries(Object.entries(registration.details).filter(([key]) => taskDetailKeys.has(key))) }
  const defaultsUsed = projectCostPayment.value || refund.value || Boolean(bondPaymentRecipient.value)
    || ownCashRequired.value && beforeTaskDefaults.value.account !== undefined
    || beforeTaskDefaults.value.amount !== undefined || beforeTaskDefaults.value.interest !== undefined || beforeTaskDefaults.value.remitter !== undefined
    || !!source.value?.receiptDefaults && beforeTaskDefaults.value.subjects !== undefined
  if (!props.record && defaultsUsed && source.value?.sourceDefaultsRevision) input.details.sourceDefaultsRevision = source.value.sourceDefaultsRevision
  if (bondPaymentRecipient.value) {
    input.details.useSourceBondPaymentRecipient = true
  } else if (projectCostRecipient.value && !cashFrozen.value) {
    input.counterpartyName = projectCostRecipient.value.payeeName
    Object.assign(input.details, financePayeeDetails(projectCostRecipient.value), { payeeName: projectCostRecipient.value.payeeName })
  }
  if (submit) emit('submit', input, captured)
  else emit('save', input, captured)
}
function captureDraft(): BrandFinanceDraft {
  const payment = kind.value === 'PAYMENT'
  const enteredPayee = payment && !bondPaymentRecipient.value
  return {
    taskId: taskId.value, typeCode: typeCode.value, amount: Number(amount.value || 0),
    counterpartyName: payment ? (enteredPayee ? financePayeeDisplayName(validatedPayeeFields.value) : '') : props.record?.counterpartyName || props.initialDraft?.counterpartyName || '',
    invoiceMode: invoiceMode.value,
    details: {
      ...(props.initialDraft?.details || {}),
      ...financeSubjects.details(),
      ...(!cashFrozen.value ? { accountReferenceId: ownCashRequired.value ? accountId.value || '' : '', paymentAccountReferenceId: ownCashRequired.value ? accountId.value || '' : '',
        principalAmount: ((Math.round(amount.value * 100) - Math.round(interest.value * 100)) / 100).toFixed(2),
        interestAmount: Number(interest.value || 0).toFixed(2) } : {}), remark: remark.value.trim(),
      ...(payment ? { businessRemark: paymentRemark.value.trim(), feeLines: [{ remark: remark.value.trim(), amount: Number(amount.value || 0).toFixed(2) }] } : {}),
      linkedTask: true,
      linkedPrimaryTaskNumber: props.record?.details?.linkedPrimaryTaskNumber || props.initialDraft?.details.linkedPrimaryTaskNumber || '',
      linkedPrimaryTaskName: props.record?.details?.linkedPrimaryTaskName || props.initialDraft?.details.linkedPrimaryTaskName || '',
      ...(!cashFrozen.value ? { remitterName: remitterName.value.trim(), principalSubjectId: principalId.value, agentSubjectId: agentId.value } : {}),
      ...(enteredPayee && !cashFrozen.value ? financePayeeDetails(validatedPayeeFields.value) : {}),
    }, files: [...files.value],
    manual: { ...manual.value }, beforeTaskDefaults: { ...beforeTaskDefaults.value },
  }
}
</script>
<template>
  <div ref="formRoot" class="brand-task-finance-form portal-panel">
    <el-alert v-if="sourceIssue || sourceFieldNotice" :title="sourceIssue || sourceFieldNotice" :type="sourceIssue ? 'error' : 'warning'" :closable="false" show-icon />
    <el-alert v-if="accountError || error" :title="accountError || error" type="error" :closable="false" />
    <el-alert v-if="fieldErrors.sourceTask" :title="fieldErrors.sourceTask" data-validation-field="sourceTask" data-validation-error="true" type="error" :closable="false" />
    <PaymentRequestForm :application-info="applicationInfo" v-if="kind === 'PAYMENT'" :fields="paymentFields" :show-add="false"
      :bank-readonly="cashFrozen || loading || !!sourceRecipient"
      :save-bank-account-label="financePayeeAccountSaveLabel(paymentFields, canMaintainBankAccounts, canMaintainUnitBankAccounts)"
      :save-bank-account-loading="payeeActionBusy" @save-bank-account="emit('createPayeeAccount', $event)"
      :fee-options="{ removable: false, remarkReadonly: cashFrozen, remarkMinWidth: 150, amountWidth: 175, indexWidth: 58 }"
      :busy="loading" :save-disabled="!canSave" :submit-disabled="cashFrozen" :field-errors="fieldErrors" :show-submit="!record || record.allowedActions.includes('SUBMIT')"
      @update-line="(_index, patch) => { if (patch.remark !== undefined) remark = patch.remark }" @change="updatePaymentFields" @cancel="emit('cancel')" @save="save(false)" @submit="save(true)">
      <template #payment-fields>
        <el-form-item label="是否委托" class="full-row"><el-radio-group :model-value="true" disabled><el-radio :value="true">是</el-radio><el-radio :value="false">否</el-radio></el-radio-group></el-form-item>
        <FinancePaymentResponsibilityFields :role="paymentRole" :allow-own="false" :principal-id="principalId" :agent-id="agentId" :options="delegationOptions" :field-errors="fieldErrors" :disabled="cashFrozen || loading || projectCostPayment" @update:principal-id="updateParty('principal', $event)" @update:agent-id="updateParty('agent', $event)" @update:role="changePaymentRole" />
        <OwnLedgerPaymentAccount v-if="ownCashRequired" :selected="selectedAccount" :scope="accountCreateScope"
          :subject-name="subjectName" :disabled="cashFrozen || loading" corporate-only :create="createOwnAccount ? addOwnAccount : undefined">
          <el-form-item label="付款账号" class="full-row" required data-validation-field="accountReferenceId" :error="fieldErrors.accountReferenceId">
            <template #label><span class="finance-account-field-label">付款账号<small class="finance-account-subject-hint">主体：{{ subjectName }}</small></span></template>
            <el-select :model-value="accountId" @update:model-value="selectAccount" aria-label="协作本方账户" :disabled="cashFrozen" :loading="accountsLoading" clearable filterable placeholder="选择账号快捷填入下方信息">
          <el-option v-for="account in accounts" :key="account.accountReferenceId" :value="account.accountReferenceId" :disabled="!accountValid(account)" :label="`${account.accountName} · ${account.bankName} · ${maskFinanceAccountNumber(account.maskedAccountNumber)} · ${financeBankAccountTypeLabel(account)}`" />
            </el-select>
            <el-text v-if="accountDefaultNotice" size="small">{{ accountDefaultNotice }}</el-text>
          </el-form-item>
        </OwnLedgerPaymentAccount>
        <FinanceSubjectFields :registration-kind="kind" :allowed-pairs="paymentClassification?.accountingSubjectPolicy?.choices" :selection="financeSubjects.selection" :dictionaries="financeDictionaries || []" :loading="financeDictionariesLoading" :resource-error="financeDictionariesError" :readonly="cashFrozen" :disabled="!!fixedPaymentSubjects" :field-errors="fieldErrors" @change="changeSubjects($event)" />
        <el-form-item label="票据办理方式" required><el-select v-model="invoiceMode" aria-label="票据办理方式" :disabled="cashFrozen"><el-option label="无需开票" value="NO_INVOICE" /><el-option label="先票后款" value="INVOICE_FIRST" /><el-option label="先款后票" value="PAID_BEFORE_INVOICE" /></el-select></el-form-item>
      </template>
      <template #fee-before-remark>
        <slot v-if="$slots['task-columns']" name="task-columns" :capture-draft="captureDraft" :disabled="loading" :disabled-reason="loading ? '正在办理，请稍后再调整任务关联。' : ''" />
        <template v-else>
        <el-table-column label="一级任务" min-width="175"><template #default="{ $index }"><slot v-if="$index === 0" name="task-binding" :capture-draft="captureDraft" :disabled="loading" :disabled-reason="loading ? '正在办理，请稍后再调整任务关联。' : ''" /></template></el-table-column>
        <el-table-column label="二级任务" min-width="155"><template #default>{{ task?.taskName || '—' }}<br v-if="task?.taskNumber" /><small v-if="task?.taskNumber">{{ task.taskNumber }}</small></template></el-table-column>
        </template>
      </template>
      <template #fee-before-amount><el-table-column label="项目名称" min-width="150"><template #default><el-input :model-value="task?.projectName || ''" readonly disabled /></template></el-table-column></template>
      <template #fee-amount><el-form-item data-validation-field="amount" :error="fieldErrors.amount"><el-input-number :model-value="amount" @update:model-value="changePaymentAmount" aria-label="协作登记金额" :disabled="cashFrozen || projectCostPayment" :min="0" :precision="2" :controls="false" /></el-form-item></template>
      <template #payee-fields>
        <template v-if="sourceRecipient">
          <el-form-item label="收款对象类型"><el-input :model-value="FINANCE_PAYEE_TYPES.find(item => item.value === sourceRecipient?.payeeType)?.label" readonly /></el-form-item>
          <el-form-item v-if="projectCostRecipient" label="原投标请款收款方"><el-input :model-value="sourceRecipient.payeeName" readonly /></el-form-item>
          <template v-else>
            <el-form-item :label="sourceRecipient.payeeType === 'UNIT' ? '收款单位' : '收款人'"><el-input :model-value="sourceRecipient.payeeName" readonly /></el-form-item>
            <el-form-item v-if="!cashFrozen" class="full-row"><el-button :disabled="loading" @click="editBondPaymentRecipient">修改收款资料</el-button></el-form-item>
          </template>
        </template>
        <el-alert v-if="bondPaymentRecipientNotice" :title="bondPaymentRecipientNotice" type="warning" :closable="false" class="full-row" />
        <el-alert v-if="projectCostPayee && !sourceRecipient" :title="`原投标请款收款方：${projectCostPayee}`" type="info" :closable="false" class="full-row" />
        <FinancePayeeSelector v-if="!sourceRecipient" :validation-scope-key="subjectId"
        :can-maintain-payees="canMaintainPayees" :can-maintain-bank-accounts="canMaintainBankAccounts"
        :fields="paymentFields"
        :field-errors="fieldErrors"
        :applicant-name="applicantName || ''"
        :applicant-person-id="applicantPersonId || ''"
        :personal-payees="personalPayees || []"
        :applicant-payees="applicantPayees"
        :personal-accounts="personalAccounts || []"
        :unit-options="unitPayeeOptions || []"
        :unit-accounts="unitPayeeAccounts || []"
        :personal-payees-loading="personalPayeesLoading"
        :personal-accounts-loading="personalAccountsLoading"
        :unit-options-loading="unitPayeeOptionsLoading"
        :unit-accounts-loading="unitPayeeAccountsLoading"
        :personal-payees-error="personalPayeesError || ''"
        :personal-accounts-error="personalAccountsError || ''"
        :unit-options-error="unitPayeeOptionsError || ''"
        :unit-accounts-error="unitPayeeAccountsError || ''"
        :create-payee-loading="payeeActionBusy"
        :create-account-loading="payeeActionBusy"
        :create-error="payeeActionError || ''"
        :disabled="cashFrozen || loading"
        @change-type="changePayeeType"
        @select-payee="pickPayee"
        @select-account="pickPayeeAccount"
        @clear-account="clearPayeeAccount"
        @clear-payee="clearPayeeObject"
        @select-unit-object="pickUnitObject"
        @create-payee="emit('createPayee', $event)"
        @create-account="emit('createPayeeAccount', $event)"
      /></template>
      <template #attachments><FinanceRegistrationAttachments :busy="loading" v-if="!cashFrozen && invoiceMode === 'INVOICE_FIRST'" :files="files" :attachments="uploadedAttachments" :existing-count="invoiceAttachmentCount" :error="fieldErrors.invoiceAttachments" validation-field="invoiceAttachments" input-label="+ 上传申请票据" hint="申请票据用于票据审核，不能代替实际打款凭证。" @select="selectFiles" @remove-pending="files.splice($event, 1)" @remove="emit('removeAttachment', $event)" @replace="emit('replaceAttachment', $event)" /><p v-if="cashFrozen">已发生实际收付款，账户与金额快照保持冻结；补票和附件请从单据详情办理。</p><p v-else-if="delegatedPayment">委托他方付款：主管审核后由原发起人确认委托完成，本方不做财务付款确认。确认成功后按实际委托关系建立正式往来。</p><p v-else>本方受托或自行付款：主管审核后由本方财务确认实际付款。责任确认完成后建立正式往来；先款后票须继续完成票据审核。</p></template>
    </PaymentRequestForm>
    <IncomeRegistrationForm :application-info="applicationInfo" v-else :fields="incomeFields" :bank-fields="ownBankFields" bank-readonly :show-remitter="true" :show-interest="refund" :show-principal="refund" :remark-editable="true" :minimum="0.01"
      :account-create="ownCashRequired && createOwnAccount ? addOwnAccount : undefined" :account-create-scope="accountCreateScope" :account-create-target="subjectName"
      amount-label="到账总额（元）" amount-aria-label="协作登记金额" :remitter-hint="refund ? '按实际退款凭证核对' : undefined" interest-label="其中利息（元）" interest-aria-label="回收利息" amount-placeholder="填写实际到账总额" remark-label="说明" remark-placeholder="填写到账说明"
      :money-editable="!cashFrozen" :amount-editable="!cashFrozen" :busy="loading" :save-disabled="!canSave" :submit-disabled="cashFrozen"
      :field-errors="fieldErrors" :show-submit="!record || record.allowedActions.includes('SUBMIT')" save-label="保存草稿" submit-label="保存并提交"
      @change="updateIncomeFields" @cancel="emit('cancel')" @save="save(false)" @submit="save(true)">
      <template #after-income><slot name="task-binding" :capture-draft="captureDraft" :receipt-amount="amount" :receipt-amount-editable="!cashFrozen && !loading" :update-receipt-amount="updateReceiptAmount" :disabled="loading" :disabled-reason="loading ? '正在办理，请稍后再调整任务关联。' : ''" /></template>
      <template #income-fields><FinanceSubjectFields :registration-kind="kind" :allowed-pairs="fixedReceiptSubjects ? [fixedReceiptSubjects] : undefined" :selection="financeSubjects.selection" :dictionaries="financeDictionaries || []" :loading="financeDictionariesLoading" :resource-error="financeDictionariesError" :readonly="cashFrozen" :disabled="!!fixedReceiptSubjects" :field-errors="fieldErrors" @change="changeSubjects($event)" /><el-form-item label="是否委托"><span>{{ refundPartiesLocked ? '是（继承原保证金支付）' : '是（当前任务协作）' }}</span></el-form-item>
         <FinanceDelegationParties :principal-id="principalId" :agent-id="agentId" :options="delegationOptions" :field-errors="fieldErrors" :disabled="cashFrozen || loading || refundPartiesLocked" @update:principal-id="updateParty('principal', $event)" @update:agent-id="updateParty('agent', $event)" />
       </template>
       <template v-if="refundablePrincipal != null" #after-remitter><p class="full-row" data-testid="brand-refundable-principal">剩余可退本金 ¥{{ refundablePrincipal.toFixed(2) }}</p></template>
      <template #account-picker><el-form-item label="收款账号" required data-validation-field="accountReferenceId" :error="fieldErrors.accountReferenceId">
        <template #label><span class="finance-account-field-label">收款账号<small class="finance-account-subject-hint">主体：{{ subjectName }}</small></span></template>
        <el-select :model-value="accountId" @update:model-value="selectAccount" aria-label="协作本方账户" :disabled="cashFrozen" clearable :loading="accountsLoading" filterable placeholder="选择已维护的有效本方账户">
          <el-option v-for="account in accounts" :key="account.accountReferenceId" :value="account.accountReferenceId" :disabled="!accountValid(account)" :label="`${account.accountName} · ${account.bankName} · ${maskFinanceAccountNumber(account.maskedAccountNumber)} · ${financeBankAccountTypeLabel(account)}${accountValid(account) ? '' : '（待补齐或已停用）'}`" />
        </el-select>
        <el-text v-if="accountDefaultNotice" size="small">{{ accountDefaultNotice }}</el-text>
      </el-form-item></template>
      <template #receipts><FinanceRegistrationAttachments :busy="loading" :files="files" :attachments="uploadedAttachments" :existing-count="record?.attachmentIds?.length" :error="fieldErrors.receipts" validation-field="receipts" input-label="+ 上传到账回单"
        hint="提交前须上传到账回单并选择有效的本方账户。与业主往来须使用公卡。"
        @select="selectFiles" @remove-pending="files.splice($event, 1)" @remove="emit('removeAttachment', $event)" @replace="emit('replaceAttachment', $event)" /></template>
      <template #before-actions><p v-if="cashFrozen">已发生实际收付款，账户与金额快照保持冻结；补票和附件请从记录详情办理。</p><p v-else>草稿或退回且尚未收付款时可更正账户；清空可暂存，提交前须补齐。</p></template>
    </IncomeRegistrationForm>
  </div>
</template>
<style scoped lang="scss" src="./OwnLedgerTaskForm.scss"></style>
