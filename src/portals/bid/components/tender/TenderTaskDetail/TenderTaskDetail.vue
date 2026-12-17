<script setup lang="ts">
import { checkDocumentVersionPreview, formatDocumentBytes, nativeAttachmentMediaType } from '../../../../../shared/services/documents/documentUpload'
import { canPreviewDocumentMediaType } from '../../../../../shared/services/documents/documentPreview'
import DocumentVersionPreview from '../../../../../shared/components/documents/DocumentVersionPreview/DocumentVersionPreview.vue'
import { selectedBusinessDepartment } from '../../../services/http/client'
import { BOND_EXEMPTION } from '../../../services/internalEntrustmentMapping'
import { createUuid } from '../../../../../shared/createUuid'
import { isBusinessUploadCancelled } from '../../../../../shared/services/documents/businessDocumentUploadCoordinator'
import BusinessFileInput from '../../../../../shared/components/documents/BusinessFileInput/BusinessFileInput.vue'
import type { BusinessAttachmentFile } from '../../../../../shared/services/documents/businessFileSelection'

import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { moneyUppercase } from './moneyUppercase'
import type { BidSettlementFlow } from '../../../services/settlementWorkflowAdapter'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../../stores/sessionInteraction'
import { useLoginStore } from '../../../../../shared/stores/login'
import { computed, onBeforeUnmount, reactive, ref, useId, watch } from 'vue'
import { submitFormOnEnter, useFormSubmitValidation } from '../../../../../shared/composable/useFormSubmitValidation'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { isRetiredTenderTaskType, internalAuthorizationKey, internalTenderQueryKeys, useInternalTenderTaskReadModelQuery } from '../../../services/internalTenderQueries'
import { deleteInternalTenderTask, listInternalTenderCaseResultSubmissions, pauseInternalTenderTask, reviewInternalTenderCaseResult, resumeInternalTenderTask, submitInternalTenderCaseResult, reviewInternalTenderDeliverable, submitInternalTenderDeliverable } from '../../../services/task/tenderTasks'
import { getInternalTaskFinanceState, getInternalTaskFinanceRelationships, taskFinanceQueryKey } from '../../../services/finance/taskContext'
import { ApiError } from '../../../services/http/errors'
import { hasInternalSession, hasWorkspaceAction, internalIntegrationEnabled, internalIdentity } from '../../../services/identityaccess/sessionScope'
import { useTenderTaskDeadlines, tenderTaskDeadline } from '../../../services/tenderTaskDeadline'
import { uploadTenderBusinessAttachment } from '../../../services/task/businessTaskAttachments'
import { awardNoticeContentUrl, tenderAttachmentContentUrl, tenderAttachmentPreviewUrl } from '../../../services/task/tenderAttachmentLinks'
import { getGeneralTenderTaskDefinition, type GeneralTenderTaskDefinition } from '../../../services/generalTenderTaskApi'
import type { InternalTaskFinanceState, InternalTaskFinanceRelationshipContext } from '../../../services/finance/types'
import type { InternalTenderTaskAttachment, InternalTenderTaskDeliverable } from '../../../services/task/tenderTaskTypes'
import { financeRequestError, listDispositionRequests, type DispositionRequest } from '../../../services/financeDispositionApi'
import TaskFinancialExceptionPanel from '../TaskFinancialExceptionPanel/TaskFinancialExceptionPanel.vue'
import CommissionCollectionDecision from '../CommissionCollectionDecision/CommissionCollectionDecision.vue'
import OpeningResultSummary from '../OpeningResultSummary/OpeningResultSummary.vue'
import { entrustmentStatusLabel } from '../../../../../shared/mappings/FinanceEntrustmentStatus/index'
import TaskFundsRequestPanel from '../../TaskFundsRequestPanel/TaskFundsRequestPanel.vue'
import SettlementPanel from '../../finance/SettlementPanel/SettlementPanel.vue'
import TaskFinanceProgress from '../../TaskFinanceProgress/TaskFinanceProgress.vue'
import InternalApiUnavailable from '../../InternalApiUnavailable/InternalApiUnavailable.vue'
import { getTaskFlow, getTaskLedger, revokeObligation, type TaskFlow, type TaskLedger } from '../../../services/tenderSettlementApi'
import { changeCaseBondType, getCaseFlow, type CaseFlow } from '../../../services/expenseClaimApi'
import CaseExpenseClaimPanel from './CaseExpenseClaimPanel/CaseExpenseClaimPanel.vue'
import { statusLabel as enumStatusLabel, statusTagMeta, tenderTaskStatusTag } from '../../../../../shared/labels/statusCatalog'
import { withCallableQueryActions } from '../../../../../shared/query/withCallableQueryActions'

type TaskDetailTab = 'details' | 'operations' | 'complete' | 'review'
const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const { authorizationKey: authorizationContext } = storeToRefs(useLoginStore())
const props = withDefaults(defineProps<{ settlementFlow?: BidSettlementFlow; taskId?: string; embedded?: boolean; initialTab?: TaskDetailTab; focused?: boolean; operationsOnly?: boolean; reviewOnly?: boolean }>(), { taskId: '', embedded: false, focused: false, operationsOnly: false, reviewOnly: false })
const emit = defineEmits<{ close: [] }>()
const route = useRoute()
const router = useRouter()
const taskId = computed(() => {
  const value = route.params.id ?? route.params.taskId
  return props.taskId || (typeof value === 'string' ? value : '')
})
const taskQuery = withCallableQueryActions(useInternalTenderTaskReadModelQuery(taskId))
const queryClient = useQueryClient()
const readModel = computed(() => taskQuery.data.value)
const task = computed(() => readModel.value?.task)
const taskActions = computed(() => [...new Set([...(readModel.value?.allowedActions || []), ...(task.value?.allowedActions || [])])])
function hasTaskAction(action: string): boolean {
  return taskActions.value.includes(action)
}
const canReadTaskLedger = computed(() => hasTaskAction('READ_TASK_LEDGER'))
const canReviewNoCollection = computed(() => hasTaskAction('REVIEW_NO_COLLECTION'))
const financialExceptionsQuery = useQuery({
  queryKey: computed(() => ['internal', 'finance', 'disposition-requests', taskId.value, internalAuthorizationKey()]),
  queryFn: () => listDispositionRequests(taskId.value),
  enabled: computed(() => hasInternalSession.value && Boolean(task.value && ['COMMISSION_COLLECTION', 'BOND_REFUND'].includes(task.value.taskType))),
  retry: false,
})
const canReviewFinancialException = computed(() => financialExceptionsQuery.data.value?.some((row: DispositionRequest) => row.allowedActions.some(action => ['APPROVE', 'CONFIRM', 'RETURN'].includes(action))) === true)
const canAmendFinancialException = computed(() => financialExceptionsQuery.data.value?.some((row: DispositionRequest) => row.allowedActions.some(action => ['EDIT', 'WITHDRAW'].includes(action))) === true)
const hasFinancialExceptionHistory = computed(() => Boolean(financialExceptionsQuery.data.value?.length))
const deadlines = useTenderTaskDeadlines(computed(() => task.value?.caseId ? [task.value.caseId] : []))
const businessDeadline = computed(() => task.value ? tenderTaskDeadline(task.value.taskType, deadlines.data.value?.[task.value.caseId]) : null)
const generalDefinitionQuery = useQuery<GeneralTenderTaskDefinition, Error>({
  queryKey: computed(() => ['internal', 'tender', 'general-task-definition', taskId.value, internalAuthorizationKey()]),
  queryFn: () => getGeneralTenderTaskDefinition(taskId.value),
  enabled: computed(() => hasInternalSession.value && task.value?.taskType === 'GENERAL'),
  retry: false,
})
const generalDefinition = computed(() => generalDefinitionQuery.data.value)
const financeApplicable = computed(() => Boolean(task.value && ['BOND_PAYMENT', 'BOND_REFUND', 'COMMISSION_COLLECTION', 'TENDER_SETTLEMENT', 'EXPENSE_REIMBURSEMENT', 'PERFORMANCE_BOND_REFUND'].includes(task.value.taskType)) || Boolean(generalDefinition.value?.financeRequirement && generalDefinition.value.financeRequirement !== 'NONE'))
const caseFlowQuery = useQuery<CaseFlow, Error>({
  queryKey: computed(() => ['internal', 'task-flow', 'case', task.value?.caseId || '', internalAuthorizationKey()]),
  queryFn: () => getCaseFlow(task.value!.caseId),
  enabled: computed(() => hasInternalSession.value && Boolean(task.value?.caseId && ['BOND_PAYMENT', 'TENDER_SETTLEMENT'].includes(task.value.taskType))),
  retry: false,
})
const taskFlowQuery = useQuery<TaskFlow, Error>({
  queryKey: computed(() => ['internal', 'task-flow', 'task', taskId.value, internalAuthorizationKey()]),
  queryFn: () => getTaskFlow(taskId.value),
  enabled: computed(() => hasInternalSession.value && Boolean(task.value && (task.value.blocked || task.value.taskType === 'BOND_REFUND'))),
  retry: false,
})
const activeTab = ref<'details' | 'operations' | 'complete' | 'review'>('details')
const financeStateQuery = useQuery<InternalTaskFinanceState, Error>({
  queryKey: computed(() => taskFinanceQueryKey('task-state', taskId.value)),
  queryFn: () => getInternalTaskFinanceState(taskId.value),
  enabled: computed(() => hasInternalSession.value && canReadTaskLedger.value),
  retry: false,
})
const financeRelationshipsQuery = useQuery<InternalTaskFinanceRelationshipContext, Error>({
  queryKey: computed(() => ['internal', 'finance', 'task-relationships', taskId.value, internalAuthorizationKey()]),
  queryFn: () => getInternalTaskFinanceRelationships(taskId.value),
  enabled: computed(() => hasInternalSession.value && (task.value?.taskType === 'BOND_PAYMENT'
    || (task.value?.taskType === 'BOND_REFUND' && Boolean(taskFlowQuery.data.value && !taskFlowQuery.data.value.blocked && !taskFlowQuery.data.value.predecessors.length)))),
  retry: false,
})
const financeRelationshipContext = computed<InternalTaskFinanceRelationshipContext | undefined>(() => financeRelationshipsQuery.data.value)
const canChangeBondType = computed(() => task.value?.taskType === 'BOND_PAYMENT'
  && caseFlowQuery.data.value?.allowedActions.includes('CHANGE_BOND_TYPE') === true)
const currentBondTypeCode = computed(() => caseFlowQuery.data.value?.effectiveBondTypeCode ?? financeRelationshipContext.value?.bondTypeCode ?? null)
const bondTypeEditorOpen = ref(false)
const bondTypeChangeError = ref('')
const bondTypeForm = reactive({ bondTypeCode: '', reason: '', expectedVersion: 0 })
watch(taskId, () => {
  bondTypeEditorOpen.value = false
  bondTypeChangeError.value = ''
})
function bondTypeLabel(code: string | null | undefined) {
  if (code === BOND_EXEMPTION.code) return BOND_EXEMPTION.label
  if (code === 'BID_BOND') return '投标保证金'
  if (code === 'BID_GUARANTEE_FEE') return '投标保函费'
  return '未记录'
}
function openBondTypeEditor() {
  const flow = caseFlowQuery.data.value
  if (!canChangeBondType.value || !flow) return
  bondTypeForm.bondTypeCode = currentBondTypeCode.value || 'BID_BOND'
  bondTypeForm.reason = ''
  bondTypeForm.expectedVersion = flow.bondTypeVersion ?? 0
  bondTypeChangeError.value = ''
  bondTypeEditorOpen.value = true
}
const bondTypeMutation = useMutation(async () => {
  const flow = caseFlowQuery.data.value
  const target = task.value
  if (!canChangeBondType.value || !flow || !target?.caseId) throw new Error('当前任务无权更正保证金/保函费类型。')
  if (!['BID_BOND', 'BID_GUARANTEE_FEE'].includes(bondTypeForm.bondTypeCode)) throw new Error('请选择投标保证金或投标保函费。')
  if (!bondTypeForm.reason.trim()) throw new Error('请填写类型更正原因。')
  await changeCaseBondType(target.caseId, {
    bondTypeCode: bondTypeForm.bondTypeCode,
    reason: bondTypeForm.reason.trim(),
    expectedVersion: bondTypeForm.expectedVersion,
  })
  return { caseId: target.caseId, taskId: target.taskId }
}, {
  retry: false,
  onSuccess: async ({ caseId, taskId: changedTaskId }) => {
    if (changedTaskId === taskId.value) {
      bondTypeEditorOpen.value = false
      bondTypeChangeError.value = ''
    }
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'task-flow', 'case', caseId]),
      queryClient.invalidateQueries(internalTenderQueryKeys.caseReadModel(caseId)),
      queryClient.invalidateQueries(internalTenderQueryKeys.caseSnapshot(caseId)),
      queryClient.invalidateQueries(internalTenderQueryKeys.taskReadModel(changedTaskId)),
      queryClient.invalidateQueries(['internal', 'task-flow', 'task']),
      queryClient.invalidateQueries(['internal', 'finance']),
    ])
    ElMessage.success('已更正办理类型。草稿或退回的请款可重新编辑。')
  },
})
async function saveBondTypeChange() {
  try {
    bondTypeChangeError.value = ''
    await bondTypeMutation.mutateAsync()
  } catch (error) {
    bondTypeChangeError.value = error instanceof Error ? error.message : '类型更正失败，请刷新后重试。'
    await caseFlowQuery.refetch()
  }
}
const selectedFinanceRelationshipRule = computed(() => financeRelationshipContext.value?.options.find((option: InternalTaskFinanceRelationshipContext['options'][number]) => option.ruleCode === financeRelationshipContext.value?.selectedRuleCode))
const bondDefinitionAmountLabel = computed(() => financeRelationshipContext.value?.bondTypeCode === 'BID_GUARANTEE_FEE'
  ? '保函费金额'
  : financeRelationshipContext.value?.bondTypeCode === 'BID_BOND' ? '保证金金额' : '保证金/保函费金额')
function formatTaskFinanceAmount(amount: number | null | undefined) {
  if (amount == null || !Number.isFinite(Number(amount))) return '未记录'
  return `${Number(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`
}
function routeLabel(route: string) { return ({ AGENT_PAYS: '承揽品牌承担', BRAND_PAYS: '承揽品牌承担', DEPARTMENT_PAYS: '本部门承担', CUSTOMER_DIRECT: '客户直接支付', AGENT_COLLECTS: '承揽品牌代收', BRAND_COLLECTS: '承揽品牌代收', DEPARTMENT_RECEIVES: '退回本部门', AGENT_RECEIVES: '退回承揽品牌', BRAND_RECEIVES: '退回承揽品牌', SOURCE_RECEIVER: '按原支付主体确定' } as Record<string, string>)[route] || '按任务资料确定' }
const financeState = computed(() => canReadTaskLedger.value ? financeStateQuery.data.value : undefined)
const financeNeedsReview = computed(() => Boolean(task.value && task.value.status !== 'COMPLETED' && task.value.status !== 'CANCELLED'
  && financeState.value && Number(financeState.value.remainingAmount) <= 0 && !financeState.value.completionEligible
  && financeState.value.blockingReasons.some((reason: string) => reason && !['尚未建立财务往来', '财务往来尚未结清'].includes(reason))))
const generalFinanceScenarioLabel = computed(() => ({ BID_COST_RETURN: '投标成本退回', BID_COST_PAYMENT: '投标成本付款', DIRECT_EXPENSE: '直接支出' } as Record<string,string>)[generalDefinition.value?.financeScenarioCode || ''] || (generalDefinition.value?.financeRequirement !== 'NONE' ? '历史财务任务未分类' : '无财务要求'))
const financeLedgerQuery = useQuery<TaskLedger, Error>({
  queryKey: computed(() => taskFinanceQueryKey('settlement-ledger', taskId.value)),
  queryFn: () => getTaskLedger(taskId.value),
  enabled: computed(() => hasInternalSession.value && canReadTaskLedger.value),
  retry: false,
})
const financeLedger = computed(() => canReadTaskLedger.value ? financeLedgerQuery.data.value : undefined)
const revocableObligationIds = computed(() => financeLedger.value?.revocableObligationIds || [])
const revocableFinanceObligations = computed(() => (financeState.value?.obligations || []).filter((row: InternalTaskFinanceState['obligations'][number]) => revocableObligationIds.value.includes(row.id)))
const revokeFinanceError = ref('')
const deletingTask = ref(false)
const revokeFinanceMutation = useMutation((input: { id: string; version: number; reason: string }) => revokeObligation(taskId.value, input.id, { reason: input.reason, version: input.version, requestKey: createUuid() }), {
  retry: false,
  onSuccess: async () => {
    revokeFinanceError.value = ''
    await Promise.all([queryClient.invalidateQueries(['internal', 'finance']), queryClient.invalidateQueries(['internal', 'tender']), queryClient.invalidateQueries(['internal', 'task-flow'])])
    ElMessage.success('误建收付款记录已撤销，任务状态已更新')
  },
  onError: (e: unknown) => { revokeFinanceError.value = financeRequestError(e, '撤销失败，请刷新后重试') },
})
async function revokeFinanceObligation(row: InternalTaskFinanceState['obligations'][number]) {
  try {
    const result = await ElMessageBox.prompt('仅可撤销尚未收付、未关联请款的误建记录；操作原因会保留在审核记录中。', '撤销误建记录', { inputPlaceholder: '请填写撤销原因', inputValidator: (value: string) => Boolean(value.trim()) || '请填写撤销原因', confirmButtonText: '确认撤销', cancelButtonText: '取消', type: 'warning' })
    await revokeFinanceMutation.mutateAsync({ id: row.id, version: row.version, reason: result.value.trim() })
  } catch (e) {
    if (e !== 'cancel' && e !== 'close' && !revokeFinanceError.value) revokeFinanceError.value = financeRequestError(e, '撤销失败，请刷新后重试')
  }
}
const resultSubmissionsQuery = useQuery({
  queryKey: computed(() => ['internal', 'tender', 'case-result-submissions', task.value?.caseId || '', internalAuthorizationKey()]),
  queryFn: () => listInternalTenderCaseResultSubmissions(task.value!.caseId),
  enabled: computed(() => hasInternalSession.value && task.value?.taskType === 'OPENING_RESULT' && Boolean(task.value?.caseId)),
  retry: false,
})
const resultSubmissions = computed(() => resultSubmissionsQuery.data.value ?? [])
const latestResultRevision = computed(() => [...resultSubmissions.value].sort((a, b) => b.resultVersion - a.resultVersion)[0] ?? null)
const confirmedOpeningResult = computed(() => {
  const result = latestResultRevision.value
  return result?.taskId === taskId.value && result.reviewDecision === 'CONFIRMED' ? result : null
})
const submittedDeliverable = computed(() => readModel.value?.deliverables
  .filter((item: InternalTenderTaskDeliverable) => item.status === 'SUBMITTED')
  .sort((left: InternalTenderTaskDeliverable, right: InternalTenderTaskDeliverable) => right.submittedAt.localeCompare(left.submittedAt) || right.deliverableId.localeCompare(left.deliverableId))[0])
const completedDeliverable = computed(() => [...(readModel.value?.deliverables ?? [])]
  .filter((item: InternalTenderTaskDeliverable) => item.status === 'APPROVED')
  .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0])
const completionDeliverable = computed(() => submittedDeliverable.value || (task.value?.status === 'COMPLETED' ? completedDeliverable.value : undefined))
const taskAttachmentPreview = ref<InternalTenderTaskAttachment | null>(null)
const actionError = ref('')
const selectedAttachment = ref<BusinessAttachmentFile | null>(null)
const actionForm = reactive({
  deliverableName: '', reason: '', awarded: null as boolean | null, awardAmount: '', awardAmountText: '',
  resultNote: '', implementationDepartmentId: '', supervisionDirector: '', proposedSupervisors: '',
})
watch(() => actionForm.awardAmount, value => { actionForm.awardAmountText = moneyUppercase(value) })
const openingFormId = useId()
const { formRoot: openingFormRoot, fieldErrors: openingErrors, validate: validateOpening, reset: resetOpeningValidation } = useFormSubmitValidation(() => {
  const errors: Record<string, string> = {}
  if (actionForm.awarded === null) return { awarded: '请选择是否中标' }
  if (!actionForm.awarded) return errors
  const amount = Number(actionForm.awardAmount)
  if (!actionForm.awardAmount.trim() || !Number.isFinite(amount) || amount <= 0) errors.awardAmount = '请填写大于0的有效中标金额'
  if (!actionForm.awardAmountText.trim()) errors.awardAmountText = '请填写金额文字描述'
  if (!actionForm.implementationDepartmentId.trim()) errors.implementationDepartmentId = '请填写实施部门'
  if (!actionForm.supervisionDirector.trim()) errors.supervisionDirector = '请填写监理总监'
  return errors
})
function openingErrorDescription(field: keyof typeof actionForm) {
  return openingErrors.value[field] ? `${openingFormId}-${field}-error` : undefined
}
const currentAccountId = computed(() => internalIdentity.value?.accountId || '')
const isResponsible = computed(() => Boolean(task.value && currentAccountId.value === task.value.primaryResponsibleAccountId))
const isExecutor = computed(() => Boolean(task.value && currentAccountId.value === task.value.executorAccountId))
const isReviewer = computed(() => Boolean(task.value && currentAccountId.value === task.value.reviewerAccountId))
const isHistoricalTask = computed(() => isRetiredTenderTaskType(task.value?.taskType || ''))
const canManageTaskState = computed(() => hasTaskAction('PAUSE') || hasTaskAction('RESUME'))
const canDeleteAdditionalTask = computed(() => hasTaskAction('DELETE_ADDITIONAL'))
const canManage = computed(() => hasTaskAction('ASSIGN') || hasTaskAction('TRANSFER') || hasTaskAction('PLAN') || hasTaskAction('RENAME') || canManageTaskState.value)
/** 保函书只出现在有效办理类型为保函费的保证金任务上。 */
/** 保函书在开函、送达、退函各阶段都可能登记，不限于任务未完成时；仅任务参与者可修订。 */
const ordinaryDefinitionReady = computed(() => task.value?.taskType !== 'GENERAL'
  || !generalDefinitionQuery.error.value && (!generalDefinition.value || generalDefinition.value.financeRequirement === 'NONE'))
const canSubmit = computed(() => ordinaryDefinitionReady.value && hasTaskAction('SUBMIT_WORK_RESULT'))
const canReview = computed(() => ordinaryDefinitionReady.value && hasTaskAction('REVIEW_WORK_RESULT'))
const isOpeningResult = computed(() => task.value?.taskType === 'OPENING_RESULT')
const canSubmitOpeningResult = computed(() => hasTaskAction('SUBMIT_OPENING_RESULT'))
const canReviewOpeningResult = computed(() => hasTaskAction('REVIEW_OPENING_RESULT') && Boolean(latestResultRevision.value))
const canHandleExpense = computed(() => hasTaskAction('CREATE_EXPENSE_CLAIM'))
const canHandleFinanceTask = computed(() => hasTaskAction('HANDLE_FINANCE_TASK'))
const hasFinanceTaskAdjustments = computed(() => ['BOND_PAYMENT', 'BOND_REFUND', 'COMMISSION_COLLECTION'].includes(task.value?.taskType || ''))
const settlementBlocked = computed(() => task.value?.taskType === 'TENDER_SETTLEMENT' && Boolean(task.value.blocked))
const canViewOperationsTab = computed(() => Boolean(task.value && (
  canManageTaskState.value
  || canDeleteAdditionalTask.value
  || canChangeBondType.value
  || financeLedger.value?.allowedActions.includes('PROPOSE_DISPOSITION')
  || financeLedger.value?.allowedActions.includes('REVOKE_OBLIGATION')
  || financeLedger.value?.allowedActions.includes('CONFIRM_BOND_APPLICABILITY')
  || canAmendFinancialException.value
  || hasFinanceTaskAdjustments.value && (canHandleFinanceTask.value || hasTaskAction('SUBMIT_NO_COLLECTION'))
)))
const canViewCompleteTab = computed(() => {
  const row = task.value
  if (!row || row.assignmentPending || settlementBlocked.value) return false
  if (row.taskType === 'EXPENSE_REIMBURSEMENT') {
    return canHandleExpense.value || canHandleFinanceTask.value
  }
  return canSubmit.value || canSubmitOpeningResult.value || !!completionDeliverable.value
    || !['COMPLETED', 'CANCELLED'].includes(row.status) && financeApplicable.value
      && (canHandleFinanceTask.value || hasTaskAction('SUBMIT_NO_COLLECTION')
        || row.taskType === 'COMMISSION_COLLECTION' && readModel.value.noCollection.length > 0)
})
const canViewReviewTab = computed(() => canReview.value || canReviewOpeningResult.value || canReviewNoCollection.value || canReviewFinancialException.value)
const focusedTabAvailable = computed(() => {
  if (!task.value) return false
  return isTaskTabAvailable(activeTab.value)
})
function isTaskTabAvailable(tab: TaskDetailTab) {
  if (tab === 'details') return true
  if (tab === 'operations') return canViewOperationsTab.value
  if (tab === 'complete') return canViewCompleteTab.value
  return canViewReviewTab.value
}
const focusedTabUnavailable = computed(() => Boolean(props.focused && task.value && props.initialTab
  && props.initialTab !== 'details' && !isTaskTabAvailable(props.initialTab)))
const actionSection = ref<HTMLElement | null>(null)
const completionSection = ref<HTMLElement | null>(null)
const deliverablesSection = ref<HTMLElement | null>(null)
const attachmentsSection = ref<HTMLElement | null>(null)
const financeRecordsSection = ref<HTMLElement | null>(null)
function attachmentsForSubmission(submissionId?: string) {
  if (!submissionId) return []
  return (readModel.value?.attachments ?? [])
    .filter((file: InternalTenderTaskAttachment) => file.businessType === 'TASK_DELIVERABLE' && file.businessId === submissionId)
}
const currentSubmissionAttachments = computed(() => attachmentsForSubmission(submittedDeliverable.value?.deliverableId))
const completionAttachments = computed(() => attachmentsForSubmission(completionDeliverable.value?.deliverableId))
function attachmentDownloadUrl(file: InternalTenderTaskAttachment) { return file.documentVersionId ? tenderAttachmentContentUrl(file) : undefined }
const taskMediaType = (file: InternalTenderTaskAttachment) => nativeAttachmentMediaType(file.originalFilename, file.mediaType)
function canPreviewTaskAttachment(file: InternalTenderTaskAttachment) {
  return Boolean(file.documentVersionId) && canPreviewDocumentMediaType(taskMediaType(file))
}
const taskAttachmentPreviewVersion = computed(() => {
  const file = taskAttachmentPreview.value
  if (!file?.documentVersionId || !canPreviewTaskAttachment(file)) return null
  return { id: file.documentVersionId, filename: file.originalFilename, mediaType: taskMediaType(file) }
})
const reviewAttachmentPreviewUrl = ref('')
const reviewAttachmentPreviewName = ref('')
const reviewAttachmentPreviewKind = ref<'image' | 'pdf' | ''>('')
const reviewAttachmentPreviewError = ref('')
let reviewPreviewController: AbortController | null = null
function clearReviewAttachmentPreview() {
  reviewPreviewController?.abort()
  reviewPreviewController = null
  reviewAttachmentPreviewUrl.value = ''
  reviewAttachmentPreviewName.value = ''
  reviewAttachmentPreviewKind.value = ''
  reviewAttachmentPreviewError.value = ''
}
async function previewReviewAttachment(file: InternalTenderTaskAttachment) {
  if (!canPreviewTaskAttachment(file) || !file.documentVersionId) return
  clearReviewAttachmentPreview()
  const controller = new AbortController()
  reviewPreviewController = controller
  const departmentId = selectedBusinessDepartment()
  const url = tenderAttachmentPreviewUrl(file)
  reviewAttachmentPreviewName.value = file.originalFilename
  try {
    await checkDocumentVersionPreview(file.documentVersionId, controller.signal, departmentId)
    if (controller.signal.aborted || departmentId !== selectedBusinessDepartment()) return
    reviewAttachmentPreviewUrl.value = url
    reviewAttachmentPreviewKind.value = taskMediaType(file) === 'application/pdf' ? 'pdf' : 'image'
  } catch (error) {
    if (!controller.signal.aborted) reviewAttachmentPreviewError.value = error instanceof Error ? error.message : '附件预览失败，请稍后重试。'
  }
}
function reviewPreviewFailed(event: Event) {
  const element = event.currentTarget as HTMLIFrameElement | HTMLImageElement
  if (element.getAttribute('src') !== reviewAttachmentPreviewUrl.value) return
  reviewAttachmentPreviewError.value = '附件预览失败，请使用下载入口查看，或刷新后重试。'
}
function reviewPdfLoaded(event: Event) {
  const frame = event.currentTarget as HTMLIFrameElement
  if (frame.getAttribute('src') !== reviewAttachmentPreviewUrl.value) return
  try {
    // iframe 的 HTTP 403 不触发 error；同源 JSON 错误必须反馈给办理人。
    const document = frame.contentDocument
    if (!document || !document.contentType.includes('json')) return
    const error = JSON.parse(document.body?.textContent || '{}') as { message?: unknown }
    reviewAttachmentPreviewError.value = typeof error.message === 'string' && error.message.trim()
      ? error.message.trim().slice(0, 300) : '附件预览失败，请刷新后重试。'
  } catch {
    // 浏览器原生 PDF 查看器可能运行在扩展源，不能把不可读取 DOM 误判为文件失败。
  }
}
function downloadReviewAttachment(file: InternalTenderTaskAttachment) {
  try {
    const link = document.createElement('a')
    link.href = tenderAttachmentContentUrl(file)
    link.download = file.originalFilename || '任务成果附件'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '附件下载失败，请稍后重试。')
  }
}
function downloadAttachmentRecord(file: InternalTenderTaskAttachment) {
  try {
    const link = document.createElement('a')
    link.href = tenderAttachmentContentUrl(file)
    link.download = file.originalFilename || '任务成果附件'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '附件下载失败，请稍后重试。')
  }
}
watch(currentSubmissionAttachments, (files: InternalTenderTaskAttachment[]) => {
  clearReviewAttachmentPreview()
  const firstPreviewable = files.find(canPreviewTaskAttachment)
  if (firstPreviewable) void previewReviewAttachment(firstPreviewable)
}, { immediate: true })
onBeforeUnmount(clearReviewAttachmentPreview)
const taskIdentityLabels = computed(() => {
  const labels: string[] = []
  if (isResponsible.value) labels.push('一级任务负责人')
  if (canManage.value && !isResponsible.value) labels.push('部门主管')
  if (isExecutor.value) labels.push('当前执行人')
  if (isReviewer.value) labels.push('当前成果审核人')
  return labels.length ? labels.join(' · ') : '任务查看人'
})
const taskGuidance = computed(() => {
  const row = task.value
  if (!row) return ''
  if (settlementBlocked.value) return '前置任务尚未完成，暂不能办理结算；可查看任务详情及已有记录，解除阻塞后再办理。'
  if (hasWorkspaceAction('OPEN_FINANCE_WORKSPACE') && !isResponsible.value && !isExecutor.value && !canManage.value) return '可查看，办理需对应职责'
  if (row.applicability === 'NOT_APPLICABLE') return '此任务不适用，已跳过；保留历史记录，不代表实际办理完成。'
  if (row.status === 'CANCELLED') return '此任务已取消，保留原因和历史记录；已有财务责任仍需按实际情况处置。'
  if (row.status === 'COMPLETED') return '此二级任务已完成，可查看成果、附件和办理记录。'
  if (row.status === 'PAUSED') return '此任务已暂停，恢复后继续办理。'
  if (isHistoricalTask.value) return '查看历史办理记录及成果。'
  if (row.assignmentPending) return '请先在所属一级任务中分配执行人。'
  if (row.taskType === 'EXPENSE_REIMBURSEMENT') return '在完成页发起关联请款，填写本笔成本和付款方式。'
  if (financeApplicable.value) return '在“完成”中发起请款、收款或财务办理；草稿和申请提交不代表任务完成，任务依据实际收付款结果更新。'
  if (row.status === 'PENDING' && !row.executorAccountId && canManage.value) return '任务尚未分配执行人。请返回所属一级任务，在二级任务卡片的操作列中分配。'
  if (row.status === 'PENDING' && row.executorAccountId && !isExecutor.value && canManage.value) return '任务已分配给执行人；执行人可在此直接办理，待提交后进入审核。'
  if (row.blocked) return '前置任务尚未完成，请先核对前置任务，再提交本任务成果。'
  if (row.taskType === 'GENERAL' && !ordinaryDefinitionReady.value) return '任务要求尚未确认，请刷新要求后再办理。'
  if (canViewReviewTab.value) return '请核对本次提交内容和相关资金记录，再审核通过或退回补充。'
  if (row.status === 'SUBMITTED') return '成果已提交，等待审核。需要修改附件时，请由审核人退回后重新提交。'
  if (isExecutor.value && row.status === 'PENDING') return '任务已分配给你，可按任务要求直接办理并提交，无需额外接收。'
  if (isExecutor.value && row.status === 'RETURNED') return '任务已退回，请先查看审核及办理记录，按意见补充后重新提交。'
  if (canSubmit.value) return '填写本次成果名称并提交审核，提交后可上传成果附件。'
  if (isExecutor.value) return '请在“完成”中办理本任务的业务内容；需要调整配置或申请特殊处理时，进入对应入口。'
  return '可查看任务信息、成果和办理记录；调整、完成与审核入口按当前任务身份显示。'
})
const taskBlockers = computed(() => taskFlowQuery.data.value?.predecessors ?? [])
const bondRefundSkipReason = computed(() => task.value?.taskType === 'BOND_REFUND' && taskFlowQuery.data.value?.applicability === 'NOT_APPLICABLE'
  ? taskFlowQuery.data.value.reason?.trim() || '当前办理类型无需回收保证金'
  : '')
function scrollToSection(section: HTMLElement | null) {
  section?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}
const nextActionLabel = computed(() => {
  if (task.value?.assignmentPending) return '前往一级任务分配'
  if (canViewReviewTab.value) return '前往审核'
  if (canSubmit.value || canSubmitOpeningResult.value) return '前往办理'
  if (canManageTaskState.value && task.value?.status === 'PAUSED') return '前往恢复任务'
  if (financeApplicable.value) {
    if (task.value?.taskType === 'TENDER_SETTLEMENT') return '前往办理'
    if (['BOND_PAYMENT', 'EXPENSE_REIMBURSEMENT'].includes(task.value?.taskType || '')) return '前往请款办理'
    if (task.value?.taskType === 'BOND_REFUND') return isExecutor.value ? '前往绑定收款登记' : '查看保证金回收办理说明'
    if (task.value?.taskType === 'PERFORMANCE_BOND_REFUND') return '查看履约保证金回收责任'
    if (task.value?.taskType === 'COMMISSION_COLLECTION') return '前往收款办理'
    return '前往财务办理'
  }
  if (canManage.value && task.value?.status === 'PENDING' && !isExecutor.value) return '前往一级任务分配'
  if (canManage.value) return '前往办理'
  return '查看办理记录'
})
function goToNextAction() {
  const row = task.value
  if (!row) return
  if (row.assignmentPending) { returnToCaseTaskList(row); return }
  if (canViewReviewTab.value) { activeTab.value = 'review'; return }
  if (canSubmit.value || canSubmitOpeningResult.value) { activeTab.value = 'complete'; return }
  if (canManage.value && row.status === 'PENDING' && !canHandleExpense.value) { returnToCaseTaskList(row); return }
  if (canManageTaskState.value && row.status === 'PAUSED') { activeTab.value = 'operations'; scrollToSection(actionSection.value); return }
  if (financeApplicable.value) {
    if (canViewCompleteTab.value) {
      activeTab.value = 'complete'
      scrollToSection(completionSection.value)
      if (row.taskType === 'EXPENSE_REIMBURSEMENT' || row.taskType === 'BOND_REFUND') return
    } else if (canViewOperationsTab.value) {
      activeTab.value = 'operations'
      scrollToSection(actionSection.value || financeRecordsSection.value)
      return
    } else return
  } else if (canViewOperationsTab.value) { activeTab.value = 'operations'; scrollToSection(actionSection.value); return }
}
let initializedTaskContext = ''
watch([task, authorizationContext], ([value, identity]) => {
  if (!value) return
  const context = JSON.stringify([value.taskId, identity])
  const initialize = context !== initializedTaskContext
  initializedTaskContext = context
  const requestedTab = props.initialTab || (canViewReviewTab.value ? 'review'
    : canViewCompleteTab.value ? 'complete'
      : canViewOperationsTab.value ? 'operations' : 'details')
  if (initialize) activeTab.value = isTaskTabAvailable(requestedTab) ? requestedTab : 'details'
  else if (!isTaskTabAvailable(activeTab.value)) activeTab.value = 'details'
  // 同一任务的版本刷新仍校验入口可用性，保留本次草稿。
  if (!initialize) return
  taskAttachmentPreview.value = null
  clearReviewAttachmentPreview()
  resetActionForm()
}, { immediate: true })
function resetActionForm() {
  resetOpeningValidation()
  selectedAttachment.value = null
  actionForm.deliverableName = ''
  actionForm.reason = ''
  actionForm.awarded = null
  actionForm.awardAmount = ''
  actionForm.awardAmountText = ''
  actionForm.resultNote = ''
  actionForm.implementationDepartmentId = ''
  actionForm.supervisionDirector = ''
  actionForm.proposedSupervisors = ''
  actionError.value = ''
}
watch(() => props.initialTab, (tab) => {
  if (props.focused && tab) activeTab.value = isTaskTabAvailable(tab) ? tab : 'details'
})
watch(canViewReviewTab, available => {
  if (available && props.initialTab === 'review') activeTab.value = 'review'
})
watch(canViewCompleteTab, available => {
  if (available && props.initialTab === 'complete') activeTab.value = 'complete'
})
watch(canViewOperationsTab, available => {
  if (available && props.initialTab === 'operations') activeTab.value = 'operations'
})
watch(() => actionForm.awarded, (awarded) => {
  if (awarded) return
  actionForm.awardAmount = ''
  actionForm.awardAmountText = ''
  actionForm.implementationDepartmentId = ''
  actionForm.supervisionDirector = ''
  actionForm.proposedSupervisors = ''
})
type TaskAction = 'pause' | 'resume' | 'submit' | 'approve' | 'return' | 'submit-opening' | 'review-opening-approve' | 'review-opening-return'
const actionMutation = useMutation(async (action: TaskAction) => {
  const row = task.value
  if (!row) throw new Error('任务详情尚未加载，请稍后重试。')
  const id = row.taskId
  const version = row.version
  if (action === 'pause') {
    if (!actionForm.reason.trim()) throw new Error('请填写暂停原因。')
    return pauseInternalTenderTask(id, version, actionForm.reason.trim())
  }
  if (action === 'resume') return resumeInternalTenderTask(id, version)
  if (action === 'submit') {
    const deliverableName = actionForm.deliverableName.trim()
    if (!deliverableName) throw new Error('请填写成果名称。')
    const file = selectedAttachment.value
    if (!file) return submitInternalTenderDeliverable(id, version, deliverableName)
    return uploadTenderBusinessAttachment({
      taskId: id,
      deliverableName,
      expectedBusinessVersion: version,
      file,
    })
  }
  if (action === 'submit-opening') {
    if (actionForm.awarded === null) throw new Error('请选择是否中标')
    return submitInternalTenderCaseResult(id, version, {
      awarded: actionForm.awarded,
      awardAmount: actionForm.awarded ? Number(actionForm.awardAmount) : null,
      awardAmountText: actionForm.awarded ? actionForm.awardAmountText.trim() : null,
      resultNote: actionForm.resultNote.trim(),
      implementationDepartmentId: actionForm.awarded ? actionForm.implementationDepartmentId.trim() : null,
      supervisionDirector: actionForm.awarded ? actionForm.supervisionDirector.trim() : null,
      proposedSupervisors: actionForm.awarded ? actionForm.proposedSupervisors.trim() || null : null,
    })
  }
  if (action === 'review-opening-approve' || action === 'review-opening-return') {
    if (!latestResultRevision.value) throw new Error('尚未读取最新开标结果。')
    if (action === 'review-opening-return' && !actionForm.reason.trim()) throw new Error('退回时必须填写退回意见。')
    return reviewInternalTenderCaseResult(id, latestResultRevision.value.resultId, version, action === 'review-opening-approve', actionForm.reason.trim())
  }
  if (action === 'return' && !actionForm.reason.trim()) throw new Error('请填写退回原因。')
  if (!submittedDeliverable.value) throw new Error('尚未读取当前待审核成果。')
  return reviewInternalTenderDeliverable(id, submittedDeliverable.value.deliverableId, version, action === 'approve', actionForm.reason.trim())
}, {
  retry: false,
  onSuccess: async (_result, action) => {
    selectedAttachment.value = null
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', taskId.value]),
      queryClient.invalidateQueries(['internal', 'task-flow', 'task', taskId.value]),
      queryClient.invalidateQueries(['internal', 'task-flow', 'case', task.value?.caseId || '']),
      queryClient.invalidateQueries(['internal', 'tender', 'case-snapshot', task.value?.caseId || '']),
      queryClient.invalidateQueries(['internal', 'tender', 'case-read-model', task.value?.caseId || '']),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'tender', 'cases']),
      queryClient.invalidateQueries(['internal', 'tender', 'general-task-definition', taskId.value]),
      queryClient.invalidateQueries(['internal', 'tender', 'case-result-submissions', task.value?.caseId || '']),
      queryClient.invalidateQueries(['internal', 'finance', 'task-state', taskId.value]),
    ])
    resetActionForm()
    if (action === 'submit-opening') ElMessage.success('已提交，等待主管审核。')
    else if (!(action === 'submit' && 'businessLink' in (_result || {}))) ElMessage.success('任务操作已保存。')
    if (props.focused && ['approve', 'return', 'review-opening-approve', 'review-opening-return'].includes(action)) emit('close')
  },
})
async function runAction(action: TaskAction) {
  if (actionMutation.isLoading.value) return
  actionError.value = ''
  if (action === 'submit-opening') {
    if (!canSubmitOpeningResult.value || !await validateOpening()) return
    if (actionMutation.isLoading.value || !canSubmitOpeningResult.value) return
  }
  try { await actionMutation.mutateAsync(action) }
  catch (error) {
    if (isBusinessUploadCancelled(error)) return
    const message = error instanceof Error ? error.message : '任务操作失败，请刷新后重试。'
    await Promise.allSettled([
      taskQuery.refetch(),
      queryClient.invalidateQueries(['internal', 'tender', 'case-result-submissions', task.value?.caseId || '']),
    ])
    // 刷新可能触发表单重置；保留原始业务错误，刷新失败也不自动重放命令。
    actionError.value = message
  }
}
async function deleteAdditionalTask() {
  if (!task.value || deletingTask.value) return
  deletingTask.value = true
  try {
    const result = await ElMessageBox.prompt('仅可删除尚未开始办理且没有业务记录的手动新增任务；暂停或恢复、分配和排期不影响删除。删除会保留原因和操作历史。', '删除追加任务', { inputPlaceholder: '请填写删除原因', inputValidator: (value: string) => Boolean(value?.trim()) || '请填写删除原因', confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' })
    await deleteInternalTenderTask(taskId.value, task.value!.version, result.value.trim())
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', taskId.value]),
      queryClient.invalidateQueries(['internal', 'tender', 'case-read-model', task.value?.caseId || '']),
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'cases']),
    ])
    ElMessage.success('追加任务已删除，操作历史已保留。')
    if (props.embedded) emit('close')
    else await router.push('/tasks')
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    actionError.value = error instanceof Error ? error.message : '删除失败，请刷新后重试。'
  } finally { deletingTask.value = false }
}
function selectAttachment(files: BusinessAttachmentFile[]) { selectedAttachment.value = files[0] || null }
const loading = computed(() => hasInternalSession.value && Boolean(taskId.value) && taskQuery.isFetching.value && !readModel.value)
const errorMessage = computed(() => taskQuery.error.value instanceof Error ? safeText(taskQuery.error.value.message) : '')
const permissionDenied = computed(() => errorMessage.value.includes('权限') || errorMessage.value.includes('无权'))
const notFound = computed(() => errorMessage.value.includes('不存在') || errorMessage.value.includes('404'))

const taskStatusMeta = computed(() => tenderTaskStatusTag(task.value?.status, Boolean(task.value?.executorAccountId) && !task.value?.assignmentPending, task.value?.deleted, task.value?.applicability))
const taskStatusLabel = computed(() => taskStatusMeta.value.label)
const taskTypes: Record<string, string> = {
  BID_DOCUMENT: '标书制作',
  OPENING_RESULT: '开标结果登记',
  RESULT_HANDOVER: '结果移交',
  GENERAL: '其他任务',
  BOND_PAYMENT: '保证金/保函费支付',
  BOND_REFUND: '保证金退回登记',
  COMMISSION_COLLECTION: '委托金收取',
  TENDER_SETTLEMENT: '投标任务结算',
  EXPENSE_REIMBURSEMENT: '业务成本报销',
  PERFORMANCE_BOND_REFUND: '履约保证金回收',
  SETTLEMENT: '旧版投标任务结算（仅查看）',
}
const attachmentTypes: Record<string, string> = {
  TASK_DELIVERABLE: '任务成果',
  TENDER_CASE_AWARD_NOTICE: '中标通知书',
}

function safeText(value: string | null | undefined, fallback = '—'): string {
  if (!value) return fallback
  return value.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '内部编号')
}

function displayDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '—'
  if (!withTime && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', withTime
    ? { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function retry() {
  void queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', taskId.value])
  void queryClient.invalidateQueries(['internal', 'task-flow', 'task', taskId.value])
  if (financeApplicable.value) {
    void queryClient.invalidateQueries(['internal', 'finance', 'disposition-requests', taskId.value])
    void queryClient.invalidateQueries(['internal', 'finance', 'task-context', taskId.value])
    void queryClient.invalidateQueries(['internal', 'finance', 'task-relationships', taskId.value])
    void queryClient.invalidateQueries(['internal', 'finance', 'task-registration-availability'])
    void queryClient.invalidateQueries(['internal', 'finance', 'task-state', taskId.value])
    void queryClient.invalidateQueries(['internal', 'finance', 'settlement-ledger', taskId.value])
  }
}
function returnToCaseTaskList(row: { caseId: string }) {
  if (props.embedded) { emit('close'); return }
  void router.push(`/tenders/${encodeURIComponent(row.caseId)}`)
}

</script>

<template>
  <div class="internal-task-detail-page" :class="{ 'internal-task-detail-page--operations-only': props.operationsOnly, 'internal-task-detail-page--review-only': props.reviewOnly }" data-testid="internal-task-detail">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <template v-else>
    <section v-if="!hasInternalSession" class="panel task-detail-state" data-testid="task-detail-session">
      <el-result icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '使用页面右上角“连接后端”登录后，才能查看授权范围内的任务。'" />
    </section>

    <section v-else-if="!taskId" class="panel task-detail-state" data-testid="task-detail-invalid">
      <el-result icon="warning" title="任务链接无效" sub-title="返回任务列表后重新选择任务。">
      </el-result>
    </section>

    <section v-else-if="loading" class="panel task-detail-state" aria-live="polite" data-testid="task-detail-loading">
      <el-skeleton :rows="8" animated />
      <p class="task-detail-state-caption">正在读取任务详情及关联记录…</p>
    </section>

    <section v-else-if="errorMessage && (!readModel || permissionDenied || notFound)" class="panel task-detail-state" :data-testid="permissionDenied ? 'task-detail-forbidden' : notFound ? 'task-detail-not-found' : 'task-detail-error'">
      <el-result
        :icon="permissionDenied || notFound ? 'warning' : 'error'"
        :title="permissionDenied ? '当前账号无权查看此任务' : notFound ? '任务不存在或已不可访问' : '任务详情暂时无法读取'"
        :sub-title="permissionDenied || notFound ? '任务访问范围由后端会话和当前任务分配关系决定。' : errorMessage"
      >
        <template #extra>
          <el-button v-if="!permissionDenied && !notFound" @click="retry">重新加载</el-button>
        </template>
      </el-result>
    </section>

    <section v-else-if="!task || !readModel" class="panel task-detail-state" data-testid="task-detail-empty">
      <el-empty description="当前授权范围内未返回任务详情" />
    </section>

    <template v-else-if="task && readModel">
      <section v-if="props.operationsOnly || props.reviewOnly" class="task-operation-dialog-summary">
        <div>
          <strong>{{ safeText(task.taskName, '未命名二级任务') }}</strong>
          <span>{{ task.taskCode }} · {{ taskTypes[task.taskType] || '任务类型待确认' }}</span>
        </div>
        <el-tag :type="taskStatusMeta.tone">{{ taskStatusLabel }}</el-tag>
      </section>
      <section v-else class="panel task-detail-overview">
        <div v-if="task.blocked && !isHistoricalTask" class="task-blocked-banner" role="alert" data-testid="task-blocked-banner">
          <template v-if="taskBlockers.length"><p v-for="blocker in taskBlockers" :key="`${blocker.taskId}-${blocker.reason}`">被前置任务【{{ safeText(blocker.taskName, '前置条件') }}】阻塞：{{ safeText(blocker.reason, '前置任务尚未完成') }}</p></template>
          <p v-else-if="taskFlowQuery.isFetching.value">正在读取阻塞原因…</p>
          <p v-else>前置任务尚未完成，阻塞详情暂时无法读取，请刷新后核对。</p>
        </div>
        <el-alert v-if="task.deleted" type="info" title="此追加任务已删除，仅保留历史记录。" :closable="false" show-icon />
        <el-alert v-if="isHistoricalTask" type="info" title="此任务已退出投标流程，可查看历史成果和附件。" :closable="false" show-icon />
        <div class="task-detail-title-row">
          <div>
            <span class="task-detail-eyebrow">{{ task.taskCode }} · {{ taskTypes[task.taskType] || '任务类型待确认' }}</span>
            <h1>{{ safeText(task.taskName, '未命名二级任务') }}</h1>
          </div>
          <div class="task-detail-badges">
            <el-tag :type="taskStatusMeta.tone">{{ taskStatusLabel }}</el-tag>
            <el-tag v-if="bondRefundSkipReason" type="info" data-testid="bond-refund-skipped">已跳过：{{ bondRefundSkipReason }}</el-tag>
            <el-tag v-if="!isHistoricalTask && task.requiredTask && task.applicability !== 'NOT_APPLICABLE'" type="warning">必需任务</el-tag>
            <el-tag v-if="!isHistoricalTask && task.blocked && task.applicability !== 'NOT_APPLICABLE'" type="danger">已阻塞</el-tag>
          </div>
        </div>

        <dl class="task-detail-fields">
          <div><dt>一级任务负责人</dt><dd>{{ safeText(task.responsibleDisplayName, '未提供') }}</dd></div>
          <div><dt>执行人</dt><dd>{{ safeText(task.executorDisplayName, '未分配') }}</dd></div>
          <div><dt>开始时间</dt><dd>{{ displayDate(task.plannedStartAt, true) }}</dd></div>
          <div><dt>结束时间</dt><dd>{{ displayDate(task.plannedEndAt, true) }}</dd></div>
          <div v-if="businessDeadline"><dt>业务截止</dt><dd>{{ displayDate(businessDeadline, true) }}</dd></div>
          <div><dt>实际完成</dt><dd>{{ displayDate(task.actualCompletedAt, true) }}</dd></div>
          <div v-if="task.taskType === 'BOND_PAYMENT'" data-testid="bond-payment-amount"><dt>{{ bondDefinitionAmountLabel }}</dt><dd v-if="financeRelationshipContext">{{ formatTaskFinanceAmount(financeRelationshipContext.bondAmountCny) }}</dd><dd v-else-if="financeRelationshipsQuery.isFetching.value">正在读取</dd><dd v-else>当前不可见</dd></div>
          <div v-if="task.taskType === 'BOND_PAYMENT' && financeRelationshipContext?.bondTypeCode === 'BID_GUARANTEE_FEE'" data-testid="guarantee-fee-responsibility"><dt>投标保函费责任（已保存路线）</dt><dd>{{ selectedFinanceRelationshipRule ? routeLabel(selectedFinanceRelationshipRule.routeCode) : '待定' }}</dd></div>
          <div v-if="task.taskType === 'BOND_PAYMENT' && financeRelationshipContext" data-testid="bond-payment-entrustment"><dt>{{ financeRelationshipContext.bondTypeCode === 'BID_GUARANTEE_FEE' ? '保函费是否委托' : '保证金是否委托' }}</dt><dd>{{ entrustmentStatusLabel(financeRelationshipContext.bondEntrustmentStatus) }}</dd></div>
          <div v-if="task.taskType === 'BOND_REFUND'" data-testid="bond-refund-entrustment">
            <dt>是否委托（继承投标任务拓展）</dt>
            <dd v-if="financeRelationshipContext">{{ entrustmentStatusLabel(financeRelationshipContext.bondEntrustmentStatus) }}</dd>
            <dd v-else-if="financeRelationshipsQuery.isFetching.value">正在读取投标任务拓展</dd>
            <dd v-else-if="taskFlowQuery.data.value?.blocked">前置任务完成后读取原支付及委托信息</dd>
            <dd v-else-if="financeRelationshipsQuery.error.value">读取投标任务拓展失败：{{ financeRelationshipsQuery.error.value.message }}</dd>
            <dd v-else>投标任务拓展尚未记录保证金是否委托</dd>
          </div>
        </dl>
        <OpeningResultSummary v-if="isOpeningResult && confirmedOpeningResult" :result="confirmedOpeningResult" />
        <el-alert v-if="task.taskType === 'BOND_REFUND' && taskFlowQuery.data.value?.blocked" type="warning" title="前置任务未完成，暂不能办理保证金回收。请先完成开标结果确认。" :closable="false" show-icon />
        <div v-if="!props.focused && !embedded" class="task-guidance button-layout" aria-live="polite">
          <div><span class="task-guidance-identity">当前身份：{{ taskIdentityLabels }}</span><p>{{ taskGuidance }}</p></div>
          <el-button v-if="!props.focused && !settlementBlocked && (canViewReviewTab || canViewCompleteTab || canViewOperationsTab || task.assignmentPending && canManage) && (task.status !== 'COMPLETED' || canViewReviewTab)" type="primary" @click="goToNextAction">{{ nextActionLabel }}</el-button>
          <el-button v-if="embedded"  @click="emit('close')">关闭</el-button>
        </div>
      </section>

      <el-alert v-if="errorMessage" type="warning" title="任务重新读取失败，当前保留上次读取的信息和未提交内容" :description="errorMessage" :closable="false"><ActionButton @click="retry">重新读取任务</ActionButton></el-alert>
      <div v-if="props.focused && props.initialTab === 'details'" class="task-action-buttons">
        <el-button v-if="activeTab !== 'details'" @click="activeTab = 'details'">返回任务详情</el-button>
        <template v-else><el-button v-if="canViewOperationsTab" @click="activeTab = 'operations'">调整与特殊处理</el-button><el-button v-if="canViewReviewTab" type="primary" @click="activeTab = 'review'">前往审核</el-button></template>
      </div>
      <el-alert v-if="financialExceptionsQuery.error.value" type="error" :title="financeRequestError(financialExceptionsQuery.error.value, '任务资金申请加载失败')" :closable="false"><ActionButton @click="retry">重新读取</ActionButton></el-alert>
      <el-alert v-if="settlementBlocked && props.initialTab === 'complete'" type="warning" title="前置任务尚未完成，暂不能办理结算" description="请先完成适用前置任务，解除阻塞后再办理。" :closable="false" show-icon />
      <el-alert v-else-if="focusedTabUnavailable && task.assignmentPending" type="info" title="请先在所属一级任务中分配执行人。" :closable="false" show-icon />
      <el-alert v-else-if="focusedTabUnavailable && (!embedded || props.reviewOnly)" type="info" title="当前身份或任务阶段暂不可办理此入口" description="审核资格或任务阶段已发生变化，请关闭弹窗后刷新任务列表。" :closable="false" show-icon />
      <el-tabs v-if="!props.focused || focusedTabAvailable" v-model="activeTab" class="task-detail-tabs" :class="{ 'task-detail-tabs--focused': props.focused, 'task-detail-tabs--operations-only': props.operationsOnly }" stretch>
        <el-tab-pane v-if="!props.focused || activeTab === 'details'" label="详情" name="details">
          <div class="task-tab-content">
            <section v-if="!props.operationsOnly && task.taskType === 'GENERAL'" class="panel task-detail-section">
              <div class="task-section-heading"><div><h2>其他任务要求</h2></div></div>
              <el-skeleton v-if="generalDefinitionQuery.isFetching.value" :rows="2" animated />
              <el-alert v-else-if="generalDefinitionQuery.error.value" type="warning" :title="generalDefinitionQuery.error.value.message" :closable="false" show-icon />
              <dl v-else-if="generalDefinition" class="task-detail-fields"><div><dt>任务目标</dt><dd>{{ generalDefinition.taskGoal }}</dd></div><div><dt>财务业务</dt><dd>{{ generalFinanceScenarioLabel }}</dd></div></dl>
              <el-empty v-else description="当前任务没有独立的其他任务定义" :image-size="72" />
            </section>
            <SettlementPanel v-if="props.settlementFlow && !props.operationsOnly && task.taskType === 'TENDER_SETTLEMENT' && task.status === 'COMPLETED' && hasTaskAction('READ_SETTLEMENT')" :flow="props.settlementFlow" :task-id="task.taskId" :task-name="task.taskName" embedded read-only />
            <section v-if="!props.operationsOnly && financeApplicable" ref="financeRecordsSection" class="panel task-detail-section task-finance-records" data-testid="task-finance-records">
              <div class="task-section-heading"><div><h2>关联财务记录</h2><p>查看此任务关联的请款、收款申请及已确认收付款记录。</p></div></div>
              <TaskFinanceProgress :task-id="task.taskId" :task-status="task.status" :can-read-ledger="canReadTaskLedger" :settlement-department-id="task.taskType === 'TENDER_SETTLEMENT' ? task.departmentId || undefined : undefined" />
              <el-skeleton v-if="canReadTaskLedger && financeStateQuery.isFetching.value" :rows="1" animated />
              <el-alert v-else-if="canReadTaskLedger && task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && financeStateQuery.error.value" type="warning" :title="financeStateQuery.error.value instanceof ApiError && financeStateQuery.error.value.status === 403 ? '当前账号在所选部门下无权查看此任务的财务状态。' : '财务状态暂时无法确认，请刷新任务详情。'" :closable="false" show-icon />
              <div v-else-if="financeNeedsReview" class="task-finance-review-needed" role="status"><strong>财务记录需要复核</strong><span>请查看关联记录；如无法处理，请联系财务人员。</span></div>
              <el-button v-if="task.taskType === 'BOND_REFUND' && task.status === 'COMPLETED'" @click="router.push('/finance/income-registrations/data')">查看实际到账登记</el-button>
            </section>
            <section v-if="isOpeningResult && (resultSubmissions.length || resultSubmissionsQuery.isFetching.value)" class="panel task-detail-section" data-testid="task-opening-result-history">
              <div class="task-section-heading"><div><h2>开标结果历史</h2><p>只读查看各次提交及对应的主管审核意见。</p></div><span>{{ resultSubmissions.length }} 版</span></div>
              <el-table v-loading="resultSubmissionsQuery.isFetching.value" :data="resultSubmissions" row-key="resultId" border stripe>
                <el-table-column label="版本" width="90"><template #default="{ row }">第 {{ row.resultVersion }} 版</template></el-table-column><el-table-column label="结果" width="100"><template #default="{ row }">{{ row.awarded ? '中标' : '未中标' }}</template></el-table-column><el-table-column label="结果说明" min-width="200"><template #default="{ row }">{{ safeText(row.resultNote) }}</template></el-table-column><el-table-column label="中标金额" min-width="130"><template #default="{ row }">{{ row.awarded ? row.awardAmount ?? '—' : '—' }}</template></el-table-column><el-table-column label="提交时间" min-width="155"><template #default="{ row }">{{ displayDate(row.submittedAt, true) }}</template></el-table-column><el-table-column label="审核状态" width="110"><template #default="{ row }"><el-tag size="small" :type="statusTagMeta('bid.deliverableReview', row.reviewDecision || 'PENDING').tone">{{ enumStatusLabel('bid.deliverableReview', row.reviewDecision || 'PENDING') }}</el-tag></template></el-table-column><el-table-column label="审核意见" min-width="180"><template #default="{ row }">{{ safeText(row.reviewOpinion) }}</template></el-table-column>
                <el-table-column label="监理总监" min-width="130"><template #default="{ row }">{{ safeText(row.supervisionDirector, '—') }}</template></el-table-column>
                <el-table-column label="拟派监理" min-width="160"><template #default="{ row }">{{ safeText(row.proposedSupervisors, '—') }}</template></el-table-column>
              </el-table>
            </section>
            <TaskFinancialExceptionPanel v-if="hasFinancialExceptionHistory" mode="history" :task-id="task.taskId" :task-type="task.taskType" />
            <section v-if="readModel.noCollection.length" class="panel task-detail-section" data-testid="no-collection-history">
              <div class="task-section-heading"><div><h2>不收取委托金说明</h2><p>保留每次说明和审核结果。</p></div></div>
              <el-table :data="readModel.noCollection" border><el-table-column label="情况说明" prop="reason" min-width="260" /><el-table-column label="提交时间" min-width="160"><template #default="{ row }">{{ displayDate(row.occurredAt, true) }}</template></el-table-column><el-table-column label="审核结果" width="130"><template #default="{ row }">{{ row.decision === 'NO_COLLECTION_APPROVED' ? '审核通过' : row.decision === 'NO_COLLECTION_RETURNED' ? '退回补充' : '待审核' }}</template></el-table-column></el-table>
            </section>
            <section v-if="readModel.deliverables.length" ref="deliverablesSection" class="panel task-detail-section" data-testid="task-deliverables">
              <div class="task-section-heading"><div><h2>成果记录</h2><p>只读查看已提交及审核过的成果版本。</p></div><span>{{ readModel.deliverables.length }} 项</span></div>
              <el-table :data="readModel.deliverables" border stripe><el-table-column label="成果名称" min-width="190"><template #default="{ row }">{{ safeText(row.deliverableName, '未命名成果') }}</template></el-table-column><el-table-column label="提交时间" min-width="150"><template #default="{ row }">{{ displayDate(row.submittedAt, true) }}</template></el-table-column><el-table-column label="状态" width="110"><template #default="{ row }"><el-tag size="small" :type="statusTagMeta('bid.deliverable', row.status).tone">{{ enumStatusLabel('bid.deliverable', row.status) }}</el-tag></template></el-table-column><el-table-column label="版本" width="90"><template #default="{ row }">第 {{ row.version }} 版</template></el-table-column></el-table>
            </section>
            <section v-if="readModel.approvals.length" class="panel task-detail-section" data-testid="task-approvals">
              <div class="task-section-heading"><div><h2>审核记录</h2><p>展示与当前任务相关的历史审核状态。</p></div><span>{{ readModel.approvals.length }} 项</span></div>
              <el-table :data="readModel.approvals" border stripe><el-table-column label="审批事项" min-width="150"><template #default="{ row }">{{ row.businessType === 'TASK_DELIVERABLE' ? '任务成果审核' : '任务审批' }}</template></el-table-column><el-table-column label="状态" width="110"><template #default="{ row }"><el-tag size="small" :type="statusTagMeta('bid.approval', row.status).tone">{{ enumStatusLabel('bid.approval', row.status) }}</el-tag></template></el-table-column><el-table-column label="版本" width="90"><template #default="{ row }">第 {{ row.version }} 版</template></el-table-column><el-table-column label="发起时间" min-width="150"><template #default="{ row }">{{ displayDate(row.createdAt, true) }}</template></el-table-column><el-table-column label="最近更新" min-width="150"><template #default="{ row }">{{ displayDate(row.updatedAt, true) }}</template></el-table-column></el-table>
            </section>
            <section v-if="readModel.attachments.length" ref="attachmentsSection" class="panel task-detail-section" data-testid="task-attachments">
              <div class="task-section-heading"><div><h2>附件记录</h2><p>展示任务成果附件的名称、类型及上传时间。</p></div><span>{{ readModel.attachments.length }} 个</span></div>
                            <el-table :data="readModel.attachments" border stripe><el-table-column label="文件名称" min-width="210"><template #default="{ row }">{{ safeText(row.originalFilename, '未命名附件') }}</template></el-table-column><el-table-column label="关联类型" min-width="130"><template #default="{ row }">{{ attachmentTypes[row.businessType] || '任务附件' }}</template></el-table-column><el-table-column label="版本" width="90"><template #default="{ row }">第 {{ row.version }} 版</template></el-table-column><el-table-column label="上传时间" min-width="155"><template #default="{ row }">{{ displayDate(row.uploadedAt, true) }}</template></el-table-column><el-table-column label="操作" width="90" fixed="right"><template #default="{ row }"><TableRowActions><ActionButton @click="downloadAttachmentRecord(row)">下载</ActionButton></TableRowActions></template></el-table-column></el-table>
            </section>
            <el-empty v-if="!readModel.noCollection.length && !readModel.deliverables.length && !readModel.approvals.length && !readModel.attachments.length && (!isOpeningResult || !resultSubmissions.length) && !resultSubmissionsQuery.isFetching.value && task.taskType !== 'GENERAL' && !financeApplicable" description="暂无成果、审核或附件记录" :image-size="72" />
            <div class="task-tab-footer"><el-button @click="retry">刷新详情</el-button></div>
          </div>
        </el-tab-pane>

        <el-tab-pane v-if="canViewOperationsTab && (!props.focused || activeTab === 'operations')" label="调整与特殊处理" name="operations">
          <div class="task-tab-content">
            <section v-if="task.taskType === 'BOND_PAYMENT' && currentBondTypeCode" class="panel task-detail-section task-action-section">
              <div class="task-section-heading"><div><h2>保证金/保函费办理类型</h2></div></div>
              <div class="task-action-inline"><span>当前类型：{{ bondTypeLabel(currentBondTypeCode) }}</span><el-button v-if="canChangeBondType && !bondTypeEditorOpen" @click="openBondTypeEditor">更正类型</el-button></div>
              <p v-if="caseFlowQuery.data.value?.bondTypeChangeBlockers?.length" class="task-action-note">{{ caseFlowQuery.data.value.bondTypeChangeBlockers.join('；') }}</p>
              <template v-if="canChangeBondType && bondTypeEditorOpen">
                <el-form label-position="top">
                  <el-form-item label="更正为" required><el-select v-model="bondTypeForm.bondTypeCode"><el-option label="投标保证金" value="BID_BOND" /><el-option label="投标保函费" value="BID_GUARANTEE_FEE" /></el-select></el-form-item>
                  <el-form-item label="更正原因" required><el-input v-model="bondTypeForm.reason" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="说明类型更正依据" /></el-form-item>
                </el-form>
                <el-alert v-if="bondTypeChangeError" type="error" :closable="false" :title="bondTypeChangeError" />
                <div class="task-action-inline button-group"><el-button :disabled="bondTypeMutation.isLoading.value" @click="bondTypeEditorOpen = false">取消</el-button><el-button type="primary" :loading="bondTypeMutation.isLoading.value" :disabled="!bondTypeForm.reason.trim() || bondTypeForm.bondTypeCode === currentBondTypeCode" @click="saveBondTypeChange">保存更正</el-button></div>
              </template>
            </section>
            <TaskFundsRequestPanel :settlement-flow="props.settlementFlow" v-if="hasFinanceTaskAdjustments && task.status !== 'CANCELLED'" mode="configuration" :task-id="task.taskId" :task-version="task.version" :task-type="task.taskType" :allowed-actions="taskActions" />
            <el-alert v-if="revokeFinanceError" type="error" :title="revokeFinanceError" :closable="false" show-icon />
            <section v-if="financeLedger?.allowedActions.includes('REVOKE_OBLIGATION') && revocableFinanceObligations.length" class="panel task-detail-section task-finance-revocations">
              <div class="task-section-heading"><div><h2>误建往来纠正</h2><p>仅撤销尚未收付、未关联请款的误建记录，保留原因和审计记录。</p></div></div>
              <div v-for="row in revocableFinanceObligations" :key="row.id" class="task-action-inline"><span>{{ row.direction === 'INCOME' ? '收款' : '付款' }} · {{ Number(row.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }} 元</span><ActionButton type="danger" :loading="revokeFinanceMutation.isLoading.value" @click="revokeFinanceObligation(row)">撤销误建记录</ActionButton></div>
            </section>
            <section v-if="canManageTaskState || canDeleteAdditionalTask" ref="actionSection" class="panel task-detail-section task-action-section">
              <div v-if="!props.operationsOnly" class="task-section-heading"><div><h2>任务状态与特殊操作</h2><p>暂停、恢复或删除等改变任务配置和状态的操作在此办理；正常成果与财务业务请前往“完成”。</p></div></div>
              <el-alert v-if="actionError" type="error" :title="actionError" :closable="false" show-icon />
              <div v-if="canManageTaskState" class="task-action-block"><h3>任务状态</h3><template v-if="task.status === 'PAUSED'"><el-button :loading="actionMutation.isLoading.value" @click="runAction('resume')">恢复任务</el-button></template><template v-else><div class="task-action-inline"><el-input v-model="actionForm.reason" maxlength="200" placeholder="暂停原因" /><el-button :loading="actionMutation.isLoading.value" @click="runAction('pause')">暂停任务</el-button></div></template></div>
              <div v-if="canDeleteAdditionalTask" class="task-action-block task-delete-action"><h3>删除未办理任务</h3><p class="task-action-note">手动新增、尚未开始办理且没有业务记录的任务可删除；暂停或恢复不影响删除，删除原因和操作历史会保留。</p><el-button type="danger" plain :loading="deletingTask" @click="deleteAdditionalTask">删除任务</el-button></div>
            </section>
            <el-empty v-if="!canManageTaskState && !canDeleteAdditionalTask && !revocableFinanceObligations.length && !hasFinanceTaskAdjustments" description="当前任务没有可办理的调整或特殊处理" :image-size="72" />
          </div>
        </el-tab-pane>

        <el-tab-pane v-if="canViewCompleteTab && (!props.focused || activeTab === 'complete')" label="完成" name="complete">
          <div ref="completionSection" class="task-tab-content">
            <TaskFundsRequestPanel :settlement-flow="props.settlementFlow" v-if="financeApplicable && !['COMPLETED', 'CANCELLED'].includes(task.status)" mode="completion" :task-id="task.taskId" :task-name="task.taskName" :task-version="task.version" :task-type="task.taskType" :allowed-actions="taskActions" :no-collection-submissions="readModel.noCollection" @no-collection-saved="returnToCaseTaskList(task)" />
            <CaseExpenseClaimPanel
              v-if="task.taskType === 'EXPENSE_REIMBURSEMENT' && (canHandleExpense || canHandleFinanceTask)"
              :case-id="task.caseId"
              :task-id="task.taskId"
            />

            <section v-if="canSubmitOpeningResult || canSubmit || completionDeliverable" class="panel task-detail-section task-action-section">
              <div class="task-section-heading"><div><h2>提交完成内容</h2><p v-if="!canSubmitOpeningResult">在此登记本次成果，并提交需要审核的附件。</p></div></div>
              <el-alert v-if="actionError" type="error" :title="actionError" :closable="false" show-icon />
              <div v-if="canSubmitOpeningResult" ref="openingFormRoot" class="task-action-block opening-result-form" @keydown="submitFormOnEnter($event, () => runAction('submit-opening'), actionMutation.isLoading.value)">
                <h3>登记开标结果</h3>
                <el-form label-position="top" :disabled="actionMutation.isLoading.value" @submit.prevent>
                  <el-form-item label="是否中标" required :error="openingErrors.awarded">
                    <el-radio-group v-model="actionForm.awarded" class="opening-result-control" data-validation-control aria-label="是否中标" :aria-invalid="Boolean(openingErrors.awarded)" :aria-describedby="openingErrorDescription('awarded')"><el-radio :value="false">未中标</el-radio><el-radio :value="true">中标</el-radio></el-radio-group>
                    <template #error="{ error }"><div :id="openingErrorDescription('awarded')" class="el-form-item__error" role="alert">{{ error }}</div></template>
                  </el-form-item>
                  <el-form-item label="结果说明"><el-input v-model="actionForm.resultNote" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="填写开标结果说明" /></el-form-item>
                  <template v-if="actionForm.awarded">
                    <div class="task-action-grid">
                      <el-form-item label="中标金额" required :error="openingErrors.awardAmount">
                        <el-input v-model="actionForm.awardAmount" inputmode="decimal" placeholder="请输入金额" :aria-invalid="Boolean(openingErrors.awardAmount)" :aria-describedby="openingErrorDescription('awardAmount')" />
                        <template #error="{ error }"><div :id="openingErrorDescription('awardAmount')" class="el-form-item__error" role="alert">{{ error }}</div></template>
                      </el-form-item>
                      <el-form-item label="金额文字描述" required :error="openingErrors.awardAmountText">
                        <el-input v-model="actionForm.awardAmountText" placeholder="例如：人民币壹佰万元整" :aria-invalid="Boolean(openingErrors.awardAmountText)" :aria-describedby="openingErrorDescription('awardAmountText')" />
                        <template #error="{ error }"><div :id="openingErrorDescription('awardAmountText')" class="el-form-item__error" role="alert">{{ error }}</div></template>
                      </el-form-item>
                      <el-form-item label="实施部门" required :error="openingErrors.implementationDepartmentId">
                        <el-input v-model="actionForm.implementationDepartmentId" placeholder="填写实施部门" :aria-invalid="Boolean(openingErrors.implementationDepartmentId)" :aria-describedby="openingErrorDescription('implementationDepartmentId')" />
                        <template #error="{ error }"><div :id="openingErrorDescription('implementationDepartmentId')" class="el-form-item__error" role="alert">{{ error }}</div></template>
                      </el-form-item>
                      <el-form-item label="监理总监" required :error="openingErrors.supervisionDirector">
                        <el-input v-model="actionForm.supervisionDirector" placeholder="填写监理总监" :maxlength="300" :aria-invalid="Boolean(openingErrors.supervisionDirector)" :aria-describedby="openingErrorDescription('supervisionDirector')" />
                        <template #error="{ error }"><div :id="openingErrorDescription('supervisionDirector')" class="el-form-item__error" role="alert">{{ error }}</div></template>
                      </el-form-item>
                      <el-form-item label="拟派监理">
                        <el-input v-model="actionForm.proposedSupervisors" placeholder="填写拟派监理（选填）" :maxlength="300" />
                      </el-form-item>
                    </div>
                  </template>
                  <el-button type="primary" :loading="actionMutation.isLoading.value" @click="runAction('submit-opening')">提交</el-button>
                </el-form>
              </div>
              <div v-if="canSubmit" class="task-action-block">
                <el-form label-position="top">
                  <el-form-item label="本次成果名称" required>
                    <el-input v-model="actionForm.deliverableName" aria-label="本次成果名称" maxlength="100" show-word-limit placeholder="例如：投标文件定稿" />
                  </el-form-item>
                  <el-form-item label="本次成果附件（选填）">
                    <BusinessFileInput :disabled="actionMutation.isLoading.value" button-label="+ 上传成果附件" @select="selectAttachment" />
                    <div v-if="selectedAttachment" class="task-action-inline">
                      <span v-if="!actionMutation.isLoading.value">已选择：{{ selectedAttachment.name }}</span>
                      <el-button :disabled="actionMutation.isLoading.value" @click="selectedAttachment = null">移除待传文件</el-button>
                    </div>
                  </el-form-item>
                </el-form>
                <el-button type="primary" :disabled="!actionForm.deliverableName.trim() || task.blocked" :loading="actionMutation.isLoading.value" @click="runAction('submit')">{{ task.status === 'RETURNED' ? '重新提交审核' : '提交成果审核' }}</el-button>
              </div>
              <div v-if="completionDeliverable" class="task-action-block">
                <h3>本次成果附件</h3>
                <p class="task-action-note">提交说明：{{ safeText(completionDeliverable.deliverableName, '未命名成果') }}</p>
                <ul v-if="completionAttachments.length" aria-label="本次成果附件" class="task-review-attachment-list">
                  <li v-for="file in completionAttachments" :key="file.documentVersionId || file.attachmentId">
                    <div class="task-review-attachment-list__meta">
                      <strong :title="file.originalFilename">{{ safeText(file.originalFilename, '未命名附件') }}</strong>
                      <small>{{ formatDocumentBytes(file.byteLength ?? -1) }} · 上传于 {{ displayDate(file.uploadedAt, true) }}</small>
                    </div>
                    <div class="task-review-attachment-list__actions">
                      <ActionButton v-if="canPreviewTaskAttachment(file)" @click="taskAttachmentPreview = file">预览</ActionButton>
                      <span v-else>请下载后查看</span>
                      <ActionButton v-if="file.documentVersionId" tag="a" :href="attachmentDownloadUrl(file)" :download="file.originalFilename">下载</ActionButton>
                    </div>
                  </li>
                </ul>
                <p v-else class="task-action-note">本次成果还没有附件。</p>
              </div>
            </section>
            <el-empty v-if="!canSubmitOpeningResult && !canSubmit && !completionDeliverable && !financeApplicable && task.taskType !== 'TENDER_SETTLEMENT'" :description="task.taskType === 'SETTLEMENT' ? '旧版结算任务仅保留历史查看，不支持新建财务登记' : '当前任务没有待办理的完成事项'" :image-size="72" />
          </div>
        </el-tab-pane>

        <el-tab-pane v-if="canViewReviewTab && (!props.focused || activeTab === 'review')" label="审核" name="review">
          <div class="task-tab-content">
            <section v-if="canReview || canReviewOpeningResult" class="panel task-detail-section task-action-section">
              <div class="task-section-heading"><div><h2>审核提交内容</h2></div></div>
              <el-alert v-if="actionError" type="error" :title="actionError" :closable="false" show-icon />
              <div v-if="canReviewOpeningResult" class="task-action-block">
                <h3>审核开标结果</h3>
                <el-descriptions v-if="latestResultRevision" :column="2" border size="small">
                  <el-descriptions-item label="结果">{{ latestResultRevision.awarded ? '中标' : '未中标' }}</el-descriptions-item>
                  <el-descriptions-item label="版本">第 {{ latestResultRevision.resultVersion }} 版</el-descriptions-item>
                  <el-descriptions-item label="结果说明" :span="2">{{ safeText(latestResultRevision.resultNote, '—') }}</el-descriptions-item>
                  <el-descriptions-item v-if="latestResultRevision.awarded" label="中标金额">{{ latestResultRevision.awardAmount ?? '—' }}</el-descriptions-item>
                  <el-descriptions-item v-if="latestResultRevision.awarded" label="金额文字描述">{{ safeText(latestResultRevision.awardAmountText, '—') }}</el-descriptions-item>
                  <el-descriptions-item v-if="latestResultRevision.awarded" label="实施部门">{{ safeText(latestResultRevision.implementationDepartmentId, '—') }}</el-descriptions-item>
                  <el-descriptions-item v-if="latestResultRevision.awarded" label="监理总监">{{ safeText(latestResultRevision.supervisionDirector, '—') }}</el-descriptions-item>
                  <el-descriptions-item v-if="latestResultRevision.awarded" label="拟派监理">{{ safeText(latestResultRevision.proposedSupervisors, '—') }}</el-descriptions-item>
                  <el-descriptions-item v-if="latestResultRevision.awardNoticeAttachmentId || latestResultRevision.awardNoticeDocumentVersionId" label="中标通知书">
                    <ActionButton v-if="latestResultRevision.awardNoticeDocumentVersionId" type="primary" tag="a" :href="awardNoticeContentUrl(latestResultRevision.awardNoticeDocumentVersionId)" download>按固定版本下载</ActionButton>
                    <span v-else>已上传（待补固定版本）</span>
                  </el-descriptions-item>
                </el-descriptions>
                <el-input v-model="actionForm.reason" type="textarea" :rows="2" placeholder="退回时必须填写退回意见；审核通过可填写审核说明" />
                <div class="task-action-buttons button-group">
                  <el-button type="primary" :loading="actionMutation.isLoading.value" @click="runAction('review-opening-approve')">审核通过</el-button>
                  <el-button :disabled="!actionForm.reason.trim()" :loading="actionMutation.isLoading.value" @click="runAction('review-opening-return')">退回补充</el-button>
                </div>
              </div>
              <div v-if="canReview" class="task-action-block task-review-block">
                <div v-if="submittedDeliverable" class="task-review-submission">
                  <strong>{{ safeText(submittedDeliverable.deliverableName, '未命名成果') }}</strong>
                  <span>提交时间：{{ displayDate(submittedDeliverable.submittedAt, true) }} · 第 {{ submittedDeliverable.version }} 版</span>
                </div>
                <div class="task-review-evidence">
                  <section class="task-review-evidence__files" aria-label="本次提交附件">
                    <div class="task-review-evidence__heading"><strong>本次提交附件</strong><span>{{ currentSubmissionAttachments.length }} 个</span></div>
                    <el-empty v-if="!currentSubmissionAttachments.length" description="本次提交没有附件" :image-size="56" />
                    <ul v-else class="task-review-attachment-list">
                      <li v-for="file in currentSubmissionAttachments" :key="file.attachmentId">
                        <div class="task-review-attachment-list__meta">
                          <strong :title="file.originalFilename">{{ safeText(file.originalFilename, '未命名附件') }}</strong>
                          <small>{{ formatDocumentBytes(file.byteLength ?? -1) }} · 上传于 {{ displayDate(file.uploadedAt, true) }}</small>
                        </div>
                        <div class="task-review-attachment-list__actions">
                          <ActionButton v-if="canPreviewTaskAttachment(file)" @click="previewReviewAttachment(file)">预览</ActionButton>
                          <el-tag v-else size="small" type="info">下载查看</el-tag>
                          <ActionButton @click="downloadReviewAttachment(file)">下载</ActionButton>
                        </div>
                      </li>
                    </ul>
                    <p class="task-review-evidence__hint">PDF 和图片可直接预览；Word、Excel、压缩包请下载查看。</p>
                  </section>
                  <section class="task-review-evidence__preview" aria-label="附件预览">
                    <template v-if="reviewAttachmentPreviewName">
                      <div class="task-review-evidence__preview-heading"><strong>{{ safeText(reviewAttachmentPreviewName, '附件预览') }}</strong><ActionButton @click="clearReviewAttachmentPreview">关闭预览</ActionButton></div>
                      <el-alert v-if="reviewAttachmentPreviewError" type="error" :title="reviewAttachmentPreviewError" :closable="false" show-icon />
                      <iframe v-else-if="reviewAttachmentPreviewUrl && reviewAttachmentPreviewKind === 'pdf'" :key="reviewAttachmentPreviewUrl" :src="reviewAttachmentPreviewUrl" title="投标文件附件预览" @load="reviewPdfLoaded" @error="reviewPreviewFailed" />
                      <img v-else-if="reviewAttachmentPreviewUrl" :key="reviewAttachmentPreviewUrl" :src="reviewAttachmentPreviewUrl" :alt="reviewAttachmentPreviewName" @error="reviewPreviewFailed" />
                      <p v-else-if="!reviewAttachmentPreviewError" role="status">正在核验预览权限…</p>
                      <p class="task-review-evidence__hint">无法预览时，请使用附件列表中的下载入口查看。</p>
                    </template>
                    <el-empty v-else description="选择 PDF 或图片附件预览" :image-size="56" />
                  </section>
                </div>
                <el-form label-position="top"><el-form-item label="审核意见"><el-input v-model="actionForm.reason" aria-label="成果审核意见" type="textarea" :rows="3" placeholder="通过时可填写说明；退回时请说明需要补充的内容" /></el-form-item></el-form>
                <div class="task-action-buttons button-layout"><el-button type="primary" :disabled="!submittedDeliverable" :loading="actionMutation.isLoading.value" @click="runAction('approve')">审核通过</el-button><el-button :disabled="!actionForm.reason.trim()" :loading="actionMutation.isLoading.value" @click="runAction('return')">退回补充</el-button><ActionButton v-if="!props.focused"  @click="activeTab = 'details'">查看历史成果记录</ActionButton></div>
              </div>
            </section>
            <CommissionCollectionDecision v-if="canReviewNoCollection" mode="review" :task-id="task.taskId" :task-version="task.version" :allowed-actions="taskActions" :submissions="readModel.noCollection" @saved="returnToCaseTaskList(task)" />
            <TaskFinancialExceptionPanel v-if="canReviewFinancialException" mode="review" :task-id="task.taskId" :task-type="task.taskType" />
            <el-empty v-if="!canReview && !canReviewOpeningResult && !canReviewNoCollection && !canReviewFinancialException" description="当前账号没有待审核内容" :image-size="72" />
          </div>
        </el-tab-pane>
      </el-tabs>
    </template>
    </template>
    <DocumentVersionPreview :version="taskAttachmentPreviewVersion" :business-department-id="selectedBusinessDepartment()" @close="taskAttachmentPreview = null" />
  </div>
</template>

<style scoped lang="scss" src="./TenderTaskDetail.scss"></style>
