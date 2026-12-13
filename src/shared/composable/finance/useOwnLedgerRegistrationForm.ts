import type { BusinessAttachmentFile } from '../../services/documents/businessFileSelection'
import { useFinanceSubjectSelection } from './useFinanceSubjectSelection'
import type { FinanceSubjectResources } from '../../types/finance/FinanceSubjects'
import { useFormSubmitValidation } from '../useFormSubmitValidation'
import { financeBankAccountIssue } from '../../mappings/financeBankAccount'
import { readIncomeRegistrationFields, useIncomeRegistrationForm } from './useIncomeRegistrationForm'
import { readPaymentRequestFields, usePaymentRequestFields, paymentRequestLinesValid } from './usePaymentRequestForm'
import type { BrandFinanceDraft, BrandFinanceRegistrationInput, OwnLedgerManualField, OwnLedgerManualFields } from '../../types/finance/OwnLedgerRegistrationTypes'
import { computed, reactive, toRefs, toRef, ref, watch } from 'vue'
import type { FinanceExecutionRole, FinanceKind } from '../../types/finance/FinanceModels'
import { maskFinanceAccountNumber } from '../../mappings/financePayee'
import type { BrandBankAccount, BrandFinanceCounterpartyOption, BrandFinanceRecord } from '../../types/finance/OwnLedgerApi'
import {
  applicantFinancePayee, applyApplicantIdentity, applyFinancePayeeDetails, changeFinancePayeeType,
  clearFinancePayeeAccount, clearFinancePayeeObject, financePayeeDisplayName, financePayeeFieldErrors, financePayeeType,
  selectFinancePayeeAccount, selectFinancePersonalPayee, selectFinanceUnitObject,
} from '../../mappings/financePayee'
import type {
  FinancePayeeBankAccount, FinancePayeeSelectionKey, FinancePayeeType, FinancePersonalPayee,
  FinanceUnitCategory, FinanceUnitPayeeOption,
} from '../../types/finance/FinancePayee'

export type BrandFinanceRegistrationFormProps = FinanceSubjectResources & {
  initialDraft?: BrandFinanceDraft | null
  kind: FinanceKind
  mode: 'CREATE' | 'EDIT'
  record?: BrandFinanceRecord | null
  applicantName: string
  applicantPersonId?: string
  subjectName: string
  subjectId?: string
  delegationOptions?: readonly (BrandFinanceCounterpartyOption & { subjectId: string })[]
  delegationOptionsLoading?: boolean
  delegationOptionsError?: string
  invoiceAttachmentCount?: number
  invoiceAttachmentsLoading?: boolean
  invoiceAttachmentsError?: string
  accounts: BrandBankAccount[]
  customers: BrandFinanceCounterpartyOption[]
  departments: BrandFinanceCounterpartyOption[]
  counterpartiesLoading?: boolean
  counterpartyError?: string
  createdCustomer?: BrandFinanceCounterpartyOption | null
  accountsLoading?: boolean
  accountsError?: string
  loading?: boolean
  canMaintainPayees?: boolean
  canMaintainBankAccounts?: boolean
  canMaintainUnitBankAccounts?: boolean
  personalPayees?: readonly FinancePersonalPayee[]
  personalAccounts?: readonly FinancePayeeBankAccount[]
  unitPayeeOptions?: readonly FinanceUnitPayeeOption[]
  unitPayeeAccounts?: readonly FinancePayeeBankAccount[]
  personalPayeesLoading?: boolean
  personalAccountsLoading?: boolean
  unitPayeeOptionsLoading?: boolean
  unitPayeeAccountsLoading?: boolean
  personalPayeesError?: string
  personalAccountsError?: string
  unitPayeeOptionsError?: string
  unitPayeeAccountsError?: string
  createdPayee?: FinancePersonalPayee | null
  createdPayeeAccount?: FinancePayeeBankAccount | null
  payeeActionBusy?: boolean
  payeeActionError?: string
  /** 账户共享撤销后由页面推进；清空已失效的本方账户引用，不动其他业务输入。 */
  accountSelectionRevision?: number
}
type RegistrationInput = BrandFinanceRegistrationInput
type FormEmit = {
  (event: 'save', input: RegistrationInput): void
  (event: 'submit', input: RegistrationInput): void
  (event: 'cancel'): void
  (event: 'createCustomer', name: string): void
  (event: 'payeeChange', selection: FinancePayeeSelectionKey): void
  (event: 'createPayee', input: { personId?: string; displayName: string }): void
  (event: 'createPayeeAccount', input: { accountName: string; bankName: string; accountNumber: string }): void
}

export function useBrandFinanceRegistrationForm(props: BrandFinanceRegistrationFormProps, emit: FormEmit) {
  const financeSubjects = useFinanceSubjectSelection(computed(() => props.financeDictionaries || []), computed(() => props.financeDictionariesError || (props.financeDictionariesLoading ? '正在加载财务科目，请稍后重试' : '')))
  type FeeLine = { remark: string; amount: number }
  const counterpartyCategory = ref<'CUSTOMER' | 'DEPARTMENT' | ''>(''), counterpartyObjectId = ref(''), newCustomerName = ref(''), showNewCustomer = ref(false), accountReferenceId = ref('')
  const manual = ref<OwnLedgerManualFields>({})
  function markManual(field: OwnLedgerManualField) { manual.value[field] = true }
  function captureDraft(): BrandFinanceDraft {
    const registration = payload()
    const details = props.kind === 'PAYMENT' ? { ...props.initialDraft?.details, ...registration.details } : registration.details
    return { ...registration, details, manual: { ...manual.value } }
  }
  const incomeFields = reactive(readIncomeRegistrationFields({}, 0))
  const { amount, remitterName, interestAmount, remark: incomeRemark } = toRefs(incomeFields)
  const { principal, validAmount } = useIncomeRegistrationForm(toRef(() => incomeFields), patch => Object.assign(incomeFields, patch))
  const applicationDate = ref(today())
  const invoiceMode = ref('NO_INVOICE')
  const paymentRole = ref<Exclude<FinanceExecutionRole, 'OWN_RECEIPT'>>('OWN_PAYMENT')
  const principalId = ref(''), agentId = ref('')
  const delegatedPayment = computed(() => props.kind === 'PAYMENT' && paymentRole.value === 'DELEGATED_PAYMENT')
  const selectedDelegationParty = computed(() => (props.delegationOptions || []).find(option =>
    option.subjectId === (paymentRole.value === 'DELEGATED_PAYMENT' ? agentId.value : principalId.value)))
  const delegationValid = computed(() => paymentRole.value === 'OWN_PAYMENT'
    || !props.delegationOptionsLoading && !props.delegationOptionsError
      && Boolean(props.subjectId && principalId.value && agentId.value && principalId.value !== agentId.value
        && (paymentRole.value === 'DELEGATED_PAYMENT' ? principalId.value === props.subjectId : agentId.value === props.subjectId)
        && selectedDelegationParty.value))
  const paymentFields = reactive(readPaymentRequestFields<FeeLine>({}, { adaptLine: (_line, common) => common, emptyLines: [{ remark: '', amount: 0 }] }))
  const { businessRemark: paymentRemark, payeeName, payeeAccountName, payeeBankCard, payeeBankName, payeeAccountAttribute, payeeAccountHolder, feeLines } = toRefs(paymentFields)
  const paymentEditor = usePaymentRequestFields(paymentFields)
  const { total } = paymentEditor
  const files = ref<BusinessAttachmentFile[]>([]), localError = ref('')
  const counterpartyOptions = computed(() => counterpartyCategory.value === 'CUSTOMER' ? props.customers : counterpartyCategory.value === 'DEPARTMENT' ? props.departments : [])
  const selectedCounterparty = computed(() => counterpartyOptions.value.find(option => option.objectId === counterpartyObjectId.value))
  const selectedAccount = computed(() => props.accounts.find(account => account.accountReferenceId === accountReferenceId.value))
  const ownAccountValid = computed(() => !props.accountsLoading && !financeBankAccountIssue(selectedAccount.value))
  const applicantPayees = computed(() => {
    const personId = props.applicantPersonId || ''
    if (!personId) return []
    return (props.personalPayees || []).filter(payee => payee.personId === personId)
  })
  const selectedUnitPayee = computed(() =>
    (props.unitPayeeOptions || []).find(option =>
      option.category === paymentFields.payeeCounterpartyCategory
      && option.objectId === paymentFields.payeeCounterpartyObjectId))
  const validatedPayeeFields = computed(() => ({
    ...paymentFields,
    ...(paymentFields.payeeType === 'UNIT' && selectedUnitPayee.value
      ? { payeeName: selectedUnitPayee.value.name }
      : {}),
  }))
  const canSave = computed(() => props.kind === 'INCOME'
    ? financeSubjects.unlinkedIncomeAllowed.value && (financeSubjects.selection.secondaryCode !== 'FINANCE_EXPENSE_02' || Number(interestAmount.value) === Number(amount.value)) && validAmount.value && !!remitterName.value.trim() && ownAccountValid.value
    : total.value > 0 && paymentRequestLinesValid(feeLines.value, true))
  watch([()=>financeSubjects.selection.primaryCode,()=>financeSubjects.selection.secondaryCode,amount],()=>{if(props.kind==='INCOME'&&props.mode==='CREATE'&&financeSubjects.selection.primaryCode==='FINANCE_EXPENSE'&&financeSubjects.selection.secondaryCode==='FINANCE_EXPENSE_02')interestAmount.value=amount.value})
  const validationIssues = computed<Record<string, string>>(() => {
    const errors: Record<string, string> = { ...financeSubjects.errors.value }
    if (props.kind === 'INCOME') {
      if (!counterpartyCategory.value) errors.counterpartyCategory = '请选择往来对象类型'
      if (!counterpartyObjectId.value) errors.counterpartyObjectId = '请选择具体往来对象'
      if (!remitterName.value.trim()) errors.remitterName = '请填写实际汇款账户户名'
      if (!ownAccountValid.value) errors.accountReferenceId = '请选择有效且资料完整的本方收款账户'
      if (!Number.isFinite(Number(amount.value)) || Number(amount.value) <= 0) errors.amount = '请填写大于 0 的到账金额'
      const interest = Number(interestAmount.value || 0)
      if(financeSubjects.selection.primaryCode==='FINANCE_EXPENSE'&&financeSubjects.selection.secondaryCode==='FINANCE_EXPENSE_02'&&interest!==Number(amount.value))errors.interestAmount='独立银行利息收款的利息金额须等于到账总额，本金为零'
      if (!Number.isFinite(interest) || interest < 0 || interest > Number(amount.value || 0)) errors.interestAmount = '利息须为非负金额，且不能超过到账金额'
      if (!files.value.length && !props.record?.attachmentIds?.length) errors.receipts = '请上传至少一份到账回单'
      if (props.kind === 'INCOME' && !financeSubjects.unlinkedIncomeAllowed.value && !Object.keys(financeSubjects.errors.value).length) errors.financeSubcategory = '当前科目须关联任务，或不允许无项目普通收款'
    return errors
    }
    if (!applicationDate.value) errors.applicationDate = '请选择申请日期'
    if (!delegationValid.value) {
      const counterpart = delegatedPayment.value ? 'agentId' : 'principalId'
      if (!principalId.value || paymentRole.value === 'DELEGATED_PAYMENT' && principalId.value !== props.subjectId) errors.principalId = '请选择有效的委托方'
      if (!agentId.value || paymentRole.value === 'ENTRUSTED_PAYMENT' && agentId.value !== props.subjectId) errors.agentId = '请选择有效的受托方'
      if (principalId.value && principalId.value === agentId.value) {
        errors.principalId = '委托方与受托方不能相同'
        errors.agentId = '委托方与受托方不能相同'
      }
      if (!selectedDelegationParty.value || props.delegationOptionsLoading || props.delegationOptionsError) errors[counterpart] = '请选择当前可用的委托主体'
    }
    if (!delegatedPayment.value && !ownAccountValid.value) errors.accountReferenceId = '请选择有效且资料完整的本方付款账户'
    if (!feeLines.value.length) errors.feeLines = '请添加至少一条费用明细'
    feeLines.value.forEach((line, index) => {
      if (!line.remark.trim()) errors[`feeLines.${index}.remark`] = '请填写费用内容'
      if (!Number.isFinite(Number(line.amount)) || Number(line.amount) <= 0) errors[`feeLines.${index}.amount`] = '请填写大于 0 的金额'
    })
    Object.assign(errors, financePayeeFieldErrors(validatedPayeeFields.value))
    if (invoiceMode.value === 'INVOICE_FIRST' && !files.value.length && !Number(props.invoiceAttachmentCount))
      errors.invoiceAttachments = props.invoiceAttachmentsError || (props.invoiceAttachmentsLoading ? '正在核验已有申请票据，请稍后重试' : '先票后款须上传申请票据，付款凭证不能代替票据')
    return errors
  })
  const { formRoot, fieldErrors, validate, reset: resetValidation } = useFormSubmitValidation(() => validationIssues.value)
  const title = computed(() => `${props.mode === 'EDIT' ? '编辑' : '新建'}${props.kind === 'INCOME' ? '收款登记' : '请款登记'}`)
  watch(() => [props.kind, props.mode, props.record?.id, props.subjectId] as const, reset, { immediate: true })
  watch(() => props.accountSelectionRevision, (next, previous) => {
    if (next === previous || next === undefined || props.record?.actualAmount != null || props.record?.confirmedByAccountId || props.record?.occurredAt) return
    if (!props.accounts.some(account => account.accountReferenceId === accountReferenceId.value && account.status === 'ACTIVE')) accountReferenceId.value = ''
  })
  watch(() => props.createdCustomer, value => {
    if (!value) return
    counterpartyCategory.value = 'CUSTOMER'
    counterpartyObjectId.value = value.objectId
    newCustomerName.value = ''
    showNewCustomer.value = false
  })
  watch(() => props.createdPayee, value => {
    if (value) pickPayee(value)
  })
  watch(() => props.createdPayeeAccount, value => {
    if (value) pickAccount(value)
  })
  watch(() => props.personalPayees, rows => {
    if (paymentFields.payeeType !== 'APPLICANT' || paymentFields.personalPayeeId) return
    const matched = applicantFinancePayee(rows || [], props.applicantPersonId || '')
    if (matched) selectFinancePersonalPayee(paymentFields, matched)
    else if (props.applicantPersonId) applyApplicantIdentity(paymentFields, props.applicantPersonId, props.applicantName)
  }, { immediate: true })
  watch(() => [paymentFields.payeeType, paymentFields.personalPayeeId, paymentFields.payeeCounterpartyCategory, paymentFields.payeeCounterpartyObjectId] as const, () => {
    emit('payeeChange', {
      payeeType: paymentFields.payeeType,
      personalPayeeId: paymentFields.personalPayeeId,
      payeeCounterpartyCategory: paymentFields.payeeCounterpartyCategory,
      payeeCounterpartyObjectId: paymentFields.payeeCounterpartyObjectId,
    })
  }, { immediate: true })
  function today() { return new Date().toLocaleDateString('sv-SE') }
  function reset() {
    resetValidation()
    manual.value = { ...props.initialDraft?.manual }
    const details = props.record?.details || props.initialDraft?.details || {}
    financeSubjects.reset(details)
    if (!props.record || ['DRAFT', 'RETURNED'].includes(props.record.status)) financeSubjects.normalizeEditable()
    const isEdit = props.mode === 'EDIT' && props.record
    Object.assign(incomeFields, readIncomeRegistrationFields(details, isEdit ? Number(props.record!.requestedAmount || props.record!.amount) : Number(props.initialDraft?.amount || 0)))
    counterpartyCategory.value = String(details.counterpartyCategory || '') as 'CUSTOMER' | 'DEPARTMENT' | ''
    counterpartyObjectId.value = String(details.counterpartyObjectId || '')
    newCustomerName.value = ''
    showNewCustomer.value = false
    accountReferenceId.value = String(details.accountReferenceId || props.record?.accountReferenceId || '')
    applicationDate.value = String(details.applicationDate || today()).slice(0, 10)
    invoiceMode.value = props.record?.invoiceMode || props.initialDraft?.invoiceMode || 'NO_INVOICE'
    principalId.value = String(details.principalSubjectId || '')
    agentId.value = String(details.agentSubjectId || '')
    paymentRole.value = details.entrusted === true || principalId.value && agentId.value
      ? principalId.value === props.subjectId ? 'DELEGATED_PAYMENT' : 'ENTRUSTED_PAYMENT' : 'OWN_PAYMENT'
    Object.assign(paymentFields, readPaymentRequestFields(props.kind === 'PAYMENT' ? details : { ...details, feeLines: [] }, { savedRecord: Boolean(props.record), emptyLines: [{ remark: '', amount: 0 }] }))
    paymentFields.payeeType = financePayeeType(paymentFields.payeeType) || (props.kind === 'PAYMENT' ? 'UNIT' : '')
    if (paymentFields.payeeType === 'UNIT' && !financePayeeType(details.payeeType)) {
      paymentFields.payeeCounterpartyCategory = financeUnitCategory(paymentFields.payeeCounterpartyCategory) || counterpartyCategory.value
      paymentFields.payeeCounterpartyObjectId = paymentFields.payeeCounterpartyObjectId || counterpartyObjectId.value
    }
    if (paymentFields.payeeType === 'APPLICANT' && !paymentFields.payeePersonId)
      applyApplicantIdentity(paymentFields, props.applicantPersonId || '', props.applicantName)
    files.value = [...(props.initialDraft?.files || [])]
    localError.value = ''
  }
  function financeUnitCategory(value: unknown): FinanceUnitCategory | '' {
    return ['AGENT', 'CUSTOMER', 'OWNER', 'DEPARTMENT'].includes(String(value)) ? String(value) as FinanceUnitCategory : ''
  }
  function addLine() { paymentEditor.addLine({ remark: '', amount: 0 }) }
  function removeLine(index: number) { paymentEditor.removeLine(index) }
  function addCustomer() {
    const name = newCustomerName.value.trim()
    if (!name) { localError.value = '请填写品牌客户名称。'; return }
    localError.value = ''
    emit('createCustomer', name)
  }
  function selectFiles(selected: BusinessAttachmentFile[]) {
    localError.value = ''
    files.value.push(...selected)
  }
  function changePayeeType(value: FinancePayeeType | '') {
    markManual('recipient')
    changeFinancePayeeType(paymentFields, value)
    if (value === 'APPLICANT') {
      applyApplicantIdentity(paymentFields, props.applicantPersonId || '', props.applicantName)
      const matched = applicantFinancePayee(props.personalPayees || [], props.applicantPersonId || '')
      if (matched) selectFinancePersonalPayee(paymentFields, matched)
    }
  }
  function pickPayee(payee: FinancePersonalPayee) {
    markManual('recipient')
    selectFinancePersonalPayee(paymentFields, payee)
  }
  function pickAccount(account: FinancePayeeBankAccount) {
    markManual('recipient')
    selectFinancePayeeAccount(paymentFields, account)
  }
  function pickUnitObject(option: FinanceUnitPayeeOption) {
    markManual('recipient')
    selectFinanceUnitObject(paymentFields, option)
  }
  function clearPayeeAccount() {
    markManual('recipient')
    clearFinancePayeeAccount(paymentFields)
  }
  function clearPayeeObject() {
    markManual('recipient')
    clearFinancePayeeObject(paymentFields)
  }
  function changePaymentRole(role: Exclude<FinanceExecutionRole, 'OWN_RECEIPT'>) {
    markManual('parties')
    paymentRole.value = role
    principalId.value = role === 'DELEGATED_PAYMENT' ? props.subjectId || '' : ''
    agentId.value = role === 'ENTRUSTED_PAYMENT' ? props.subjectId || '' : ''
  }
  function createPayee(input: { personId?: string; displayName: string }) { emit('createPayee', input) }
  function createPayeeAccount(input: { accountName: string; bankName: string; accountNumber: string }) {
    emit('createPayeeAccount', input)
  }
  function payload(): RegistrationInput {
    const storedDetails = props.record?.details || props.initialDraft?.details || {}
    const storedAccountReferenceId = String(storedDetails.accountReferenceId || props.record?.accountReferenceId || '')
    // 目录重取期间只沿用同一稳定引用的原快照，不给新选卡补造目录资料。
    const accountSnapshot = selectedAccount.value || (accountReferenceId.value && accountReferenceId.value === storedAccountReferenceId
      ? { accountName: storedDetails.accountName || props.record?.accountName, bankName: storedDetails.bankName || props.record?.bankName,
        maskedAccountNumber: storedDetails.maskedAccountNumber || props.record?.maskedAccountNumber }
      : undefined)
    const delegationParty = selectedDelegationParty.value
    // 实际收款单位只写入 payee 字段，不能覆盖本方请款已有的往来对象。
    const editing = props.mode === 'EDIT' && Boolean(props.record)
    const existingOwnCounterparty = editing
      && storedDetails.entrusted !== true && !(storedDetails.principalSubjectId && storedDetails.agentSubjectId)
      && storedDetails.counterpartyCategory && storedDetails.counterpartyObjectId
      ? {
        counterpartyCategory: storedDetails.counterpartyCategory, counterpartyObjectId: storedDetails.counterpartyObjectId,
        counterpartyObjectName: storedDetails.counterpartyObjectName, counterpartyDepartmentId: storedDetails.counterpartyDepartmentId,
      } : undefined
    const counterpartyName = props.kind === 'INCOME' ? selectedCounterparty.value?.name || ''
      : paymentRole.value !== 'OWN_PAYMENT' ? delegationParty?.name || ''
        : String(existingOwnCounterparty && (existingOwnCounterparty.counterpartyObjectName || props.record?.counterpartyName)
          || financePayeeDisplayName(validatedPayeeFields.value))
    // 编辑请求与原详情合并；撤销原委托时须显式清空它的往来字段。
    const clearedCounterparty = editing
      ? { counterpartyCategory: '', counterpartyObjectId: '', counterpartyObjectName: '', counterpartyDepartmentId: '' }
      : undefined
    const delegatedCounterparty = delegationParty && {
      counterpartyCategory: delegationParty.category, counterpartyObjectId: delegationParty.objectId,
      counterpartyObjectName: delegationParty.name,
      counterpartyDepartmentId: delegationParty.category === 'DEPARTMENT' ? delegationParty.objectId : '',
    }
    const directory = props.kind === 'INCOME'
      ? { counterpartyCategory: counterpartyCategory.value, counterpartyObjectId: counterpartyObjectId.value, counterpartyObjectName: selectedCounterparty.value?.name || '' }
      : (paymentRole.value === 'OWN_PAYMENT' ? existingOwnCounterparty : delegatedCounterparty) ?? clearedCounterparty
    const details: Record<string, unknown> = props.kind === 'INCOME'
      ? { ...directory, remitterName: remitterName.value.trim(), accountReferenceId: accountReferenceId.value, accountName: accountSnapshot?.accountName, bankName: accountSnapshot?.bankName, maskedAccountNumber: maskFinanceAccountNumber(accountSnapshot?.maskedAccountNumber), interestAmount: Number(interestAmount.value || 0).toFixed(2), remark: incomeRemark.value.trim(), linkedTask: false }
      : { ...directory, entrusted: paymentRole.value !== 'OWN_PAYMENT', principalSubjectId: principalId.value, agentSubjectId: agentId.value,
        accountReferenceId: delegatedPayment.value ? '' : accountReferenceId.value, paymentAccountReferenceId: delegatedPayment.value ? '' : accountReferenceId.value, paymentSchemaVersion: 2, applicationDate: applicationDate.value, linkedTask: false, businessRemark: paymentRemark.value.trim(), feeLines: feeLines.value.map(line => ({ remark: line.remark.trim(), amount: Number(line.amount).toFixed(2) })) }
    Object.assign(details, financeSubjects.details())
    if (props.kind === 'PAYMENT') applyFinancePayeeDetails(details, validatedPayeeFields.value)
    return { amount: props.kind === 'PAYMENT' ? total.value : Number(amount.value || 0), counterpartyName, invoiceMode: props.kind === 'PAYMENT' ? invoiceMode.value : 'NO_INVOICE', details, files: [...files.value] }
  }
  function save() { if (canSave.value) { localError.value = ''; emit('save', payload()) } }
  async function submit() {
    if (props.loading) return
    localError.value = ''
    if (!await validate() || props.loading) return
    emit('submit', payload())
  }
  return {
    financeSubjects,
    captureDraft,
    markManual,
    title,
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
    selectFiles,
    files,
    paymentFields,
    applicantPayees,
    payeeName,
    payeeAccountName,
    payeeBankCard,
    payeeBankName,
    payeeAccountAttribute,
    payeeAccountHolder,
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
  }
}
