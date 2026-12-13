import { isBusinessUploadCancelled } from '../../services/documents/businessDocumentUploadCoordinator'
import type { BusinessAttachmentFile } from '../../services/documents/businessFileSelection'
import { documentVersionContentUrl } from '../../services/documents/documentUpload'
import { useOwnLedgerRecordMaintenance } from './useOwnLedgerRecordMaintenance'
import { exportFinanceRows } from '../../services/finance/exportFinanceRows'
import { registeredBankCounterparty, financeCashConfirmationIssue, financeCashConfirmationFieldErrors, financeCashConfirmationResourceIssue } from '../../mappings/financeCashConfirmation'
import { localDateTimeInput, serverNow } from '../../services/serverClock'
import { useFormSubmitValidation, createFormRowKey, type FormFieldErrors } from '../useFormSubmitValidation'
import { usePersonalPayeeMaintenance } from './usePersonalPayeeMaintenance'
import { financeAttachmentType, financeInvoiceAttachmentIssue, financeInvoiceReviewIssue } from '../../mappings/financeAttachmentPolicy'
import { financeRecordNumber, isRetiredIncomeRecord } from '../../mappings/financeRecordPresentation'
import { paymentRequestPayeeComplete, readPaymentRequestFields } from './usePaymentRequestForm'
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRefs, watch, unref } from 'vue'
import { useFinanceAttachmentCorrection } from './useFinanceAttachmentCorrection'
import { uploadFinanceAttachments } from '../../services/finance/saveFinanceRegistration'
import { storeToRefs } from 'pinia'
import { useLoginStore } from '../../stores/login'
import { usePaymentRequest } from './usePaymentRequest'
import { useIncomeRegistration } from './useIncomeRegistration'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { useRoute, useRouter } from 'vue-router'
import type { FinanceKind, FinanceListAction, FinanceRecordViewModel, FinanceRowAction } from '../../types/finance/FinanceModels'
import { financeWorkflowDisplayStatus, statusLabel as lookupStatusLabel, statusOptions, statusTagMeta as lookupStatusTagMeta } from '../../labels/statusCatalog'
import type { BrandBankAccount, BrandFinanceAttachment, BrandFinanceCounterpartyOption, BrandFinanceObligation, BrandFinanceRecord, OwnLedgerApi } from '../../types/finance/OwnLedgerApi'
import type { AccountSetBankAccountContext } from '../../types/finance/AccountSetManagementTypes'
import type { FinanceManualBankAccountInput, FinancePayeeBankAccount, FinancePayeeSelectionKey, FinancePersonalPayee, FinancePersonalPayeeInput, FinanceUnitAccountContext, FinanceUnitCategory, FinanceUnitPayeeOption } from '../../types/finance/FinancePayee'
import type { BrandFinanceDraft, BrandFinanceRegistrationInput, PendingFinancePrimaryTask } from '../../types/finance/OwnLedgerRegistrationTypes'
import { saveBrandFinanceRegistration } from '../../services/finance/saveOwnLedgerRegistration'
import { createOwnLedgerWorkflowAdapter } from './createOwnLedgerWorkflowAdapter'
import { taskAssistanceFinanceType } from '../../mappings/taskAssistanceFinanceType'
import type { BrandTaskAssistance } from '../../types/finance/OwnLedgerAssistance'
import { financePayeeType, financeUnitDirectoryAccountCategory, maskFinanceAccountNumber } from '../../mappings/financePayee'
import type { OwnLedgerWorkspaceOptions } from '../../types/finance/OwnLedgerWorkspaceOptions'
import { isFinanceAccountShareRevokedError } from '../../services/finance/accountShareError'
import { correctedFinanceEvidenceSelection, mergeFinanceConfirmationEvidence, type FinanceEvidenceCorrection } from '../../mappings/financeDocumentEvidence'
import type { FinanceConfirmationEvidence } from '../../types/finance/FinancePaymentConfirmation'
import type { CreateIncomeBankAccount, IncomeBankAccountCreateInput } from '../../types/finance/IncomeRegistrationFormTypes'

/** 品牌本方台账和ADMIN代办共用办理编排；身份和HTTP能力由各门户注入。 */
export function useOwnLedgerWorkspace(dependencies: OwnLedgerWorkspaceOptions) {
const { createBrandFinanceCustomer, financeError, listBrandBankAccounts, listBrandFinanceAttachments, listBrandFinanceDocumentEvidence, listBrandFinanceCounterparties, listBrandFinanceHistory, listBrandFinanceObligationCandidates, listBrandFinanceRecords, listBrandPaymentHistory, brandFinanceAttachmentUrl } = dependencies.api
const getBrandTaskAssistance = dependencies.getTaskAssistance
const brandFinanceAdapter = (kind: FinanceKind) => createOwnLedgerWorkflowAdapter(kind, dependencies.api, dependencies.cacheKey)
type RegistrationInput = BrandFinanceRegistrationInput
type FormAction = { action: 'save-form' | 'submit-form'; row?: BrandFinanceRecord | null; registration: RegistrationInput; draft?: BrandFinanceDraft }
type RecordAction = { action: 'submit' | 'approve' | 'return' | 'invoice-review' | 'attachment' | 'confirm' | 'external-complete'; row: BrandFinanceRecord; approved?: boolean; reason?: string; files?: BusinessAttachmentFile[]; confirmationScope?: { authorizationKey: string; preparation: number } }
type FinanceAction = FormAction | RecordAction
type FinanceDialogMode = Exclude<FinanceRowAction, 'view' | 'edit'>
const route = useRoute(), router = useRouter(), queryClient = useQueryClient()
const { authorizationKey } = storeToRefs(useLoginStore())
const workspace = dependencies.workspace
const { identityQuery: identity, contextsQuery, selectedContext } = dependencies.context
const contextReady = computed(() => Boolean(authorizationKey.value && selectedContext.value))
const kind = computed<FinanceKind>(() => route.path.includes('payment-requests') ? 'PAYMENT' : 'INCOME')
const base = computed(() => route.path.includes('payment-requests') ? `${dependencies.routePrefix}/payment-requests` : `${dependencies.routePrefix}/income-registrations`)
const recordId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const localDrawerId = ref('')
const localDrawerKind = ref<FinanceKind | null>(null)
const isForm = computed(() => (route.path.endsWith('/new') || route.path.endsWith('/edit')))
const isEdit = computed(() => route.path.endsWith('/edit'))
const boundTaskId = ref<string | null>(null)
const pendingPrimaryTask = ref<PendingFinancePrimaryTask | null>(null)
const sourceDraft = ref<BrandFinanceDraft | null>(null)
const sourceDefaultsGeneration = ref(0)
const sourceDraftNotice = ref('')
const sourceValidationError = ref('')
const incompleteTaskBindingMessage = '请选择二级任务，或清除已选的一级任务。'
function resetIncompleteTaskBindingFeedback() {
  if (mutationError.value === incompleteTaskBindingMessage) mutationError.value = ''
}
function copySourceDraft(draft: BrandFinanceDraft): BrandFinanceDraft {
  const details = { ...draft.details }
  if (Array.isArray(details.feeLines)) details.feeLines = details.feeLines.map(line => ({ ...(line as Record<string, unknown>) }))
  return { ...draft, details, files: [...draft.files] }
}
function removeTaskPrefill(draft: BrandFinanceDraft) {
  const before = draft.beforeTaskDefaults
  if (!before) return
  if (before.account !== undefined) {
    draft.details.accountReferenceId = before.account
    draft.details.paymentAccountReferenceId = before.account
  }
  if (before.remitter !== undefined) draft.details.remitterName = before.remitter
  if (before.interest !== undefined) draft.details.interestAmount = before.interest
  if (before.subjects) Object.assign(draft.details, before.subjects)
  if (before.amount !== undefined) {
    draft.amount = before.amount
    if (Array.isArray(draft.details.feeLines) && draft.details.feeLines.length === 1) draft.details.feeLines[0].amount = before.amount.toFixed(2)
  }
  if (before.parties) Object.assign(draft.details, before.parties)
  delete draft.beforeTaskDefaults
}
function bindSourceTask(taskId: string, draft: BrandFinanceDraft) {
  if (!isForm.value || isEdit.value || !canWrite()) return
  if (kind.value === 'PAYMENT' && Array.isArray(draft.details.feeLines) && draft.details.feeLines.length > 1) {
    mutationError.value = '一笔任务来源登记只能关联一个二级任务，请先自行整理费用明细；已填写的内容不会被合并或删除。'
    return
  }
  sourceDraft.value = copySourceDraft(draft)
  if (draft.taskId && draft.taskId !== taskId) removeTaskPrefill(sourceDraft.value)
  sourceDraftNotice.value = ''
  sourceValidationError.value = ''
  resetIncompleteTaskBindingFeedback()
  pendingPrimaryTask.value = null
  boundTaskId.value = taskId
  void router.replace({ path: route.path, query: { ...route.query, taskId } })
}
function clearTaskBinding(draft: BrandFinanceDraft, primary: PendingFinancePrimaryTask | null = null) {
  if (!isForm.value || isEdit.value || !canWrite()) return
  pendingPrimaryTask.value = primary
  resetIncompleteTaskBindingFeedback()
  if (!sourceTaskId.value) {
    if (!primary) sourceDraftNotice.value = ''
    return
  }
  const restored = copySourceDraft(draft)
  removeTaskPrefill(restored)
  delete restored.taskId
  delete restored.typeCode
  for (const key of Object.keys(restored.details)) {
    if (key.startsWith('linkedPrimaryTask') || key.startsWith('linkedTask') || key === 'linkedProjectName' || key === 'sourceIdentity') delete restored.details[key]
  }
  restored.details.linkedTask = false
  const principal = String(restored.details.principalSubjectId || '')
  const agent = String(restored.details.agentSubjectId || '')
  const candidates = new Set(registrationDelegationOptions.value.map(option => option.subjectId))
  if (!candidates.has(principal) || !candidates.has(agent) || principal === agent) {
    restored.details.principalSubjectId = ''
    restored.details.agentSubjectId = ''
    restored.details.entrusted = false
  } else restored.details.entrusted = true
  sourceDraft.value = restored
  sourceDraftNotice.value = primary ? '已清除二级任务，请重新选择；手填内容与待上传附件已保留。' : '任务关联已移除，手填内容与待上传附件已保留。请核对普通登记的往来对象、付款责任方式及账户。'
  sourceValidationError.value = ''
  boundTaskId.value = ''
  void router.replace({ path: route.path, query: { ...route.query, taskId: undefined } })
}
watch(() => route.path, () => { boundTaskId.value = null; pendingPrimaryTask.value = null; sourceDraft.value = null; sourceDraftNotice.value = ''; sourceValidationError.value = '' })
watch([authorizationKey, () => selectedContext.value?.subjectId], ([scope, subjectId], [previousScope, previousSubjectId]) => {
  if (!(previousScope && previousScope !== scope || previousSubjectId && previousSubjectId !== subjectId)) return
  boundTaskId.value = ''; pendingPrimaryTask.value = null; sourceDraft.value = null; sourceDraftNotice.value = ''; sourceValidationError.value = ''
  if (isForm.value && route.query.taskId) void router.replace({ path: route.path, query: { ...route.query, taskId: undefined } })
}, { flush: 'sync' })
const formScopeKey = computed(() => `${authorizationKey.value}:${selectedContext.value?.subjectId || ''}`)
const sourceTaskId = computed(() => isEdit.value || !isForm.value ? '' : boundTaskId.value ?? (typeof route.query.taskId === 'string' ? route.query.taskId : ''))
const activeRecordId = computed(() => localDrawerId.value || recordId.value)
const activeRecordKind = computed(() => localDrawerId.value && localDrawerKind.value ? localDrawerKind.value : kind.value)
const isDetail = computed(() => Boolean(activeRecordId.value) && !isEdit.value)
const isList = computed(() => route.path === base.value || route.path === `${base.value}/records` || isDetail.value)
const currentTitle = computed(() => kind.value === 'PAYMENT' ? '请款' : '收款')
const pageHeading = computed(() => isForm.value ? `${isEdit.value ? '编辑' : '新建'}${currentTitle.value}登记` : isDetail.value ? `${currentTitle.value}记录详情` : `${currentTitle.value}记录`)
const flows = {
  PAYMENT: usePaymentRequest({ adapter: brandFinanceAdapter('PAYMENT'), recordId: computed(() => activeRecordKind.value === 'PAYMENT' ? activeRecordId.value : ''), enabled: computed(() => contextReady.value), listEnabled: computed(() => isList.value && kind.value === 'PAYMENT') }),
  INCOME: useIncomeRegistration({ adapter: brandFinanceAdapter('INCOME'), recordId: computed(() => activeRecordKind.value === 'INCOME' ? activeRecordId.value : ''), enabled: computed(() => contextReady.value), listEnabled: computed(() => isList.value && kind.value === 'INCOME') }),
}
const recordTaskFilter = computed(() => isList.value && typeof route.query.taskId === 'string' ? route.query.taskId : '')
const records = { data: computed(() => {
  const rows = flows[kind.value].recordsQuery.data.value
  return recordTaskFilter.value ? rows?.filter((row: BrandFinanceRecord) => row.taskId === recordTaskFilter.value) : rows
}), isLoading: computed(() => flows[kind.value].recordsQuery.isLoading.value), error: computed(() => flows[kind.value].recordsQuery.error.value), refetch: () => flows[kind.value].recordsQuery.refetch() }
const detailQuery = { data: computed(() => flows[activeRecordKind.value].recordQuery.data.value), error: computed(() => flows[activeRecordKind.value].recordQuery.error.value), isLoading: computed(() => flows[activeRecordKind.value].recordQuery.isLoading.value), refetch: () => flows[activeRecordKind.value].recordQuery.refetch() }
const createBrandFinanceDraft = (input: Parameters<OwnLedgerApi['createBrandFinanceDraft']>[0]) => flows[input.kind].commands.create(input)
const getBrandFinanceRecord = (value: FinanceKind, id: string) => flows[value].readRecord(id)
const updateBrandFinance = (value: FinanceKind, ...args: Parameters<typeof flows.PAYMENT.commands.update>) => flows[value].commands.update(...args)
const submitBrandFinance = (value: FinanceKind, ...args: Parameters<typeof flows.PAYMENT.commands.submit>) => flows[value].commands.submit(...args)
const decideBrandFinance = (value: FinanceKind, ...args: Parameters<typeof flows.PAYMENT.commands.review>) => flows[value].commands.review(...args)
const attachBrandFinance = (value: FinanceKind, id: string, version: number, file: BusinessAttachmentFile, type?: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF') => flows[value].commands.attach(id, version, file, type)
const confirmBrandFinance = (value: FinanceKind, ...args: Parameters<typeof flows.PAYMENT.commands.confirm>) => flows[value].commands.confirm(...args)
const reviewBrandPayment = flows.PAYMENT.commands.invoiceReview
const selected = computed(() => detailQuery.data.value || null)
const assistanceSourceTaskId = computed(() => sourceTaskId.value || (isEdit.value && selected.value?.sourceType === 'TASK_ASSISTANCE' ? selected.value.taskId || '' : ''))
const assistanceTask = useQuery({
  queryKey: computed(() => [dependencies.cacheKey, 'task-assistance', authorizationKey.value, 'detail', assistanceSourceTaskId.value]),
  queryFn: ({ signal }) => getBrandTaskAssistance(assistanceSourceTaskId.value, signal),
  enabled: computed(() => Boolean(contextReady.value && assistanceSourceTaskId.value)), retry: false,
})
const assistanceResolvedTaskId = ref('')
watch(assistanceSourceTaskId, () => { assistanceResolvedTaskId.value = ''; sourceValidationError.value = '' }, { flush: 'sync' })
watch([assistanceSourceTaskId, assistanceTask.data, assistanceTask.error, assistanceTask.isFetching], ([id, task, error, fetching]) => {
  if (id && (task?.sourceIdentity.taskId === id || error && !fetching)) assistanceResolvedTaskId.value = id
}, { immediate: true, flush: 'post' })
const assistanceFormReady = computed(() => Boolean(assistanceSourceTaskId.value && assistanceResolvedTaskId.value === assistanceSourceTaskId.value))
const assistanceCreateAllowed = computed(() => {
  const task = assistanceTask.data.value
  const contract = task && taskAssistanceFinanceType(task.sourceIdentity.taskTypeCode, task.route)
  return Boolean(task && !assistanceTask.error.value && contract?.kind === kind.value && !task.blockedReason && task.allowedActions.includes(contract.action))
})
const assistanceSourceIssue = computed(() => {
  if (isEdit.value) return ''
  if (sourceValidationError.value) return sourceValidationError.value
  if (assistanceTask.error.value) return financeError(assistanceTask.error.value)
  return assistanceCreateAllowed.value ? '' : assistanceTask.data.value?.blockedReason || '当前任务不满足此项财务登记条件。可更换或移除关联，已填写的内容会保留。'
})

const formApplicantPersonId = computed(() => {
  const row = selected.value
  const personId = String(row?.details?.payeePersonId || '').trim()
  if (row?.details?.payeeType === 'APPLICANT' && personId) return personId
  if (row && row.applicantAccountId !== identity.data.value?.accountId) return ''
  return identity.data.value?.personId || ''
})
const formApplicantName = computed(() => {
  const row = selected.value
  if (row?.details?.payeeType === 'APPLICANT' && row.details.payeeName) return String(row.details.payeeName)
  if (row?.applicantName && row.applicantAccountId !== identity.data.value?.accountId) return row.applicantName
  return identity.data.value?.displayName || ''
})
const actionTarget = ref<BrandFinanceRecord | null>(null)
const actionMode = ref<FinanceDialogMode | null>(null)
const returnSource = ref<FinanceListAction['source']>()
const actionDialogVisible = computed({ get: () => actionMode.value !== null, set: (value: boolean) => { if (!value) closeActionDialog() } })
const activeRecord = computed(() => actionTarget.value || selected.value)
const invoiceReviewMode = computed(() => actionMode.value === 'invoice-review' || actionMode.value === 'return'
  && returnSource.value === 'invoice-review')
const invoiceApprovalMode = computed(() => actionMode.value === 'approve' && activeRecord.value?.kind === 'PAYMENT' && activeRecord.value.invoiceMode === 'INVOICE_FIRST')
function canAllocateExistingObligations(row: BrandFinanceRecord) {
  if (row.sourceType === 'TASK_ASSISTANCE' || row.executionRole === 'ENTRUSTED_PAYMENT') return false
  const details = row.details || {}
  const standalonePayment = row.kind === 'PAYMENT' && row.typeCode === 'BRAND_PAYMENT' && !row.taskId
    && details.linkedTask !== true && details.entrusted !== true && financePayeeType(details.payeeType)
    && ![row.counterpartySubjectId, details.counterpartyCategory, details.counterpartyObjectId].some(value => String(value || '').trim())
  return !standalonePayment
}
const confirmationAllocationsAvailable = computed(() => Boolean(activeRecord.value && canAllocateExistingObligations(activeRecord.value)))
const history = useQuery({ queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'history', selected.value?.kind, selected.value?.id]), queryFn: () => selected.value?.kind === 'PAYMENT' ? listBrandPaymentHistory(selected.value.id) : listBrandFinanceHistory(selected.value!.id), enabled: computed(() => isDetail.value && Boolean(selected.value) && contextReady.value), retry: false })
const attachments = useQuery<BrandFinanceAttachment[]>({ queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'attachments', activeRecordKind.value, activeRecordId.value, selected.value?.version]), queryFn: () => listBrandFinanceAttachments(activeRecordKind.value, activeRecordId.value), enabled: computed(() => (isDetail.value || isEdit.value) && Boolean(activeRecordId.value) && contextReady.value), retry: false })
const supplementingIncomeReceipt = computed(() => actionMode.value === 'attachment' && actionTarget.value?.kind === 'INCOME')
const invoiceSupplementMode = computed(() => actionMode.value === 'attachment' && actionTarget.value?.kind === 'PAYMENT')
const actionAttachments = useQuery<BrandFinanceAttachment[]>({ queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'attachments', actionTarget.value?.kind, actionTarget.value?.id, actionTarget.value?.version]), queryFn: () => listBrandFinanceAttachments(actionTarget.value!.kind, actionTarget.value!.id), select: (rows: BrandFinanceAttachment[]) => rows.filter(item => item.attachmentType === (supplementingIncomeReceipt.value ? 'EVIDENCE' : 'INVOICE')), enabled: computed(() => (invoiceReviewMode.value || invoiceApprovalMode.value || supplementingIncomeReceipt.value || invoiceSupplementMode.value) && Boolean(actionTarget.value) && contextReady.value), retry: false })
const invoiceApprovalIssue = computed(() => invoiceApprovalMode.value ? financeInvoiceAttachmentIssue({attachments:actionAttachments.data.value,
  loading:actionAttachments.isFetching.value,error:actionAttachments.error.value ? financeError(actionAttachments.error.value) : ''}) : '')
const invoiceReviewIssue = computed(() => financeInvoiceReviewIssue({record:activeRecord.value,attachments:actionAttachments.data.value,
  loading:actionAttachments.isFetching.value,error:actionAttachments.error.value ? financeError(actionAttachments.error.value) : ''}))
const confirmEvidenceIds = ref<string[]>([]), actionReason = ref(''), actionFiles = ref<BusinessAttachmentFile[]>([]), mutationError = ref('')
const registrationErrorTaskId = ref('')
const availableEvidence = ref<FinanceConfirmationEvidence[]>([])
const confirmationEvidenceLoading = ref(false), confirmationEvidenceError = ref('')
let confirmationPreparation = 0
let pageDisposed = false
onBeforeUnmount(() => { confirmationPreparation += 1; pageDisposed = true })
const confirmation = reactive({ amount: 0, occurredAt: '', accountSource: 'OWN' as 'OWN' | 'OTHER', accountReferenceId: '', accountName: '', bankName: '', maskedAccountNumber: '', otherAccountReason: '', bankTransactionReference: '', counterpartyName: '', counterpartyMaskedAccountNumber: '' })
const accountSelectionRevision = ref(0)
type ExtraBrandBankLine = { amount: number; occurredAt: string; accountSource: 'OWN'|'OTHER'; accountReferenceId: string; accountName: string; bankName: string; maskedAccountNumber: string; otherAccountReason: string; bankTransactionReference: string; counterpartyName: string; counterpartyMaskedAccountNumber: string; evidenceAttachmentIds: string[] }
const extraBankLines = ref<ExtraBrandBankLine[]>([])
const transferTotal = computed(() => Number(confirmation.amount||0)+extraBankLines.value.reduce((sum,line)=>sum+Number(line.amount||0),0))
type BrandAllocationLine = { obligationId: string; amount: number }
const allocationOptions = ref<BrandFinanceObligation[]>([]), allocationLines = ref<BrandAllocationLine[]>([])
const allocationTotal = computed(()=>allocationLines.value.reduce((sum,line)=>sum+Number(line.amount||0),0))
function addBrandAllocation() { allocationLines.value.push({obligationId:'',amount:0}) }
function addBrandBankLine() { extraBankLines.value.push({amount:0,occurredAt:localDateTime(),accountSource:'OWN',accountReferenceId:'',accountName:'',bankName:'',maskedAccountNumber:'',otherAccountReason:'',bankTransactionReference:'',counterpartyName:'',counterpartyMaskedAccountNumber:'',evidenceAttachmentIds:[]}) }
function chooseExtraAccount(line:ExtraBrandBankLine,id:string) { const account=bankAccounts.data.value?.find((item:BrandBankAccount)=>item.accountReferenceId===id); if(account)Object.assign(line,{accountName:account.accountName,bankName:account.bankName,maskedAccountNumber:account.maskedAccountNumber}) }
const bankAccountsKey = computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'bank-accounts', actionMode.value === 'confirm' ? [activeRecord.value?.kind, activeRecord.value?.id, activeRecord.value?.version] : 'registration'])
const bankAccounts = useQuery<BrandBankAccount[]>({
  queryKey: bankAccountsKey,
  queryFn: () => actionMode.value === 'confirm' && activeRecord.value
    ? dependencies.api.listBrandConfirmationBankAccounts(activeRecord.value.kind, activeRecord.value.id)
    : listBrandBankAccounts(),
  enabled: computed(() => (isForm.value || actionMode.value === 'confirm') && contextReady.value),
  refetchOnWindowFocus: () => isForm.value,
  retry: false,
})
const counterpartyCustomers = useQuery<BrandFinanceCounterpartyOption[]>({ queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'counterparties', 'CUSTOMER']), queryFn: () => listBrandFinanceCounterparties('CUSTOMER'), enabled: computed(() => (isForm.value) && contextReady.value), retry: false })
const counterpartyDepartments = useQuery<BrandFinanceCounterpartyOption[]>({ queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'counterparties', 'DEPARTMENT']), queryFn: () => listBrandFinanceCounterparties('DEPARTMENT'), enabled: computed(() => (isForm.value) && contextReady.value), retry: false })
const counterpartyAgents = useQuery<BrandFinanceCounterpartyOption[]>({ queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'counterparties', 'AGENT']), queryFn: () => listBrandFinanceCounterparties('AGENT'), enabled: computed(() => (isForm.value) && contextReady.value), retry: false })
const registrationDelegationOptions = computed<Array<BrandFinanceCounterpartyOption & { subjectId: string }>>(() => {
  const context = selectedContext.value
  const rows: Array<BrandFinanceCounterpartyOption & { subjectId: string }> = context
    ? [{ category: 'AGENT', objectId: context.subjectId, subjectId: context.subjectId, name: context.subjectName, mapped: true }] : []
  for (const option of [...(counterpartyAgents.data.value || []), ...(counterpartyDepartments.data.value || [])]) {
    if (!['AGENT', 'DEPARTMENT'].includes(option.category) || !option.subjectId || option.mapped === false
      || rows.some(row => row.subjectId === option.subjectId)) continue
    rows.push({ ...option, subjectId: option.subjectId })
  }
  return rows
})
const registrationDelegationLoading = computed(() => counterpartyAgents.isFetching.value || counterpartyDepartments.isFetching.value)
const registrationDelegationError = computed(() => {
  const error = counterpartyAgents.error.value || counterpartyDepartments.error.value
  return error ? financeError(error) : ''
})
const createdCustomer = ref<BrandFinanceCounterpartyOption | null>(null)
const payeeSelection = reactive<FinancePayeeSelectionKey>({ payeeType: '', personalPayeeId: '', payeeCounterpartyCategory: '', payeeCounterpartyObjectId: '' })
const counterpartyOwners = useQuery<BrandFinanceCounterpartyOption[]>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'counterparties', 'OWNER']),
  queryFn: () => listBrandFinanceCounterparties('OWNER'),
  enabled: computed(() => isForm.value && contextReady.value && payeeSelection.payeeType === 'UNIT'),
  retry: false,
})
const createdPayee = ref<FinancePersonalPayee | null>(null)
const createdPayeeAccount = ref<FinancePayeeBankAccount | null>(null)
const payeeActionBusy = ref(false)
const payeeActionError = ref('')
let payeeActionSequence = 0
let payeeSelectionRevision = 0
const { canMaintainPayees, canMaintainBankAccounts } = usePersonalPayeeMaintenance({
  cacheKey: dependencies.cacheKey, scopeId: computed(() => selectedContext.value?.departmentId || ''),
  active: computed(() => isForm.value && contextReady.value), readContext: dependencies.api.getFinancePersonalPayeeContext,
})
const payeePersons = useQuery<FinancePersonalPayee[]>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'payee-persons', 'ACTIVE']),
  queryFn: () => dependencies.api.listFinancePersonalPayees('', 'ACTIVE'),
  enabled: computed(() => isForm.value && contextReady.value && ['APPLICANT', 'PERSON'].includes(payeeSelection.payeeType)),
  retry: false,
})
const payeeAccountsKey = computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'payee-accounts', payeeSelection.personalPayeeId])
const payeeAccounts = useQuery<FinancePayeeBankAccount[]>({
  queryKey: payeeAccountsKey,
  queryFn: () => dependencies.api.listFinancePersonalPayeeAccounts(payeeSelection.personalPayeeId),
  enabled: computed(() => isForm.value && contextReady.value && ['APPLICANT', 'PERSON'].includes(payeeSelection.payeeType) && Boolean(payeeSelection.personalPayeeId)),
  retry: false,
})
const payeeUnitOptions = computed<FinanceUnitPayeeOption[]>(() => {
  return [
    ...(counterpartyAgents.data.value || []).map((item: BrandFinanceCounterpartyOption) => ({ ...item, category: 'AGENT' as const })),
    ...(counterpartyCustomers.data.value || []).map((item: BrandFinanceCounterpartyOption) => ({ ...item, category: 'CUSTOMER' as const })),
    ...(counterpartyOwners.data.value || []).map((item: BrandFinanceCounterpartyOption) => ({ ...item, category: 'OWNER' as const })),
    ...(counterpartyDepartments.data.value || []).map((item: BrandFinanceCounterpartyOption) => ({ ...item, category: 'DEPARTMENT' as const })),
  ]
})
const payeeUnitOptionsLoading = computed(() => {
  return counterpartyAgents.isLoading.value || counterpartyCustomers.isLoading.value
    || counterpartyOwners.isLoading.value || counterpartyDepartments.isLoading.value
})
const payeeUnitOptionsError = computed(() => {
  const error = counterpartyAgents.error.value || counterpartyCustomers.error.value
    || counterpartyOwners.error.value || counterpartyDepartments.error.value
  return error ? financeError(error) : ''
})
const payeeUnitAccountKey = computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'payee-unit-account-context', selectedContext.value?.departmentId || '', payeeSelection.payeeCounterpartyCategory, payeeSelection.payeeCounterpartyObjectId] as const)
const payeeUnitAccountContext = useQuery<FinanceUnitAccountContext, Error>({
  queryKey: payeeUnitAccountKey,
  queryFn: ({ queryKey, signal }) => dependencies.api.getFinanceUnitAccountContext(queryKey[5] as FinanceUnitCategory, String(queryKey[6]), signal),
  enabled: computed(() => isForm.value && contextReady.value && payeeSelection.payeeType === 'UNIT'
    && ['CUSTOMER', 'OWNER', 'DEPARTMENT', 'AGENT'].includes(payeeSelection.payeeCounterpartyCategory) && Boolean(payeeSelection.payeeCounterpartyObjectId)),
  retry: false,
})
const selectedPayeeUnitContext = computed(() => {
  const unit: FinanceUnitAccountContext | undefined = payeeUnitAccountContext.data.value
  if (payeeSelection.payeeType !== 'UNIT' || !unit || unit.counterpartyCategory !== payeeSelection.payeeCounterpartyCategory
    || unit.counterpartyObjectId !== payeeSelection.payeeCounterpartyObjectId || unit.departmentId !== selectedContext.value?.departmentId) return undefined
  return unit
})
const canMaintainUnitBankAccounts = computed(() => isForm.value && contextReady.value && !payeeUnitAccountContext.error.value
  && selectedPayeeUnitContext.value?.allowedActions?.includes('CREATE_ACCOUNT') === true)
function onPayeeSelectionChange(selection: FinancePayeeSelectionKey) {
  if (selection.payeeType !== payeeSelection.payeeType || selection.personalPayeeId !== payeeSelection.personalPayeeId
    || selection.payeeCounterpartyCategory !== payeeSelection.payeeCounterpartyCategory || selection.payeeCounterpartyObjectId !== payeeSelection.payeeCounterpartyObjectId) payeeSelectionRevision += 1
  payeeSelection.payeeType = selection.payeeType
  payeeSelection.personalPayeeId = selection.personalPayeeId
  payeeSelection.payeeCounterpartyCategory = selection.payeeCounterpartyCategory
  payeeSelection.payeeCounterpartyObjectId = selection.payeeCounterpartyObjectId
}
async function createPersonalPayee(input: FinancePersonalPayeeInput) {
  if (!canMaintainPayees.value) return
  const scope = authorizationKey.value
  const request = ++payeeActionSequence
  payeeActionBusy.value = true
  payeeActionError.value = ''
  try {
    const created = await dependencies.api.createFinancePersonalPayee(input)
    if (scope !== authorizationKey.value || request !== payeeActionSequence) return
    createdPayee.value = created
    await queryClient.invalidateQueries([dependencies.cacheKey, 'finance', authorizationKey.value, 'payee-persons'])
  } catch (error) {
    if (scope === authorizationKey.value && request === payeeActionSequence) payeeActionError.value = financeError(error)
  } finally {
    if (request === payeeActionSequence) payeeActionBusy.value = false
  }
}
const savePayeeAccountMutation = useMutation(({ input, current }: { input: FinanceManualBankAccountInput; current: () => boolean }) => {
  if (!current()) throw new Error('收款对象或办理范围已变化，请重新选择后保存。')
  const { payeeType, personalPayeeId, payeeCounterpartyCategory, payeeCounterpartyObjectId } = payeeSelection
  const departmentId = selectedContext.value?.departmentId
  if (payeeType === 'UNIT' && canMaintainUnitBankAccounts.value && departmentId && payeeCounterpartyObjectId && financeUnitDirectoryAccountCategory(payeeCounterpartyCategory))
    return dependencies.api.createFinanceUnitPayeeAccount(departmentId, payeeCounterpartyCategory, payeeCounterpartyObjectId, input)
  if (payeeType !== 'UNIT' && canMaintainBankAccounts.value && personalPayeeId) return dependencies.api.createFinancePersonalPayeeAccount(personalPayeeId, input)
  throw new Error('请选择要保存银行卡的收款档案或单位。')
})
async function createPersonalPayeeAccount(input: FinanceManualBankAccountInput) {
  const unit = payeeSelection.payeeType === 'UNIT'
  if (!(unit ? canMaintainUnitBankAccounts.value : canMaintainBankAccounts.value) || payeeActionBusy.value || !canWrite()) return
  const scope = mutationRequestScope()
  const target = payeeSelectionRevision
  const accountKey = unit ? payeeUnitAccountKey.value : payeeAccountsKey.value
  const request = ++payeeActionSequence
  const current = () => !pageDisposed && scope === mutationRequestScope() && request === payeeActionSequence && target === payeeSelectionRevision
  payeeActionBusy.value = true
  payeeActionError.value = ''
  try {
    const created = await savePayeeAccountMutation.mutateAsync({ input, current })
    if (!current()) {
      void queryClient.invalidateQueries(accountKey, { exact: true })
      return
    }
    const update = (rows: FinancePayeeBankAccount[] = []) => [...rows.filter(row => row.accountReferenceId !== created.accountReferenceId), created]
    if (unit) {
      const directory = queryClient.getQueryData<FinanceUnitAccountContext>(accountKey)
      if (directory) queryClient.setQueryData<FinanceUnitAccountContext>(accountKey, { ...directory, accounts: update(directory.accounts) })
    } else {
      queryClient.setQueryData<FinancePayeeBankAccount[]>(accountKey, update)
    }
    createdPayeeAccount.value = created
    void queryClient.invalidateQueries(accountKey)
  } catch (error) {
    if (current()) payeeActionError.value = financeError(error)
  } finally {
    if (request === payeeActionSequence) payeeActionBusy.value = false
  }
}
const writeBlockedReason = computed(() => dependencies.writeBlockedReason?.() || '')
const accountCreateScope = computed(() => JSON.stringify([formScopeKey.value, route.fullPath]))
let accountCreateEpoch = 0
watch(accountCreateScope, () => { accountCreateEpoch += 1 }, { flush: 'sync' })
const createOwnAccountMutation = useMutation(({ input, epoch }: { input: IncomeBankAccountCreateInput; epoch: number }) => {
  if (pageDisposed || epoch !== accountCreateEpoch || !canCreateOwnAccount.value) throw new Error('办理范围已变化，请在当前表单重新新增本方银行卡。')
  return dependencies.api.createBrandBankAccount(input)
})
const ownBankAccountContext = useQuery<AccountSetBankAccountContext, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', authorizationKey.value, 'own-bank-account-context', selectedContext.value?.departmentId]),
  queryFn: ({ signal }) => dependencies.api.getBrandBankAccountContext(signal),
  enabled: computed(() => contextReady.value && isForm.value),
  retry: false,
})
const canCreateOwnAccount = computed(() => {
  const current = selectedContext.value
  const directory: AccountSetBankAccountContext | undefined = ownBankAccountContext.data.value
  const scope = current && directory?.directoryDepartmentId === current.departmentId
    ? directory.bankAccountScopes?.find(row => row.departmentId === current.departmentId && row.financeSubjectId === current.subjectId)
    : undefined
  return contextReady.value && isForm.value && !writeBlockedReason.value && !ownBankAccountContext.error.value
    && (!isEdit.value || selected.value?.allowedActions.includes('EDIT'))
    && scope?.allowedActions?.includes('CREATE_ACCOUNT') === true
})
const createOwnAccount = computed<CreateIncomeBankAccount | undefined>(() => canCreateOwnAccount.value ? saveOwnAccount : undefined)
async function saveOwnAccount(input: IncomeBankAccountCreateInput) {
  if (!canCreateOwnAccount.value || createOwnAccountMutation.isLoading.value) return
  const epoch = accountCreateEpoch
  const key = bankAccountsKey.value
  let saved
  try {
    saved = await createOwnAccountMutation.mutateAsync({ input, epoch })
  } catch (cause) {
    throw new Error(financeError(cause))
  }
  if (pageDisposed || epoch !== accountCreateEpoch) {
    void queryClient.invalidateQueries(key, { exact: true })
    return
  }
  const option = { ...saved, maskedAccountNumber: maskFinanceAccountNumber(saved.maskedAccountNumber) }
  queryClient.setQueryData<BrandBankAccount[]>(key, current => [...(current || []).filter(account => account.accountReferenceId !== saved.accountReferenceId), option])
  void queryClient.invalidateQueries(key, { exact: true })
  return option.accountReferenceId
}
function canWrite() {
  if (!writeBlockedReason.value) return true
  mutationError.value = writeBlockedReason.value
  return false
}
function createCustomer(name: string) { if (canWrite()) directoryMutation.mutate(name) }
const directoryMutation = useMutation<BrandFinanceCounterpartyOption, Error, string>(name => createBrandFinanceCustomer(name), {
  retry: false,
  onSuccess: async option => {
    createdCustomer.value = option
    await queryClient.invalidateQueries([dependencies.cacheKey, 'finance', authorizationKey.value, 'counterparties', 'CUSTOMER'])
    mutationError.value = ''
  },
  onError: error => { mutationError.value = financeError(error) },
})
function currentConfirmationIssue() {
  if (confirmationEvidenceLoading.value) return '正在读取实际收付凭证，请稍候。'
  if (confirmationEvidenceError.value) return confirmationEvidenceError.value
  const bankIssue = financeCashConfirmationIssue(confirmationInput.value)
  if (bankIssue) return bankIssue
  const row = activeRecord.value
  if (!row) return '请重新打开当前记录。'
  if (confirmation.accountSource !== 'OWN' || extraBankLines.value.some(line => line.accountSource !== 'OWN')) return '请选择本方已维护账户。'
  if (allocationLines.value.length && Math.round(allocationTotal.value * 100) !== Math.round(Number(row.requestedAmount) * 100)) return '往来分配合计必须等于本次登记金额。'
  if (new Set(allocationLines.value.map(line => line.obligationId)).size !== allocationLines.value.length) return '同一往来责任不能重复分配。'
  if (allocationLines.value.some(line => !Number.isFinite(line.amount) || line.amount <= 0 || !allocationOptions.value.some(option => option.id === line.obligationId && option.remainingAmount >= line.amount))) return '请选择有效往来责任，分配金额应大于零且不超过未结余额。'
  return ''
}
const confirmationIssue = computed(currentConfirmationIssue)
const confirmationInput = computed(() => ({ confirmation, lines: extraBankLines.value, firstEvidenceIds: confirmEvidenceIds.value,
  accounts: bankAccounts.data.value || [], evidence: availableEvidence.value, accountsLoading: bankAccounts.isFetching.value,
  accountsError: bankAccounts.error.value ? financeError(bankAccounts.error.value) : '', expectedAmount: activeRecord.value ? Number(activeRecord.value.requestedAmount) : undefined,
  now: serverNow }))
const rejectedInvoice = ref(false)
const allocationRowKey = createFormRowKey()
const actionValidation = useFormSubmitValidation(() => {
  const errors: Record<string, string> = {}
  const mode = actionMode.value
  if ((mode === 'return' || mode === 'invoice-review' && rejectedInvoice.value) && !actionReason.value.trim()) errors.reason = '请填写退回原因'
  if (mode === 'attachment') Object.assign(errors, uploadFieldErrors())
  if (mode === 'confirm') {
    Object.assign(errors, financeCashConfirmationFieldErrors(confirmationInput.value))
    allocationLines.value.forEach((line, index) => {
      const prefix = `allocations.${index}.`
      const option = allocationOptions.value.find(item => item.id === line.obligationId)
      if (!option) errors[`${prefix}obligationId`] = '请选择有效的未结清往来责任'
      else if (allocationLines.value.filter(item => item.obligationId === line.obligationId).length > 1) errors[`${prefix}obligationId`] = '同一往来责任不能重复分配'
      if (!Number.isFinite(line.amount) || line.amount <= 0) errors[`${prefix}amount`] = '分配金额须大于0'
      else if (option && line.amount > option.remainingAmount) errors[`${prefix}amount`] = '分配金额不能超过未结余额'
    })
    if (allocationLines.value.length && Math.round(allocationTotal.value * 100) !== Math.round(Number(activeRecord.value?.requestedAmount) * 100)) errors.allocationTotal = '往来分配合计必须等于本次登记金额'
  }
  return errors as FormFieldErrors
})
const uploadValidation = useFormSubmitValidation(uploadFieldErrors)
const maySubmitWithReceipt = (row: BrandFinanceRecord | null | undefined) => row?.kind === 'INCOME' && row.allowedActions.includes('SUBMIT')
const canUseSavedReceipt = computed(() => supplementingIncomeReceipt.value && maySubmitWithReceipt(actionTarget.value)
  && !actionAttachments.error.value && Boolean(actionAttachments.data.value?.length))
function uploadFieldErrors(): FormFieldErrors {
  return !actionFiles.value.length && !canUseSavedReceipt.value ? { 'upload.file': '请选择需要上传的材料' } : {}
}
const actionFormRoot = actionValidation.formRoot, actionFieldErrors = actionValidation.fieldErrors
const uploadFormRoot = uploadValidation.formRoot, uploadFieldError = uploadValidation.fieldErrors
watch([actionMode, () => activeRecord.value?.id, authorizationKey, () => actionDialogVisible.value], () => { actionValidation.reset(); uploadValidation.reset(); rejectedInvoice.value = false })
const actionDialogTitle = computed(() => {
  const row = activeRecord.value
  if (actionMode.value === 'external-complete') return row?.kind === 'INCOME' ? '确认委托收款完成' : '确认委托完成'
  if (actionMode.value === 'submit') return row?.kind === 'INCOME' ? '提交收款登记' : '提交请款'
  if (actionMode.value === 'approve') return row?.kind === 'INCOME' ? '收款审核' : '请款审核'
  if (actionMode.value === 'return') return row?.kind === 'INCOME' ? '退回收款登记' : '退回请款'
  if (actionMode.value === 'invoice-review') return '票据审核'
  if (actionMode.value === 'attachment') return row?.kind === 'INCOME' ? '补充到账回单' : row?.status === 'TICKET_PENDING' ? '补充申请票据' : '上传付款凭证'
  if (actionMode.value === 'confirm') return row?.kind === 'INCOME' ? '确认实际到账' : '确认实际付款'
  return '办理财务记录'
})
const actionConfirmText = computed(() => actionMode.value === 'submit' ? '确认提交' : actionMode.value === 'approve' ? '审核通过' : actionMode.value === 'return' ? '确认退回' : actionMode.value === 'attachment' ? (maySubmitWithReceipt(activeRecord.value) ? '提交' : '确认上传') : actionMode.value === 'confirm' ? (activeRecord.value?.kind === 'INCOME' ? '确认到账' : '确认付款') : '确认')
const actionConfirmDisabled = computed(() => mutation.isLoading.value || Boolean(writeBlockedReason.value || invoiceApprovalIssue.value) || invoiceReviewMode.value && Boolean(invoiceReviewIssue.value) || actionMode.value === 'confirm' && Boolean(confirmationEvidenceLoading.value || confirmationEvidenceError.value || financeCashConfirmationResourceIssue(confirmationInput.value))
  || supplementingIncomeReceipt.value && maySubmitWithReceipt(actionTarget.value) && !actionFiles.value.length
    && Boolean(actionAttachments.isFetching.value || actionAttachments.error.value))
const handledAccountShareErrors = new WeakSet<object>()
let accountShareRecoveryToken = 0
function accountShareGuidance(message: string, target: 'form' | 'confirmation') {
  return target === 'confirmation'
    ? `${message} 当前财务事实已进入收付确认，原账户快照不会被自动改写；如需变更账户，请按原退回修改流程办理。`
    : message
}
/** 仅账户共享撤销这一明确 403 才刷新当前可信 scope 的品牌本方候选，并清掉失效引用与快照。 */
async function handleAccountShareRevoked(cause: unknown, target: 'form' | 'confirmation') {
  if (!isFinanceAccountShareRevokedError(cause)) return false
  const message = financeError(cause)
  mutationError.value = message
  if (typeof cause === 'object' && cause) {
    if (handledAccountShareErrors.has(cause)) return true
    handledAccountShareErrors.add(cause)
  }
  const token = ++accountShareRecoveryToken
  const scope = authorizationKey.value
  const currentRecordId = activeRecordId.value
  const currentActionMode = actionMode.value
  const currentRoute = route.fullPath
  const contextId = [selectedContext.value?.departmentId || '', selectedContext.value?.subjectId || ''].join('\u0000')
  try {
    await unref(bankAccounts.refetch)()
  } catch {
    // 保留原错误提示；候选刷新失败时不能清空现有输入。
  }
  const nextContextId = [selectedContext.value?.departmentId || '', selectedContext.value?.subjectId || ''].join('\u0000')
  if (token !== accountShareRecoveryToken || scope !== authorizationKey.value || contextId !== nextContextId || currentRecordId !== activeRecordId.value || currentActionMode !== actionMode.value || currentRoute !== route.fullPath || pageDisposed || bankAccounts.error.value) return true
  const activeIds = new Set((bankAccounts.data.value || [])
    .filter((account: BrandBankAccount) => account.status === 'ACTIVE')
    .map((account: BrandBankAccount) => account.accountReferenceId))
  if (target === 'form') {
    accountSelectionRevision.value += 1
  } else {
    if (confirmation.accountReferenceId && !activeIds.has(confirmation.accountReferenceId)) {
      confirmation.accountReferenceId = ''
      confirmation.accountName = ''
      confirmation.bankName = ''
      confirmation.maskedAccountNumber = ''
    }
    for (const line of extraBankLines.value) {
      if (line.accountSource !== 'OWN' || !line.accountReferenceId || activeIds.has(line.accountReferenceId)) continue
      line.accountReferenceId = ''
      line.accountName = ''
      line.bankName = ''
      line.maskedAccountNumber = ''
    }
  }
  mutationError.value = accountShareGuidance(message, target)
  return true
}
// 请求发起时冻结页面范围，迟到成功或失败不能写入后来打开的草稿。
let mutationPageEpoch = 0
const mutationPageIdentity = () => JSON.stringify([authorizationKey.value, selectedContext.value?.departmentId, selectedContext.value?.subjectId, route.fullPath, activeRecordId.value, actionMode.value])
watch(mutationPageIdentity, () => { mutationPageEpoch += 1 }, { flush: 'sync' })
watch([mutationPageIdentity, assistanceSourceTaskId], () => {
  if (!registrationErrorTaskId.value) return
  registrationErrorTaskId.value = ''
  mutationError.value = ''
}, { flush: 'sync' })
const mutationRequestScope = () => `${mutationPageEpoch}:${mutationPageIdentity()}`
const sourceDefaultsChanged = '关联任务的自动填写来源已变化，请刷新后重新核对'
function applyChangedTaskSource(draft: BrandFinanceDraft, latest: BrandTaskAssistance) {
  const restored = copySourceDraft(draft)
  removeTaskPrefill(restored)
  sourceDraft.value = restored
  queryClient.setQueryData([dependencies.cacheKey, 'task-assistance', authorizationKey.value, 'detail', latest.sourceIdentity.taskId], latest)
  sourceDefaultsGeneration.value += 1
}
const mutation = useMutation<BrandFinanceRecord, Error, FinanceAction, string>(async input => {
  const requestScope = mutationRequestScope()
  if (input.action === 'save-form' || input.action === 'submit-form') {
    const scope = authorizationKey.value
    const registrationKind = kind.value
    const id = !input.row ? input.registration.taskId : undefined
    const revision = input.registration.details.sourceDefaultsRevision
    const current = () => !pageDisposed && mutationRequestScope() === requestScope && id === sourceTaskId.value
    let refreshed = false
    let savedDraft: BrandFinanceRecord | undefined
    try {
      if (id) {
        const latest = await getBrandTaskAssistance(id)
        if (!current() || latest.sourceIdentity.taskId !== id) throw new Error('当前身份或任务关联已变化，请重新核对后保存。')
        queryClient.setQueryData([dependencies.cacheKey, 'task-assistance', scope, 'detail', id], latest)
        const contract = taskAssistanceFinanceType(latest.sourceIdentity.taskTypeCode, latest.route)
        if (!contract || contract.kind !== registrationKind || contract.typeCode !== input.registration.typeCode || latest.blockedReason || !latest.allowedActions.includes(contract.action)) {
          sourceValidationError.value = latest.blockedReason || '当前任务已不满足此项财务登记条件。可更换或移除关联，已填写的内容会保留。'
          throw new Error(sourceValidationError.value)
        }
        sourceValidationError.value = ''
        if (revision && latest.sourceDefaultsRevision !== revision && input.draft) {
          applyChangedTaskSource(input.draft, latest)
          refreshed = true
          throw new Error('关联任务的自动填写来源已更新，请核对当前表单后重新保存。')
        }
      }
      return await saveBrandFinanceRegistration(registrationKind, input.registration, {
        attachBrandFinance, getBrandFinanceRecord, submitBrandFinance, updateBrandFinance,
        createBrandFinanceDraft: async draft => { const row = await createBrandFinanceDraft(draft); savedDraft = row; return row },
      }, input.row, input.action === 'submit-form')
    } catch (error) {
      if (!refreshed && !savedDraft && id && revision && input.draft && current() && financeError(error).includes(sourceDefaultsChanged)) {
        const latest = await getBrandTaskAssistance(id).catch(() => null)
        if (latest && current() && latest.sourceIdentity.taskId === id) {
          applyChangedTaskSource(input.draft, latest)
          throw new Error('关联任务的自动填写来源已更新，请核对当前表单后重新保存。')
        }
      }
      if (!pageDisposed && requestScope === mutationRequestScope() && savedDraft?.sourceType === 'TASK_ASSISTANCE' && scope && scope === authorizationKey.value) {
        // 当前请求主动转入已存草稿，先保留失败原因；跳转后旧请求回调仍按原范围隔离。
        mutationError.value = isBusinessUploadCancelled(error) ? '' : financeError(error)
        await router.replace(`${pathFor(savedDraft.kind)}/${encodeURIComponent(savedDraft.id)}/edit`)
      }
      throw error
    }
  }
  const row = input.row!
  if (input.action === 'approve' && invoiceApprovalIssue.value) throw new Error(invoiceApprovalIssue.value)
  if ((input.action === 'invoice-review' || input.action === 'return' && invoiceReviewMode.value) && invoiceReviewIssue.value) throw new Error(invoiceReviewIssue.value)
  if (input.action === 'external-complete') {
    if (row.kind === 'INCOME') return flows.INCOME.commands.externalIncomeComplete(row.id, { version: row.version || 0 })
    return flows.PAYMENT.commands.externalComplete(row.id, { version: row.version || 0, completionKey: `delegated:${row.id}:${row.version || 0}` })
  }
  if (input.action === 'submit') return submitBrandFinance(row.kind, row.id, row.version || 0)
  if (input.action === 'return') {
    if (!input.reason?.trim()) throw new Error('请填写退回原因。')
    switch (returnSource.value) {
      case 'income-confirm': return flows.INCOME.commands.returnIncome(row.id, row.version || 0, input.reason)
      case 'payment-return': return flows.PAYMENT.commands.returnPayment(row.id, row.version || 0, input.reason)
      case 'invoice-review': return reviewBrandPayment(row.id, row.version || 0, false, input.reason)
      case 'department-review': return decideBrandFinance(row.kind, row.id, row.version || 0, false, input.reason)
      default: throw new Error('无法确定退回节点，请刷新记录后重试。')
    }
  }
  if (input.action === 'approve') return decideBrandFinance(row.kind, row.id, row.version || 0, true, input.reason || '')
  if (input.action === 'invoice-review') return reviewBrandPayment(row.id, row.version || 0, Boolean(input.approved), input.reason || '')
  if (input.action === 'attachment') {
    const submitWithReceipt = maySubmitWithReceipt(row) && !input.confirmationScope
    const preparation = confirmationPreparation
    const stillCurrent = () => !pageDisposed && requestScope === mutationRequestScope()
      && preparation === confirmationPreparation && actionTarget.value?.id === row.id
    const latest = await getBrandFinanceRecord(row.kind, row.id)
    const attachmentType = financeAttachmentType(latest)
    if (!attachmentType) throw new Error('当前节点不允许补传附件；收款回单需退回申请人补充，票据和付款凭证须从对应节点办理。')
    if (submitWithReceipt && !maySubmitWithReceipt(latest)) throw new Error('当前收款登记已无法提交，请刷新列表核对办理状态。')
    let receiptRecord: BrandFinanceRecord | undefined
    try {
      const ready = await uploadFinanceAttachments(latest, input.files || [], {
        upload: async (current, file) => {
          if (!stillCurrent()) throw new Error('当前办理记录已切换，请重新打开后继续。')
          const version = await attachBrandFinance(row.kind, row.id, current.version || 0, file, attachmentType)
          if (stillCurrent()) {
            actionFiles.value = actionFiles.value.filter(candidate => candidate !== file)
            if (submitWithReceipt && !actionFiles.value.length) receiptRecord = { ...current, version }
          }
        },
        reload: () => getBrandFinanceRecord(row.kind, row.id),
      })
      if (!submitWithReceipt || !stillCurrent()) return ready
      receiptRecord = ready
      return await submitBrandFinance(ready.kind, ready.id, ready.version || 0)
    } catch (error) {
      if (!receiptRecord) throw error
      const message = `回单已关联，提交失败。${financeError(error)}`
      if (stillCurrent()) {
        actionTarget.value = receiptRecord
        actionMode.value = 'submit'
        mutationError.value = message
      }
      throw new Error(message, { cause: error })
    }
  }
  const issue = currentConfirmationIssue()
  if (issue) throw new Error(issue)
  const account = confirmation.accountSource === 'OWN' ? bankAccounts.data.value?.find((item: BrandBankAccount) => item.accountReferenceId === confirmation.accountReferenceId) : undefined
  const first={amount:Number(confirmation.amount),accountReferenceId:account?.accountReferenceId||null,accountName:account?.accountName||confirmation.accountName.trim(),bankName:account?.bankName||confirmation.bankName.trim(),maskedAccountNumber:maskFinanceAccountNumber(account?.maskedAccountNumber||confirmation.maskedAccountNumber.trim()),occurredAt:new Date(confirmation.occurredAt).toISOString(),bankTransactionReference:confirmation.bankTransactionReference.trim(),counterpartyName:confirmation.counterpartyName.trim(),counterpartyMaskedAccountNumber:maskFinanceAccountNumber(confirmation.counterpartyMaskedAccountNumber.trim()),evidenceAttachmentIds:confirmEvidenceIds.value,accountSource:confirmation.accountSource,otherAccountReason:confirmation.accountSource==='OTHER'?confirmation.otherAccountReason.trim():''}
  const rest=extraBankLines.value.map(line=>{const a=line.accountSource==='OWN'?bankAccounts.data.value?.find((item:BrandBankAccount)=>item.accountReferenceId===line.accountReferenceId):undefined;return {amount:Number(line.amount),accountReferenceId:a?.accountReferenceId||null,accountName:a?.accountName||line.accountName.trim(),bankName:a?.bankName||line.bankName.trim(),maskedAccountNumber:maskFinanceAccountNumber(a?.maskedAccountNumber||line.maskedAccountNumber.trim()),occurredAt:new Date(line.occurredAt).toISOString(),bankTransactionReference:line.bankTransactionReference.trim(),counterpartyName:line.counterpartyName.trim(),counterpartyMaskedAccountNumber:maskFinanceAccountNumber(line.counterpartyMaskedAccountNumber.trim()),evidenceAttachmentIds:line.evidenceAttachmentIds,accountSource:line.accountSource,otherAccountReason:line.accountSource==='OTHER'?line.otherAccountReason.trim():''}})
  const bankTransactions=[first,...rest]
  const allEvidence=[...new Set(bankTransactions.flatMap(line=>line.evidenceAttachmentIds))]
  return confirmBrandFinance(row.kind, row.id, {
    version: row.version || 0,
    amount: Number(row.requestedAmount),
    accountReferenceId: bankTransactions.length===1?first.accountReferenceId:null,
    accountName: bankTransactions.length===1?first.accountName:'多笔银行流水',
    bankName: bankTransactions.length===1?first.bankName:'详见银行流水明细',
    maskedAccountNumber: bankTransactions.length===1?first.maskedAccountNumber:'详见银行流水明细',
    evidenceAttachmentIds: allEvidence,
    occurredAt: bankTransactions.map(line=>line.occurredAt).sort()[0],
    accountSource: confirmation.accountSource,
    otherAccountReason: confirmation.accountSource === 'OTHER' ? confirmation.otherAccountReason.trim() : '',
    bankTransactions,
    obligationAllocations: allocationLines.value.map(line=>({obligationId:line.obligationId,amount:Number(line.amount)})),
  })
}, {
  retry: false,
  onMutate: mutationRequestScope,
  onSuccess: async (row, input, requestScope) => {
    if (pageDisposed || requestScope !== mutationRequestScope()) return
    if (input.action === 'attachment' && input.confirmationScope) {
      const scope = input.confirmationScope
      const stillCurrent = () => !pageDisposed && actionMode.value === 'confirm' && actionTarget.value?.id === row.id
        && actionTarget.value?.kind === row.kind && scope.authorizationKey === authorizationKey.value && scope.preparation === confirmationPreparation
      if (!stillCurrent()) return
      actionTarget.value = row
      confirmationEvidenceLoading.value = true
      confirmationEvidenceError.value = ''
      try {
        const evidence = await readConfirmationEvidence(row, scope.authorizationKey)
        if (!stillCurrent()) return
        applyConfirmationEvidence(evidence)
        actionFiles.value = []
        uploadValidation.reset()
        mutationError.value = ''
      } catch (error) { if (stillCurrent()) failConfirmationEvidence(error) }
      finally { if (stillCurrent()) confirmationEvidenceLoading.value = false }
      return
    }
    closeActionDialog()
    mutationError.value = ''
    if (input.action === 'save-form' || input.action === 'submit-form') {
      await router.replace(`${pathFor(row.kind)}/${encodeURIComponent(row.id)}`)
    }
  },
  onError: (error, input, requestScope) => {
    if (isBusinessUploadCancelled(error)) return
    if (pageDisposed || requestScope !== mutationRequestScope()) return
    if (input.action === 'attachment' && input.confirmationScope && (input.confirmationScope.authorizationKey !== authorizationKey.value || input.confirmationScope.preparation !== confirmationPreparation)) return
    if ((input.action === 'save-form' || input.action === 'submit-form') && kind.value === 'INCOME') {
      const taskId = input.registration.taskId || input.row?.taskId
      if (taskId && taskId === assistanceSourceTaskId.value) registrationErrorTaskId.value = taskId
    }
    mutationError.value = financeError(error)
    void handleAccountShareRevoked(error, input.action === 'confirm' ? 'confirmation' : 'form')
  },
})
const listState = computed<'loading' | 'error' | 'ready'>(() => records.isLoading.value ? 'loading' : records.error.value ? 'error' : 'ready')
const recordError = computed(() => financeError(detailQuery.error.value || records.error.value))
const recordDrawer = computed({ get: () => isDetail.value, set: (value: boolean) => {
  if (value) return
  closeActionDialog()
  if (localDrawerId.value) { localDrawerId.value = ''; localDrawerKind.value = null }
  else if (recordId.value && isDetail.value) void router.replace(`${base.value}/records`)
} })
watch(() => route.fullPath, () => closeActionDialog())
watch([authorizationKey, () => selectedContext.value?.departmentId], () => {
  payeeActionSequence += 1
  payeeActionBusy.value = false
  payeeActionError.value = ''
  createdPayee.value = null
  createdPayeeAccount.value = null
  closeActionDialog()
}, { flush: 'sync' })
watch(() => route.path, path => {
  if (!localDrawerId.value) return
  const listPath = pathFor(localDrawerKind.value || kind.value)
  if (path !== listPath && path !== `${listPath}/records`) { localDrawerId.value = ''; localDrawerKind.value = null }
})
function pathFor(value: FinanceKind) { return value === 'PAYMENT' ? `${dependencies.routePrefix}/payment-requests` : `${dependencies.routePrefix}/income-registrations` }
function createRegistration(value: FinanceKind) { void router.push({ path: `${pathFor(value)}/new`, query: recordTaskFilter.value ? { taskId: recordTaskFilter.value } : {} }) }
function localDateTime() { return localDateTimeInput(serverNow(), 'minute') }
function statusLabel(status: string) { return lookupStatusLabel('brand.finance', status) }
function money(value: number | null | undefined) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function brandRecord(row: FinanceRecordViewModel): BrandFinanceRecord {
  return (records.data.value || []).find((item: BrandFinanceRecord) => item.id === row.id) || row as BrandFinanceRecord
}
function openRecord(row: FinanceRecordViewModel) {
  if (!recordId.value && !isEdit.value && (route.path === base.value || route.path === `${base.value}/records`)) {
    localDrawerId.value = row.id
    localDrawerKind.value = row.kind
    return
  }
  void router.push(`${pathFor(row.kind)}/${encodeURIComponent(row.id)}`)
}
function operateOnRecord(payload: { record: FinanceRecordViewModel; action: FinanceRowAction; source?: FinanceListAction['source'] }) {
  const row = brandRecord(payload.record)
  if (payload.action === 'view') { openRecord(row); return }
  if (payload.action === 'edit') { editRecord(row); return }
  void openCommand(row, payload.action, payload.source)
}
function editRecord(row: BrandFinanceRecord) { mutationError.value = ''; localDrawerId.value = ''; localDrawerKind.value = null; void router.push(`${pathFor(row.kind)}/${encodeURIComponent(row.id)}/edit`) }
function cancelForm() { void router.push(isEdit.value && recordId.value ? `${base.value}/${encodeURIComponent(recordId.value)}` : base.value) }
function persistRegistration(action: FormAction['action'], input: RegistrationInput, draft?: BrandFinanceDraft) {
  if (!canWrite()) return
  if (pendingPrimaryTask.value) {
    mutationError.value = incompleteTaskBindingMessage
    return
  }
  registrationErrorTaskId.value = ''
  mutationError.value = ''
  mutation.mutate({ action, row: isEdit.value ? selected.value : null, registration: input, draft })
}
function saveRegistration(input: RegistrationInput, draft?: BrandFinanceDraft) { persistRegistration('save-form', input, draft) }
function submitRegistration(input: RegistrationInput, draft?: BrandFinanceDraft) { persistRegistration('submit-form', input, draft) }
function closeActionDialog() {
  confirmationPreparation += 1
  actionMode.value = null
  returnSource.value = undefined
  actionTarget.value = null
  actionReason.value = ''
  actionFiles.value = []
  availableEvidence.value = []
  confirmationEvidenceLoading.value = false
  confirmationEvidenceError.value = ''
  confirmEvidenceIds.value = []
  extraBankLines.value = []
}
async function openCommand(row: BrandFinanceRecord, action: FinanceDialogMode, source?: FinanceListAction['source']) {
  confirmationPreparation += 1
  actionTarget.value = row
  returnSource.value = action === 'return' ? source : undefined
  actionReason.value = ''
  actionFiles.value = []
  mutationError.value = ''
  if (action === 'confirm') { await openConfirm(row); return }
  actionMode.value = action
}
async function confirmCommand(approved?: boolean) {
  const row = activeRecord.value
  const action = actionMode.value
  const requestScope = mutationRequestScope()
  if (!row || !action || !canWrite() || actionConfirmDisabled.value) return
  rejectedInvoice.value = approved === false
  if (!await actionValidation.validate()) return
  if (pageDisposed || requestScope !== mutationRequestScope() || row.id !== activeRecord.value?.id || action !== actionMode.value || !canWrite() || actionConfirmDisabled.value) return
  if (action === 'submit' && row.kind === 'PAYMENT' && row.sourceType !== 'TASK_ASSISTANCE') {
    const details = row.details || {}
    if (!paymentRequestPayeeComplete(readPaymentRequestFields(details, { savedRecord: true }))) {
      mutationError.value = '请先修改并补全收款账户，再提交请款。'
      return
    }
  }
  if (action === 'confirm') {
    const issue = currentConfirmationIssue()
    if (issue) { mutationError.value = issue; return }
    mutation.mutate({ action, row })
  } else mutation.mutate({ action, row, reason: actionReason.value.trim(), approved, files: actionFiles.value })
}
async function uploadConfirmationEvidence() {
  const row = activeRecord.value
  const requestScope = mutationRequestScope()
  if (!row || actionMode.value !== 'confirm' || mutation.isLoading.value || !canWrite()) return
  if (!await uploadValidation.validate()) return
  if (pageDisposed || requestScope !== mutationRequestScope() || mutation.isLoading.value || !canWrite()) return
  mutation.mutate({ action: 'attachment', row, files: [...actionFiles.value], confirmationScope: { authorizationKey: authorizationKey.value, preparation: confirmationPreparation } })
}
async function openConfirm(row: BrandFinanceRecord) {
  if (!row) return
  const preparation = confirmationPreparation
  const scope = authorizationKey.value
  const stillCurrent = () => Boolean(scope && scope === authorizationKey.value && contextReady.value
    && preparation === confirmationPreparation && actionTarget.value?.id === row.id && actionTarget.value?.kind === row.kind)
  confirmation.amount = Number(row.requestedAmount)
  confirmation.accountSource = 'OWN'
  confirmation.accountReferenceId = ''
  confirmation.accountName = ''
  confirmation.bankName = ''
  confirmation.maskedAccountNumber = ''
  confirmation.otherAccountReason = ''
  confirmation.bankTransactionReference = ''
  Object.assign(confirmation, registeredBankCounterparty(row.kind, row.details))
  extraBankLines.value=[]
  allocationLines.value=[];allocationOptions.value=[]
  availableEvidence.value=[];confirmEvidenceIds.value=[]
  confirmationEvidenceLoading.value = true
  confirmationEvidenceError.value = ''
  try {
    const [evidence, options] = await Promise.all([
      readConfirmationEvidence(row, scope),
      queryClient.fetchQuery([dependencies.cacheKey,'finance',scope,'confirmation-obligations',row.kind,row.id,row.version],
        ({ signal }) => !canAllocateExistingObligations(row) ? Promise.resolve([] as BrandFinanceObligation[]) : listBrandFinanceObligationCandidates({counterpartyKind:String(row.details?.counterpartyCategory||''),counterpartyId:String(row.details?.counterpartyObjectId||''),direction:row.kind==='INCOME'?'INCOME':'OUTFLOW',state:'OPEN'}, signal), { staleTime: 0, retry: false }),
    ])
    if (!stillCurrent()) return
    const latest = await getBrandFinanceRecord(row.kind, row.id)
    if (!stillCurrent()) return
    if (latest.version !== row.version) throw new Error('记录已被其他人更新，请刷新后重试。')
    if (!latest.allowedActions.includes(row.kind === 'INCOME' ? 'INCOME_CONFIRM' : 'PAYMENT_CONFIRM'))
      throw new Error('当前记录没有此操作权限，请刷新后重试。')
    if (row.kind === 'PAYMENT' && latest.status !== 'AWAITING_PAYMENT')
      throw new Error('请款尚未完成主管与票据审核，不能直接确认付款。')
    confirmation.occurredAt = localDateTime()
    confirmation.accountReferenceId = String(latest.details?.accountReferenceId ?? latest.details?.paymentAccountReferenceId ?? latest.accountReferenceId ?? '')
    availableEvidence.value=evidence
    confirmEvidenceIds.value = availableEvidence.value.map(item=>item.attachmentId)
    allocationOptions.value=options
    const source=allocationOptions.value.find(item=>item.sourceRecordId===row.id)
    allocationLines.value=source?[{obligationId:source.id,amount:Number(row.requestedAmount)}]:[]
    mutationError.value = ''
    actionMode.value = 'confirm'
  } catch (error) { if (stillCurrent()) failConfirmationEvidence(error) }
  finally { if (stillCurrent()) confirmationEvidenceLoading.value = false }
}
async function readConfirmationEvidence(row: BrandFinanceRecord, scope: string) {
  const departmentId = selectedContext.value?.departmentId
  const [rows, documents] = await Promise.all([
    queryClient.fetchQuery([dependencies.cacheKey, 'finance', scope, 'attachments', row.kind, row.id, row.version],
      () => listBrandFinanceAttachments(row.kind, row.id), { staleTime: 0, retry: false }),
    queryClient.fetchQuery([dependencies.cacheKey, 'finance', scope, 'document-evidence', row.kind, row.id, row.version],
      () => listBrandFinanceDocumentEvidence(row.kind, row.id), { staleTime: 0, retry: false }),
  ])
  const evidenceType = row.kind === 'INCOME' ? 'EVIDENCE' : 'PAYMENT_PROOF'
  return mergeFinanceConfirmationEvidence(
    rows.filter(item => item.attachmentType === evidenceType),
    documents.filter(item => item.attachmentType === evidenceType),
    departmentId,
  )
}
function applyConfirmationEvidence(evidence: FinanceConfirmationEvidence[], correction?: FinanceEvidenceCorrection) {
  const previousIds = new Set(availableEvidence.value.map(item => item.attachmentId))
  const validIds = new Set(evidence.map(item => item.attachmentId))
  availableEvidence.value = evidence
  if (correction) {
    confirmEvidenceIds.value = correctedFinanceEvidenceSelection(confirmEvidenceIds.value, validIds, correction)
    extraBankLines.value.forEach(line => { line.evidenceAttachmentIds = correctedFinanceEvidenceSelection(line.evidenceAttachmentIds, validIds, correction) })
    return
  }
  confirmEvidenceIds.value = [...new Set([...confirmEvidenceIds.value.filter(id => validIds.has(id)), ...evidence.filter(item => !previousIds.has(item.attachmentId)).map(item => item.attachmentId)])]
  extraBankLines.value.forEach(line => { line.evidenceAttachmentIds = line.evidenceAttachmentIds.filter(id => validIds.has(id)) })
}
function failConfirmationEvidence(error: unknown) {
  if (isBusinessUploadCancelled(error)) return
  availableEvidence.value = []
  confirmEvidenceIds.value = []
  extraBankLines.value.forEach(line => { line.evidenceAttachmentIds = [] })
  confirmationEvidenceError.value = financeError(error) || '实际收付凭证读取失败，请重试。'
  mutationError.value = confirmationEvidenceError.value
}
async function retryConfirmationEvidence() {
  const row = activeRecord.value, scope = authorizationKey.value, preparation = confirmationPreparation
  if (!row || actionMode.value !== 'confirm' || confirmationEvidenceLoading.value) return
  const stillCurrent = () => !pageDisposed && actionMode.value === 'confirm' && activeRecord.value?.id === row.id
    && activeRecord.value?.kind === row.kind && scope === authorizationKey.value && preparation === confirmationPreparation
  confirmationEvidenceLoading.value = true
  confirmationEvidenceError.value = ''
  try {
    const evidence = await readConfirmationEvidence(row, scope)
    if (!stillCurrent()) return
    applyConfirmationEvidence(evidence)
    mutationError.value = ''
  } catch (error) { if (stillCurrent()) failConfirmationEvidence(error) }
  finally { if (stillCurrent()) confirmationEvidenceLoading.value = false }
}
function findOwnBankAccount(id: string) { return bankAccounts.data.value?.find((item: BrandBankAccount) => item.accountReferenceId === id) }
function chooseAccount(id: string) { const account = findOwnBankAccount(id); if (account) { confirmation.accountName = account.accountName; confirmation.bankName = account.bankName; confirmation.maskedAccountNumber = maskFinanceAccountNumber(account.maskedAccountNumber) } }
function chooseActionFiles(files: BusinessAttachmentFile[]) {
  actionFiles.value.push(...files)
  mutationError.value = ''
}
const attachmentCorrection = useFinanceAttachmentCorrection({
  scope: computed(() => JSON.stringify([authorizationKey.value, route.fullPath, actionMode.value, activeRecord.value?.id])),
  current: () => {
    const row = activeRecord.value
    return row && !isRetiredIncomeRecord(row) && canWrite() && typeof row.version === 'number'
      ? { kind: row.kind, id: row.id, version: row.version } : null
  },
  rows: () => actionMode.value === 'confirm'
    ? availableEvidence.value.map(item => ({ ...item, attachmentType: activeRecord.value?.kind === 'INCOME' ? 'EVIDENCE' : 'PAYMENT_PROOF' }))
    : (actionMode.value ? actionAttachments.data.value : attachments.data.value) || [],
  remove: dependencies.api.removeBrandFinanceAttachment,
  refresh: async (kind, id, correction) => {
    const scope = authorizationKey.value
    const mode = actionMode.value
    const latest = await getBrandFinanceRecord(kind, id)
    if (authorizationKey.value !== scope || activeRecord.value?.id !== id || actionMode.value !== mode) return
    queryClient.setQueryData([...flows[kind].prefix.value, 'record', id], latest)
    if (actionTarget.value?.id === id) actionTarget.value = latest
    await nextTick()
    void queryClient.invalidateQueries([...flows[kind].prefix.value, 'records'])
    if (mode === 'confirm') {
      const currentEvidence = await readConfirmationEvidence(latest, scope)
      if (authorizationKey.value === scope && actionMode.value === mode && activeRecord.value?.id === id) applyConfirmationEvidence(currentEvidence, correction)
    } else if (mode) {
      await actionAttachments.refetch.value({ throwOnError: true })
    } else {
      await attachments.refetch.value({ throwOnError: true })
      if (isDetail.value) void history.refetch.value()
    }
  },
})
function attachmentRow(file: BrandFinanceAttachment) {
  const businessDepartmentId = selectedContext.value?.departmentId
  return {
    ...file, id: file.attachmentId, name: file.filename, businessDepartmentId,
    contentUrl: documentVersionContentUrl(file.documentVersionId, businessDepartmentId),
  }
}
function openAttachment(item: BrandFinanceAttachment, download = false) {
  const row = activeRecord.value
  if (!row) return
  try {
    const url = brandFinanceAttachmentUrl(row.kind, row.id, item, !download)
    if (download) {
      const link = document.createElement('a'); link.href = url; link.download = item.filename; link.click()
    } else window.open(url, '_blank', 'noopener')
  } catch (error) { mutationError.value = financeError(error) }
}
const maintenance = useOwnLedgerRecordMaintenance(dependencies.api, authorizationKey, dependencies.cacheKey, canWrite,
  computed(() => `${route.fullPath}:${activeRecordKind.value}:${activeRecordId.value}`), row => {
    if (activeRecordId.value !== row.id || activeRecordKind.value !== row.kind) return
    localDrawerId.value = ''; localDrawerKind.value = null
    if (recordId.value === row.id) void router.replace(pathFor(row.kind))
  })
return {
  ...maintenance,
  exportFinanceRows,
  clearTaskBinding, bindSourceTask, pendingPrimaryTask, sourceDraft, sourceDraftNotice, sourceDefaultsGeneration, formScopeKey, writeBlockedReason, createCustomer, workspace, identity, formApplicantPersonId, formApplicantName,
  registrationDelegationOptions, registrationDelegationLoading, registrationDelegationError,
  confirmationAllocationsAvailable,
  contextsQuery, selectedContext, kind, isForm, isEdit, sourceTaskId,
  assistanceTask, assistanceSourceTaskId, assistanceFormReady, assistanceSourceIssue, assistanceCreateAllowed, isList, pageHeading, records, detailQuery, selected,
  actionFormRoot, actionFieldErrors, uploadFormRoot, uploadFieldError, allocationRowKey,
  actionMode, actionDialogVisible, activeRecord, history, attachments, actionAttachments, canUseSavedReceipt, confirmEvidenceIds, actionReason,
  actionFiles, mutationError, registrationErrorTaskId, availableEvidence, confirmation, extraBankLines, transferTotal,
  allocationOptions, allocationLines, allocationTotal, addBrandAllocation, addBrandBankLine,
  chooseExtraAccount, bankAccounts, createOwnAccount, accountCreateScope, counterpartyCustomers, counterpartyDepartments, createdCustomer,
  directoryMutation, payeePersons, payeeAccounts, payeeUnitOptions, payeeUnitOptionsLoading,
  payeeUnitOptionsError, payeeUnitAccountContext, selectedPayeeUnitContext, createdPayee, createdPayeeAccount, payeeActionBusy,
  canMaintainPayees, canMaintainBankAccounts, canMaintainUnitBankAccounts, accountSelectionRevision,
  payeeActionError, onPayeeSelectionChange, createPersonalPayee, createPersonalPayeeAccount,
  confirmationIssue, confirmationEvidenceLoading, confirmationEvidenceError, retryConfirmationEvidence, invoiceReviewIssue, invoiceReviewMode, uploadConfirmationEvidence, actionDialogTitle, actionConfirmText, actionConfirmDisabled, mutation,
  listState, recordError, recordDrawer, createRegistration, statusLabel, money, recordNumber: financeRecordNumber, operateOnRecord, editRecord, cancelForm,
  saveRegistration, submitRegistration, openCommand, confirmCommand, chooseAccount,
  chooseActionFiles,
  attachmentCorrection, attachmentRow, openAttachment, financeWorkflowDisplayStatus, statusOptions,
  lookupStatusTagMeta, financeError,
}
}
export type OwnLedgerWorkspaceModel = ReturnType<typeof useOwnLedgerWorkspace>
