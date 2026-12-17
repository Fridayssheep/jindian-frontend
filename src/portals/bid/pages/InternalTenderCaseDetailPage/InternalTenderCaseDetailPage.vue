<script setup lang="ts">
import { BOND_EXEMPTION } from '../../services/internalEntrustmentMapping'
import { entrustmentPartyLabel } from '../../config/entrustment'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import type { InternalTenderDictionaryItem } from '../../services/tender/entrustments'
import SecondaryTaskTable from '../../../../shared/components/tasks/SecondaryTaskTable/SecondaryTaskTable.vue'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../../shared/types/ui/TableRowActions'
import type { TaskDisplayRow } from '../../../../shared/types/tasks/TaskDisplayTypes'
import TaskOverview from '../../../../shared/components/tasks/TaskOverview/TaskOverview.vue'
import { storeToRefs } from 'pinia'
import { useSettlement } from '../../../../shared/composable/finance/useSettlement'
import { bidSettlementAdapter } from '../../services/settlementWorkflowAdapter'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { computed, onMounted, ref, watch } from 'vue'
import { Edit, Plus, UserFilled } from '@element-plus/icons-vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { withCallableQueryActions } from '../../../../shared/query/withCallableQueryActions'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { historicalTenderTypeNames, internalAuthorizationKey, internalTenderQueryKeys, isRetiredTenderTaskType, sortTenderTasksByProcess, useInternalTenderCaseReadModelQuery, useInternalTenderCaseSnapshotQuery, useInternalTenderDictionaryQuery, useInternalTenderTaskReadModelQuery } from '../../services/internalTenderQueries'
import { hasInternalSession, hasWorkspaceAction, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { assignInternalTenderTaskExecutors, deleteInternalTenderTask, getTenderTaskDetail, renameInternalTenderTask, type TenderTaskExecutorChange } from '../../services/task/tenderTasks'
import type { CaseWorkingValues } from '../../services/task/caseWorkingDetails'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import type { InternalTenderWorkTaskRow, InternalTenderCaseSnapshotResponse } from '../../services/task/tenderTaskTypes'
import { getProjectParticipants, projectParticipantKeys, type ProjectParticipant, type ProjectParticipants } from '../../services/projectParticipants'
import { listOrganizationPersons, type OrganizationPerson } from '../../services/organizationApi'
import { getCaseFlow, type CaseFlow } from '../../services/expenseClaimApi'
import { getTaskFlow, type TaskFlow } from '../../services/tenderSettlementApi'
import CaseEvaluationPanel from './CaseEvaluationPanel/CaseEvaluationPanel.vue'
import CaseResponsibilityTransferPanel from './CaseResponsibilityTransferPanel/CaseResponsibilityTransferPanel.vue'
import AddTenderTaskDialog from './AddTenderTaskDialog/AddTenderTaskDialog.vue'
import BatchTaskAssignmentDialog from './BatchTaskAssignmentDialog/BatchTaskAssignmentDialog.vue'
import CaseWorkingDetails from './CaseWorkingDetails/CaseWorkingDetails.vue'
import TenderTaskDrawer from '../../components/tender/TenderTaskDrawer/TenderTaskDrawer.vue'
import OpeningResultSummary from '../../components/tender/OpeningResultSummary/OpeningResultSummary.vue'
import { statusLabel as enumStatusLabel, statusTagMeta, tenderTaskStatusTag } from '../../../../shared/labels/statusCatalog'
const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const route = useRoute()
const router = useRouter()
const rawCaseId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const caseId = computed(() => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawCaseId.value) ? rawCaseId.value : '')
onMounted(() => {
  if (!caseId.value) void router.replace('/tenders')
})
const caseQuery = withCallableQueryActions(useInternalTenderCaseReadModelQuery(caseId))
const caseSnapshotQuery = useInternalTenderCaseSnapshotQuery(caseId)
const queryClient = useQueryClient()
const caseFlowQuery = useQuery<CaseFlow, Error>({
  queryKey: computed(() => ['internal', 'task-flow', 'case', caseId.value, internalAuthorizationKey()]),
  queryFn: () => getCaseFlow(caseId.value),
  enabled: computed(() => hasInternalSession.value && Boolean(caseId.value)),
  retry: false,
})
const caseFlow = computed(() => caseFlowQuery.data.value ?? null)
const fetching = computed(() => caseQuery.isFetching.value)
const loading = computed(() => hasInternalSession.value && Boolean(caseId.value) && fetching.value)
const hasError = computed(() => Boolean(caseQuery.error.value))
const readModel = computed(() => caseQuery.data.value ?? null)
const caseRow = computed(() => readModel.value?.case ?? null)
const caseSnapshotResponse = computed(() => caseSnapshotQuery.error.value ? null : caseSnapshotQuery.data.value ?? null)
const snapshotDictionaries = {
  BUSINESS_CATEGORY: useInternalTenderDictionaryQuery('BUSINESS_CATEGORY'),
  ENGINEERING_TYPE: useInternalTenderDictionaryQuery('ENGINEERING_TYPE'),
  TENDER_TYPE: useInternalTenderDictionaryQuery('TENDER_TYPE'),
  TENDER_FORM: useInternalTenderDictionaryQuery('TENDER_FORM'),
  QUALIFICATION_LEVEL: useInternalTenderDictionaryQuery('QUALIFICATION_LEVEL'),
  COST_SCOPE: useInternalTenderDictionaryQuery('COST_SCOPE'),
  COST_DEFINITION: useInternalTenderDictionaryQuery('COST_DEFINITION'),
  BOND_TYPE: useInternalTenderDictionaryQuery('BOND_TYPE'),
}
function snapshotLabel(type: keyof typeof snapshotDictionaries, code: string | null | undefined) {
  if (!code) return '—'
  const query = snapshotDictionaries[type]
  const name = query.data.value?.find((item: InternalTenderDictionaryItem) => item.itemCode === code)?.itemName
  if (name) return name
  // 已退出新选用的投标类型保留历史中文名称，旧案卷不因字典停用只剩编码。
  if (type === 'TENDER_TYPE' && historicalTenderTypeNames[code]) return historicalTenderTypeNames[code]
  return query.isLoading.value ? '读取中' : '名称未配置'
}
const snapshot = computed(() => caseSnapshotResponse.value?.snapshot ?? null)
const taskInfoExpanded = ref(false)
const canChangeBondType = computed(() => caseFlow.value?.allowedActions.includes('CHANGE_BOND_TYPE') ?? false)
const caseTasks = computed<InternalTenderWorkTaskRow[]>(() => sortTenderTasksByProcess<InternalTenderWorkTaskRow>((readModel.value?.tasks ?? []).filter((task: InternalTenderWorkTaskRow) => !task.deleted)))
const tasks = computed(() => caseTasks.value.filter(task => !isRetiredTenderTaskType(task.taskType)))
const historicalTasks = computed(() => caseTasks.value.filter(task => isRetiredTenderTaskType(task.taskType)))
const awaitingOpeningConfirmation = computed(() => tasks.value.some(task => task.taskType === 'OPENING_RESULT' && task.status !== 'COMPLETED'))
const taskTableRows = computed(() => tasks.value.map(task => {
  const status = tenderTaskStatusTag(task.status, Boolean(task.executorAccountId) && !task.assignmentPending, task.deleted, task.applicability)
  return {
    id: task.taskId, name: task.taskName || '任务名称待补充', code: `${taskTypeLabel(task.taskType)} · ${task.taskCode || ''}`,
    executor: task.executorDisplayName || '待分配', statusLabel: status.label,
    statusTone: taskBlocked(task) ? 'danger' : status.tone,
    completedAt: formatDate(task.actualCompletedAt), source: task,
  } satisfies TaskDisplayRow & { source: InternalTenderWorkTaskRow }
}))
const settlementTaskCompleted = computed(() => tasks.value.some(task => ['TENDER_SETTLEMENT', 'SETTLEMENT'].includes(task.taskType) && task.status === 'COMPLETED'))
const existingSettlementId = computed(() => historicalTasks.value.length
  ? tasks.value.find(task => task.taskType === 'TENDER_SETTLEMENT' && task.status === 'IN_PROGRESS')?.taskId || ''
  : '')
const existingSettlementFlow = useQuery<TaskFlow, Error>({
  queryKey: computed(() => ['internal', 'task-flow', 'task', existingSettlementId.value, internalAuthorizationKey()]),
  queryFn: () => getTaskFlow(existingSettlementId.value),
  enabled: computed(() => hasInternalSession.value && Boolean(existingSettlementId.value)),
  retry: false,
})
const caseEvaluationVisible = computed(() => {
  // 旧流程已结清但曾被移交节点卡住的结算，由验收命令在事务内重新核实并完成。
  const settlement = existingSettlementFlow.data.value
  const confirmed = Boolean(existingSettlementId.value && settlement?.taskId === existingSettlementId.value
    && settlement.applicability === 'APPLICABLE' && !settlement.blocked && settlement.completionResult)
  return settlementTaskCompleted.value || confirmed || ['CLOSED_AWARDED', 'CLOSED_UNWON', 'STOPPED'].includes(caseRow.value?.status || '')
})
const latestOpeningResult = computed(() => [...(readModel.value?.resultSubmissions ?? [])]
  .sort((left, right) => right.resultVersion - left.resultVersion)[0] ?? null)
const history = computed(() => readModel.value?.history ?? [])
const errorMessage = computed(() => caseQuery.error.value instanceof Error ? caseQuery.error.value.message : '')
const permissionDenied = computed(() => errorMessage.value.includes('没有权限') || errorMessage.value.includes('无权'))
const canManageTasks = computed(() => caseQuery.data.value?.allowedActions.includes('MANAGE_CASE') === true)
const canReadEvaluation = computed(() => caseQuery.data.value?.allowedActions.includes('READ_COMPLETION_EVALUATION') === true)
const canTransferResponsibility = computed(() => caseQuery.data.value?.allowedActions.includes('TRANSFER_RESPONSIBILITY') === true)
const canAddTask = computed(() => caseQuery.data.value?.allowedActions.includes('CREATE_TASK') === true
  || ['CLOSED_AWARDED', 'CLOSED_UNWON', 'STOPPED'].includes(caseRow.value?.status || '')
    && caseFlow.value?.allowedActions.includes('CREATE_EXPENSE') === true)
const renameTaskMutation = useMutation(
  ({ row, name }: { row: InternalTenderWorkTaskRow; name: string }) => renameInternalTenderTask(row.taskId, row.version, name),
  { retry: false },
)
async function renameTask(row: InternalTenderWorkTaskRow) {
  if (renameTaskMutation.isLoading.value) return
  try {
    const { value } = await ElMessageBox.prompt('请输入新的二级任务名称。', '修改任务名称', {
      inputValue: row.taskName,
      inputValidator: (value: string) => !!value?.trim() && value.trim().length <= 300 || '请填写300字以内的任务名称',
      confirmButtonText: '保存名称',
      cancelButtonText: '取消',
    })
    const name = value.trim()
    if (name === row.taskName) return
    await renameTaskMutation.mutateAsync({ row, name })
    ElMessage.success('任务名称已修改。')
    await Promise.all([
      queryClient.invalidateQueries(internalTenderQueryKeys.caseReadModel(row.caseId)),
      queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', row.taskId]),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'task-flow']),
      queryClient.invalidateQueries(['internal', 'finance']),
    ])
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error instanceof Error ? error.message : '任务名称保存失败，请刷新后重试。')
    await queryClient.invalidateQueries(internalTenderQueryKeys.caseReadModel(row.caseId))
  }
}
const taskDeletionError = ref('')
const deleteTaskMutation = useMutation(async (input: { row: InternalTenderWorkTaskRow; reason: string }) => {
  const latest = await getTenderTaskDetail(input.row.taskId)
  if (!latest.allowedActions.includes('DELETE_ADDITIONAL')) throw new Error('该任务当前不可删除，请刷新后核对办理状态及关联记录。')
  if (latest.task.version !== input.row.version) throw new Error('任务版本已变化，请刷新后重试。')
  await deleteInternalTenderTask(input.row.taskId, latest.task.version, input.reason)
}, { retry: false })
async function deleteAddedTask(row: InternalTenderWorkTaskRow) {
  if (deleteTaskMutation.isLoading.value) return
  taskDeletionError.value = ''
  try {
    const result = await ElMessageBox.prompt(`确认删除“${row.taskName}”？仅可删除尚未开始办理且没有业务记录的手动新增任务；暂停或恢复、分配和排期不影响删除，删除原因和历史会保留。`, '删除追加任务', {
      inputPlaceholder: '请填写删除原因', inputValidator: (value: string) => Boolean(value?.trim()) || '请填写删除原因',
      confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning',
    })
    await deleteTaskMutation.mutateAsync({ row, reason: result.value.trim() })
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'case-read-model', caseId.value]),
      queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', row.taskId]),
      queryClient.invalidateQueries(['internal', 'tender', 'task-creation-options', caseId.value]),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'tender', 'cases']),
      queryClient.invalidateQueries(['internal', 'task-flow', 'case', caseId.value]),
    ])
    ElMessage.success('追加任务已删除，操作历史已保留。')
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    taskDeletionError.value = error instanceof Error ? error.message : '删除失败，请刷新后重试。'
    await queryClient.invalidateQueries(['internal', 'tender', 'case-read-model', caseId.value])
  }
}
function canAssignTask(row: InternalTenderWorkTaskRow): boolean {
  if (row.applicability === 'NOT_APPLICABLE' || row.status !== 'PENDING') return false
  return row.allowedActions?.some(action => action === 'ASSIGN' || action === 'TRANSFER') === true
}
function canTransferTask(row: InternalTenderWorkTaskRow): boolean {
  return canManageTasks.value && row.allowedActions?.includes('TRANSFER') === true && canAssignTask(row)
}
const assignableTasks = computed(() => tasks.value.filter(canAssignTask))
const batchAssignmentRows = computed(() => taskTableRows.value.map(({ source: task, statusLabel }) => {
  let disabledReason = ''
  if (task.applicability === 'NOT_APPLICABLE') disabledReason = '该任务不适用'
  else if (task.status !== 'PENDING') disabledReason = `当前状态为${statusLabel}，不可分配`
  else if (!canAssignTask(task)) disabledReason = taskBlocked(task) ? '前置条件尚未满足' : '当前任务无可用的分配或改派权限'
  return { task, statusLabel, disabledReason }
}))
const batchTaskAssignmentDialogOpen = ref(false)
const batchAssignmentOpening = ref(false)
const initialBatchTaskId = ref('')
const batchAssignmentError = ref('')
const assignmentPeopleQuery = withCallableQueryActions(useQuery<OrganizationPerson[], Error>({
  queryKey: computed(() => ['internal', 'organization', 'task-people', caseRow.value?.departmentId || '', internalAuthorizationKey()]),
  queryFn: async () => {
    const departmentId = caseRow.value?.departmentId || ''
    const { results } = await listOrganizationPersons(departmentId, '', 1, 100)
    const people = [...results.items]
    const pages = Math.ceil(results.total / results.pageSize)
    for (let page = 2; page <= pages; page++) {
      people.push(...(await listOrganizationPersons(departmentId, '', page, results.pageSize)).results.items)
    }
    return people
  },
  enabled: computed(() => hasInternalSession.value && Boolean(caseRow.value?.departmentId) && batchTaskAssignmentDialogOpen.value),
  retry: false,
}))
const eligibleAssignmentPeople = computed(() => (assignmentPeopleQuery.data.value ?? []).filter((person: OrganizationPerson) => person.status === 'ACTIVE' && person.departmentId === caseRow.value?.departmentId && person.accountId))
async function openBatchTaskAssignment(taskId = '') {
  if (!canManageTasks.value || batchAssignmentOpening.value || batchAssignmentMutation.isLoading.value) return
  const openingCaseId = caseId.value
  batchAssignmentOpening.value = true
  try {
    const result = await caseQuery.refetch()
    if (openingCaseId !== caseId.value) return
    if (result.isError) throw result.error
    if (!canManageTasks.value || !assignableTasks.value.length) {
      ElMessage.warning('当前没有可批量分配的二级任务。')
      return
    }
    if (taskId && !assignableTasks.value.some(task => task.taskId === taskId)) {
      ElMessage.warning('该任务当前不可分配，请核对任务状态和权限。')
      return
    }
    initialBatchTaskId.value = taskId
    batchAssignmentError.value = ''
    batchTaskAssignmentDialogOpen.value = true
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '任务读取失败，请刷新后重试。')
  } finally {
    batchAssignmentOpening.value = false
  }
}

async function refreshTaskAssignments(affectedCaseId: string, affectedTasks: Array<{ taskId: string }>) {
  await Promise.all([
    queryClient.invalidateQueries(internalTenderQueryKeys.caseReadModel(affectedCaseId)),
    queryClient.invalidateQueries(internalTenderQueryKeys.cases),
    queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
    queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
    ...affectedTasks.map(item => queryClient.invalidateQueries(internalTenderQueryKeys.taskReadModel(item.taskId))),
  ])
}

const batchAssignmentMutation = useMutation(async (input: { caseId: string; changes: TenderTaskExecutorChange[] }) => {
  if (input.caseId !== caseId.value || !canManageTasks.value) throw new Error('当前账号无权分配此投标任务。')
  const availableTasks = new Map(assignableTasks.value.map(task => [task.taskId, task]))
  for (const change of input.changes) {
    const task = availableTasks.get(change.taskId)
    if (!task || task.version !== change.version) {
      const label = tasks.value.find(row => row.taskId === change.taskId)?.taskName || '所选任务'
      throw new Error(`${label}的权限、状态或版本已变化，请重新打开分配弹窗。`)
    }
  }
  await assignInternalTenderTaskExecutors(input.changes)
}, {
  retry: false,
  onSuccess: async (_result, input) => {
    await refreshTaskAssignments(input.caseId, input.changes)
    batchTaskAssignmentDialogOpen.value = false
    ElMessage.success(`已分配或调整 ${input.changes.length} 项二级任务。`)
  },
})

async function saveBatchTaskAssignment(changes: TenderTaskExecutorChange[]) {
  if (batchAssignmentMutation.isLoading.value) return
  batchAssignmentError.value = ''
  try {
    await batchAssignmentMutation.mutateAsync({ caseId: caseId.value, changes })
  } catch (error) {
    batchAssignmentError.value = error instanceof Error ? `批量分配失败。 ${error.message}` : '批量分配失败，请重试。'
  }
}

watch(caseId, () => {
  taskInfoExpanded.value = false
  batchTaskAssignmentDialogOpen.value = false
})

const participationProjectId = computed(() => readModel.value?.projectId || '')
const participationTaskId = computed(() => readModel.value?.primaryTaskId || '')
// 修改资料通过参与方读接口获取报备客户和承揽方的锁定原因。
const participantQuery = useQuery<ProjectParticipants, Error>({
  queryKey: computed(() => projectParticipantKeys.detail(participationProjectId.value, participationTaskId.value, internalAuthorizationKey())),
  queryFn: () => getProjectParticipants(participationProjectId.value, participationTaskId.value),
  enabled: computed(() => hasInternalSession.value && !!participationProjectId.value && !!participationTaskId.value),
  retry: false,
})
const workingParticipantLocks = computed(() => ({
  customer: participantQuery.data.value?.items?.find((item: ProjectParticipant) => item.roleCode === 'CLIENT')?.unavailableReason || undefined,
  contractor: participantQuery.data.value?.items?.find((item: ProjectParticipant) => item.roleCode === 'BRAND_COMPANY')?.unavailableReason || undefined,
}))
async function refreshWorkingParticipantLocks() {
  if (participationProjectId.value && participationTaskId.value) await participantQuery.refetch.value()
}

async function refreshAfterWorkingDetailsSave(savedCaseId: string) {
  if (savedCaseId !== caseId.value) return
  await Promise.all([
    queryClient.invalidateQueries(internalTenderQueryKeys.caseReadModel(savedCaseId)),
    queryClient.invalidateQueries(['internal', 'task-flow', 'case', savedCaseId]),
    queryClient.invalidateQueries(projectParticipantKeys.detail(participationProjectId.value, participationTaskId.value, internalAuthorizationKey())),
    queryClient.invalidateQueries(['internal', 'tender', 'task-finance-relationships']),
    ...tasks.value.flatMap(({ taskId }) => [
      queryClient.invalidateQueries(internalTenderQueryKeys.taskReadModel(taskId)),
      queryClient.invalidateQueries(['internal', 'task-flow', 'task', taskId]),
      queryClient.invalidateQueries(['internal', 'finance', 'task-relationships', taskId]),
      queryClient.invalidateQueries(['internal', 'tender', 'bond-payment-quota', taskId]),
    ]),
  ])
}

const selectedTaskId = ref('')
type TaskDetailTab = 'details' | 'operations' | 'complete' | 'review'

const selectedTaskTab = ref<TaskDetailTab>('details')
const taskDrawerOpen = ref(false)
const settlementTaskQuery = useInternalTenderTaskReadModelQuery(selectedTaskId, computed(() =>
  taskDrawerOpen.value && tasks.value.some(task => task.taskId === selectedTaskId.value && task.taskType === 'TENDER_SETTLEMENT')))
const settlementDetail = computed(() => settlementTaskQuery.data.value)
function hasSettlementAction(action: string): boolean {
  return settlementDetail.value?.allowedActions.includes(action) === true
}
const settlementFlow = useSettlement({
  adapter: bidSettlementAdapter,
  taskId: selectedTaskId,
  enabled: computed(() => taskDrawerOpen.value && hasSettlementAction('READ_SETTLEMENT')
    && (settlementDetail.value?.task.status === 'COMPLETED'
      || selectedTaskTab.value === 'complete' && !settlementDetail.value?.task.blocked)),
  basisEnabled: computed(() => selectedTaskTab.value === 'complete'
    && settlementDetail.value?.task.status !== 'COMPLETED' && hasSettlementAction('READ_SETTLEMENT_BASIS')),
})
const addTaskOpen = ref(false)

function clearTaskDrawerQuery() {
  const query = { ...route.query }
  delete query.taskId
  delete query.taskTab
  void router.replace({ path: route.path, query })
}

watch(
  () => [caseId.value, caseRow.value?.caseId, caseQuery.isFetched.value, Boolean(caseQuery.error.value), route.query.taskId, route.query.taskTab, caseTasks.value] as const,
  ([currentCaseId, loadedCaseId, isFetched, hasError, rawTaskId, rawTaskTab, caseTasks]) => {
    const taskId = typeof rawTaskId === 'string' ? rawTaskId : ''
    if (!taskId || !currentCaseId || loadedCaseId !== currentCaseId || !isFetched || hasError) return

    const task = caseTasks.find(item => item.taskId === taskId)
    if (!task) {
      ElMessage.warning('该二级任务不属于当前一级任务，无法打开。')
      clearTaskDrawerQuery()
      return
    }

    selectedTaskId.value = task.taskId
    selectedTaskTab.value = !isRetiredTenderTaskType(task.taskType) && ['details', 'operations', 'complete', 'review'].includes(String(rawTaskTab))
      ? rawTaskTab as TaskDetailTab
      : 'details'
    taskDrawerOpen.value = true
  },
  { immediate: true },
)

function openHistoricalTask(task: InternalTenderWorkTaskRow) {
  selectedTaskId.value = task.taskId
  selectedTaskTab.value = 'details'
  taskDrawerOpen.value = true
}

function updateTaskDrawer(open: boolean) {
  taskDrawerOpen.value = open
  if (!open && route.query.taskId) clearTaskDrawerQuery()
}

const taskTypeLabels: Record<string, string> = {
  BID_DOCUMENT: '标书制作',
  OPENING_RESULT: '开标结果登记',
  RESULT_HANDOVER: '结果移交',
  GENERAL: '其他任务',
  COMMISSION_COLLECTION: '委托金收取',
  BOND_PAYMENT: '保证金 / 保函费支付',
  BOND_REFUND: '保证金退回登记',
  EXPENSE_REIMBURSEMENT: '业务成本报销',
  PERFORMANCE_BOND_REFUND: '履约保证金回收',
  TENDER_SETTLEMENT: '投标任务结算',
  SETTLEMENT: '旧版投标任务结算（仅查看）',
}
const historyLabels: Record<string, string> = {
  CASE_CREATED: '投标任务已建立',
  CASE_RENAMED: '修改投标任务名称',
  CASE_WORKING_DETAILS_CHANGED: '修改当前投标资料',
  TASK_RENAMED: '修改二级任务名称',
  CASE_PARTICIPANTS_INITIALIZED: '已初始化投标任务参与方',
  CASE_PARTICIPANTS_CHANGED: '修改投标任务参与方',
  CASE_RESULT_SUBMITTED: '开标结果已提交',
  CASE_RESULT_CONFIRMED: '开标结果已确认',
  CASE_RESULT_RETURNED: '开标结果已退回',
  CASE_CLOSED_UNWON: '投标任务以未中标结束',
  CASE_HANDED_OVER_AWARDED: '投标任务已完成中标移交',
  CASE_CLOSED_AWARDED: '投标任务以中标结束',
  CASE_STOPPED: '投标任务已停标',
}
const openingOutcomeLabel = computed(() => {
  if (caseFlow.value?.outcome === 'STOPPED' || resultsContainStop()) return '停标'
  const latest = latestOpeningResult.value
  if (!latest) return '未开标'
  if (latest.reviewDecision === 'RETURNED') return '退回补充'
  if (latest.reviewDecision !== 'CONFIRMED') return '待审核'
  return latest.awarded ? '中标' : '未中标'
})
const tasksSummary = computed(() => {
  const total = tasks.value.length
  const applicable = tasks.value.filter(task => task.applicability !== 'NOT_APPLICABLE' && task.status !== 'CANCELLED')
  const completed = applicable.filter(task => task.status === 'COMPLETED').length
  const inProgress = applicable.filter(task => ['IN_PROGRESS', 'SUBMITTED', 'RETURNED'].includes(task.status)).length
  return {
    total,
    completed,
    inProgress,
    notStarted: applicable.filter(task => task.status === 'PENDING').length,
    blocked: tasks.value.filter(task => taskBlocked(task)).length,
    requiredOutstanding: applicable.filter(task => task.requiredTask && !['COMPLETED', 'CANCELLED'].includes(task.status)).length,
    completion: applicable.length ? Math.round(completed * 100 / applicable.length) : 0,
    skipped: tasks.value.filter(task => task.applicability === 'NOT_APPLICABLE' && task.status !== 'CANCELLED').length,
    cancelled: tasks.value.filter(task => task.status === 'CANCELLED').length,
  }
})

function openTask(taskId: string, tab: TaskDetailTab = 'details') {
  selectedTaskId.value = taskId
  selectedTaskTab.value = tab
  taskDrawerOpen.value = true
}

type TaskTableRow = { id: string; source: InternalTenderWorkTaskRow }
type TaskRowActionKey = 'details' | 'operations' | 'review' | 'assign' | 'complete'
function taskRowActions(row: TaskTableRow): Array<TableRowActionItem & { key: TaskRowActionKey }> {
  const task = row.source
  const actions: Array<TableRowActionItem & { key: TaskRowActionKey }> = [{ key: 'details', label: '详情', emphasis: 'secondary' }]
  if (task.applicability === 'NOT_APPLICABLE' || task.status === 'CANCELLED') return actions
  if (canReviewTask(task)) {
    actions.push({ key: 'review', label: '审核', emphasis: 'primary' })
  } else if (canManageTasks.value && (task.assignmentPending || !task.executorAccountId) && canAssignTask(task)) {
    actions.push({ key: 'assign', label: '分配', emphasis: 'outline' })
  } else if (canHandleTask(task)) {
    const label = task.status === 'SUBMITTED' ? '补充附件' : '办理'
    actions.push({ key: 'complete', label, emphasis: 'primary', tone: 'success' })
  }
  if (task.taskType === 'BOND_PAYMENT' && canChangeBondType.value
    || task.status === 'PAUSED' && hasRowAction(task, 'RESUME')
    || !taskBlocked(task) && hasRowAction(task, 'PAUSE')
    || (task.taskType === 'COMMISSION_COLLECTION' || task.taskType === 'BOND_PAYMENT')
      && canHandleTask(task)) {
    actions.push({ key: 'operations', label: task.status === 'PAUSED' ? '恢复办理' : '调整', emphasis: 'outline' })
  }
  return actions
}
function runTaskRowAction(row: TaskTableRow, action: TableRowActionItem & { key: TaskRowActionKey }) {
  if (action.key === 'assign') return openBatchTaskAssignment(row.id)
  openTask(row.id, action.key)
}

function runTaskRowMenu(row: TaskTableRow, command: string) {
  if (command === 'rename') return renameTask(row.source)
  if (command === 'transfer') return openBatchTaskAssignment(row.id)
}

function hasRowAction(row: InternalTenderWorkTaskRow, action: string): boolean {
  return row.allowedActions?.includes(action) === true
}

function canHandleTask(row: InternalTenderWorkTaskRow): boolean {
  if (row.assignmentPending || taskBlocked(row) || row.status === 'SUBMITTED') return false
  return hasRowAction(row, 'SUBMIT_WORK_RESULT')
    || hasRowAction(row, 'SUBMIT_OPENING_RESULT')
    || hasRowAction(row, 'CREATE_EXPENSE_CLAIM')
    || hasRowAction(row, 'HANDLE_FINANCE_TASK')
}

function canReviewTask(row: InternalTenderWorkTaskRow): boolean {
  if (hasRowAction(row, 'REVIEW_NO_COLLECTION')) return true
  if (taskBlocked(row)) return false
  return hasRowAction(row, 'REVIEW_OPENING_RESULT')
    || hasRowAction(row, 'REVIEW_WORK_RESULT')
}

function taskCreated(taskId: string, taskType = '') {
  if (taskType !== 'EXPENSE_REIMBURSEMENT') openTask(taskId, 'details')
  void Promise.all([
    queryClient.invalidateQueries(['internal', 'tender', 'case-read-model', caseId.value]),
    queryClient.invalidateQueries(['internal', 'tender', 'cases']),
    queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
    queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
  ]).catch(() => ElMessage.warning('任务已创建，列表刷新失败，请手动刷新。'))
}

function refresh() {
  return Promise.all([
    queryClient.invalidateQueries(internalTenderQueryKeys.caseReadModel(caseId.value)),
    queryClient.invalidateQueries(internalTenderQueryKeys.caseSnapshot(caseId.value)),
  ])
}

function refreshSnapshot() {
  return queryClient.invalidateQueries(internalTenderQueryKeys.caseSnapshot(caseId.value))
}

function effectiveBondType(values: CaseWorkingValues | undefined) {
  return caseFlow.value?.effectiveBondTypeCode ?? (values ? values.bondTypeCode : snapshot.value?.bondTypeCode)
}

function bondTypeLabel(code: string | null | undefined): string {
  if (code === BOND_EXEMPTION.code) return BOND_EXEMPTION.label
  if (code === 'BID_BOND') return '投标保证金'
  if (code === 'BID_GUARANTEE_FEE') return '投标保函费'
  return snapshotLabel('BOND_TYPE', code)
}

function display(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  return String(value)
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function formatMoney(value: number | null | undefined, unit: string | null | undefined, maximumFractionDigits = 2): string {
  if (value === null || value === undefined) return '—'
  const amount = new Intl.NumberFormat('zh-CN', { maximumFractionDigits }).format(value)
  const unitLabel: Record<string, string> = { CNY: '元', CNY_WAN: '万元', YUAN: '元', WAN_YUAN: '万元' }
  return `${amount}${unit ? ` ${unitLabel[unit] || '单位未配置'}` : ' 元'}`
}

function safeText(value: string | null | undefined): string {
  if (!value) return '—'
  return value.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, '相关记录')
}

function taskTypeLabel(value: string): string {
  return taskTypeLabels[value] || '类型待补充'
}

function caseStatusLabel(value: string): string {
  return enumStatusLabel('bid.case', value)
}

/** 已跳过的不适用任务既不是待办必要任务，也不构成阻塞，不显示该行提示。 */
function taskApplicabilitySkipped(row: InternalTenderWorkTaskRow): boolean {
  return row.applicability === 'NOT_APPLICABLE'
}

/** 返回空字符串表示该任务不显示必要任务/阻塞提示。 */
function taskRequirementLabel(row: InternalTenderWorkTaskRow): string {
  if (taskApplicabilitySkipped(row)) return ''
  return row.requiredTask ? '必要任务' : '非必要'
}

function taskBlocked(row: InternalTenderWorkTaskRow): boolean {
  return Boolean(row.blocked) && !taskApplicabilitySkipped(row)
}

function historyLabel(value: string): string {
  return historyLabels[value] || '操作记录'
}

function resultsContainStop(): boolean {
  return Boolean((readModel.value?.results ?? []).some((result: { resultType: string }) => result.resultType === 'STOPPED'))
}

const assignmentPeopleOptions = computed(() => eligibleAssignmentPeople.value.map((person: OrganizationPerson) => ({
  accountId: person.accountId!, displayName: person.displayName,
})))

const taskOverviewMetrics = computed(() => [
  { label: '任务总数', value: tasksSummary.value.total },
  { label: '已完成', value: tasksSummary.value.completed },
  ...(tasksSummary.value.skipped ? [{ label: '不适用', value: tasksSummary.value.skipped }] : []),
  ...(tasksSummary.value.cancelled ? [{ label: '已取消', value: tasksSummary.value.cancelled }] : []),
  { label: '进行中', value: tasksSummary.value.inProgress },
  { label: '未开始', value: tasksSummary.value.notStarted },
  { label: '阻塞任务', value: tasksSummary.value.blocked },
  { label: '必要任务未完成', value: tasksSummary.value.requiredOutstanding },
])


</script>

<template>
  <main class="internal-case-detail-page">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <template v-else>
    <el-result
      v-if="!hasInternalSession"
      icon="warning"
      title="请先连接内部后端会话"
      :sub-title="internalSessionError || '登录后读取授权范围内的投标任务详情。'"
    />

    <el-result v-else-if="!caseId" icon="warning" title="缺少投标任务编号" sub-title="请从投标任务列表打开详情。" />

    <section v-else-if="loading" class="panel case-detail-state" aria-live="polite" data-testid="case-loading">
      <el-skeleton :rows="10" animated />
      <p>正在读取投标任务授权信息…</p>
    </section>

    <el-result
      v-else-if="hasError && permissionDenied"
      data-testid="case-forbidden"
      icon="warning"
      title="当前账号无权查看此投标任务"
      :sub-title="errorMessage || '请联系管理员核对投标任务读取权限。'"
    />

    <el-result
      v-else-if="hasError"
      data-testid="case-error"
      icon="error"
      title="投标任务详情读取失败"
      :sub-title="errorMessage || '投标任务信息未能完整读取，请稍后重试。'"
    >
      <template #extra>
        <el-button type="primary" @click="refresh">重新加载</el-button>
      </template>
    </el-result>

    <template v-else-if="readModel && caseRow">
      <TaskOverview
        :code="`01 一级任务 · ${caseRow.caseCode || '投标任务编号待补充'}`"
        :title="caseRow.caseName || snapshot?.caseName || caseRow.projectName || snapshot?.projectNameSnapshot || '投标任务名称待补充'"
        :status-label="caseStatusLabel(caseRow.status)"
        :status-tone="statusTagMeta('bid.case', caseRow.status).tone"
        progress-label="适用二级任务进度"
        :progress="tasksSummary.completion"
        :metrics="taskOverviewMetrics"
      >
        <template #responsible><span>投标负责人</span><strong>{{ caseRow.responsibleDisplayName || '未提供姓名' }}</strong></template>
        <template #outcome>
          <div data-testid="case-opening-outcome">
            <span>开标结果</span>
            <strong>{{ openingOutcomeLabel }}</strong>
          </div>
        </template>
      </TaskOverview>
      <CaseWorkingDetails :key="caseId" :case-id="caseId" :department-id="caseRow.departmentId"
        :participant-locks="workingParticipantLocks" :refresh-participant-locks="refreshWorkingParticipantLocks"
        @saved="refreshAfterWorkingDetailsSave"
        v-slot="{ values, canEdit, edit, loading: workingLoading, error: workingError, retry, relatedParties, qualifications, dictionaryName }"
      >
        <section class="panel case-detail-section case-snapshot-details" aria-labelledby="case-task-info-title">
          <header class="case-snapshot-summary">
            <h2 id="case-task-info-title" class="case-snapshot-title">02 投标任务信息</h2>
            <div class="button-group">
              <ActionButton v-if="canEdit" :icon="Edit" @click="edit">修改资料</ActionButton>
              <ActionButton :aria-expanded="taskInfoExpanded" aria-controls="case-task-info-content"
                @click="taskInfoExpanded = !taskInfoExpanded">{{ taskInfoExpanded ? '收起' : '展开' }}</ActionButton>
            </div>
          </header>

          <div v-show="taskInfoExpanded" id="case-task-info-content" class="case-snapshot-content">
            <div v-if="workingError" class="case-snapshot-error">
              <el-alert type="error" :closable="false" title="当前投标资料读取失败"
                :description="snapshot && !values ? '暂时显示可读取的立项资料。' : workingError.message" />
              <ActionButton @click="retry()">重新加载资料</ActionButton>
            </div>
            <div v-if="caseSnapshotQuery.error.value" class="case-snapshot-error">
              <el-alert type="error" :closable="false" title="立项快照读取失败"
                :description="caseSnapshotQuery.error.value.message || '其他任务信息仍可查看。'" />
              <ActionButton @click="refreshSnapshot">重新加载快照</ActionButton>
            </div>
            <el-skeleton v-if="!values && !snapshot && (workingLoading || caseSnapshotQuery.isLoading.value)" :rows="3" animated />

            <dl v-if="values || snapshot || participationProjectId" class="case-snapshot-fields">
              <div v-if="snapshot"><dt>创建时任务名称</dt><dd>{{ display(snapshot.caseName) }}</dd></div>
              <div v-if="values || snapshot"><dt>项目展示名</dt><dd>{{ display(values ? values.projectName : snapshot?.projectNameSnapshot) }}</dd></div>
              <template v-if="snapshot">
                <div><dt>申报项目名称</dt><dd>{{ display(snapshot.declaredProjectName) }}</dd></div>
                <div><dt>登记公司</dt><dd>{{ display(snapshot.registrationCompanyName) }}</dd></div>
              </template>
              <template v-if="values || snapshot">
                <div><dt>项目所在地</dt><dd>{{ display(values ? values.projectLocation : snapshot?.projectLocation) }}</dd></div>
                <div><dt>业务类别</dt><dd>{{ snapshotLabel('BUSINESS_CATEGORY', values ? values.businessCategoryCode : snapshot?.businessCategoryCode) }}</dd></div>
                <div><dt>工程类型</dt><dd>{{ snapshotLabel('ENGINEERING_TYPE', values ? values.engineeringTypeCode : snapshot?.engineeringTypeCode) }}</dd></div>
              </template>
              <template v-if="snapshot">
                <div><dt>投标类型</dt><dd>{{ snapshotLabel('TENDER_TYPE', snapshot.tenderTypeCode) }}</dd></div>
                <div><dt>投标形式</dt><dd>{{ snapshotLabel('TENDER_FORM', snapshot.tenderFormCode) }}</dd></div>
              </template>
              <template v-if="values || snapshot">
                <div><dt>项目标的额</dt><dd>{{ values ? formatMoney(values.projectAmount, 'CNY_WAN', 4) : formatMoney(snapshot?.projectAmountSource, snapshot?.projectAmountSourceUnit) }}</dd></div>
                <div><dt>折合金额</dt><dd>{{ formatMoney(values ? (values.projectAmount === null ? null : values.projectAmount * 10_000) : snapshot?.projectAmountYuan, 'CNY') }}</dd></div>
              </template>
              <template v-if="snapshot">
                <div><dt>计划工分</dt><dd>{{ snapshot.plannedWorkPoints === null ? '参考工分未配置' : display(snapshot.plannedWorkPoints) }}</dd></div>
                <div><dt>报名截止时间</dt><dd>{{ formatDate(snapshot.registrationDeadline) }}</dd></div>
                <div><dt>保证金截止时间</dt><dd>{{ formatDate(snapshot.bondDeadline) }}</dd></div>
                <div><dt>开标时间</dt><dd>{{ formatDate(snapshot.openingDeadline) }}</dd></div>
                <div><dt>委托原始类型</dt><dd>{{ bondTypeLabel(snapshot.bondTypeCode) }}</dd></div>
              </template>
              <template v-if="values || snapshot">
                <div>
                  <dt>当前办理类型</dt>
                  <dd>
                    {{ bondTypeLabel(effectiveBondType(values)) }}
                    <el-tag v-if="snapshot && effectiveBondType(values) && effectiveBondType(values) !== snapshot.bondTypeCode" size="small" type="warning">已更正</el-tag>
                  </dd>
                </div>
                <div><dt>保证金／保函费金额</dt><dd>{{ values ? formatMoney(values.bondAmount, 'CNY') : formatMoney(snapshot?.bondAmount, snapshot?.bondAmountUnit) }}</dd></div>
                <div><dt>是否需要报名费</dt><dd>{{ display(values ? values.registrationFeeRequired : snapshot?.registrationFeeRequired) }}</dd></div>
                <div><dt>报名费</dt><dd>{{ formatMoney(values ? values.registrationFee : snapshot?.registrationFee, 'CNY') }}</dd></div>
                <div><dt>是否要求总监无在建项目</dt><dd>{{ display(values ? values.supervisorNoActiveProjectRequired : snapshot?.supervisorNoActiveProjectRequired) }}</dd></div>
              </template>
              <template v-if="values">
                <div><dt>支付形式</dt><dd>{{ dictionaryName('PAYMENT_METHOD', values.paymentMethodCode) }}</dd></div>
                <div>
                  <dt>保证金／保函费账户</dt>
                  <dd>{{ [values.bondAccount?.accountName, values.bondAccount?.bankName, values.bondAccount?.maskedAccountNumber].filter(Boolean).join(' · ') || '未记录' }}</dd>
                  <dd v-if="values.bondAccount?.city || values.bondAccount?.receiptRemark" class="case-account-note">
                    {{ [values.bondAccount?.city, values.bondAccount?.receiptRemark].filter(Boolean).join(' · ') }}
                  </dd>
                </div>
              </template>
              <div v-if="participationProjectId">
                <dt>关联公共项目</dt>
                <dd><ActionButton @click="router.push(`/projects/${participationProjectId}`)">查看关联项目</ActionButton></dd>
              </div>
              <div v-if="caseSnapshotResponse" class="case-snapshot-wide">
                <dt>投标人员关联</dt>
                <dd>{{ caseSnapshotResponse.bidPeople.length ? `已关联 ${caseSnapshotResponse.bidPeople.length} 人（当前投影未提供姓名）` : '—' }}</dd>
              </div>
            </dl>

            <OpeningResultSummary v-if="latestOpeningResult?.reviewDecision === 'CONFIRMED'" :result="latestOpeningResult" />

            <template v-if="values || caseSnapshotResponse?.counterparties.length">
              <h3 class="case-subsection-title">相关单位</h3>
              <el-table :data="values ? relatedParties : caseSnapshotResponse?.counterparties" row-key="role" size="small" stripe>
                <el-table-column label="单位角色" min-width="110"><template #default="{ row }">{{ entrustmentPartyLabel(row.role) }}</template></el-table-column>
                <el-table-column prop="partyName" label="单位名称" min-width="200" />
                <el-table-column prop="contactName" label="联系人" min-width="110" />
                <el-table-column prop="contactDetail" label="联系方式" min-width="150" />
              </el-table>
            </template>

            <template v-if="values ? qualifications.length : caseSnapshotResponse?.qualifications.length">
              <h3 class="case-subsection-title">资格要求</h3>
              <el-table :data="values ? qualifications : caseSnapshotResponse?.qualifications" row-key="sequenceNo" size="small" stripe>
                <el-table-column prop="sequenceNo" label="序号" width="74" />
                <el-table-column prop="name" label="资质名称" min-width="190" />
                <el-table-column label="等级" min-width="130"><template #default="{ row }">{{ snapshotLabel('QUALIFICATION_LEVEL', row.levelCode) }}</template></el-table-column>
                <el-table-column prop="code" label="资质代码" min-width="150" />
              </el-table>
            </template>

            <template v-if="caseSnapshotResponse?.costEstimates.length">
              <h3 class="case-subsection-title">造价估算</h3>
              <el-table :data="caseSnapshotResponse.costEstimates" row-key="sequenceNo" size="small" stripe>
                <el-table-column prop="sequenceNo" label="序号" width="74" />
                <el-table-column label="工程范围" min-width="150"><template #default="{ row }">{{ snapshotLabel('COST_SCOPE', row.engineeringScopeCode) }}</template></el-table-column>
                <el-table-column label="造价定义" min-width="150"><template #default="{ row }">{{ snapshotLabel('COST_DEFINITION', row.costDefinitionCode) }}</template></el-table-column>
                <el-table-column label="原始金额" min-width="140"><template #default="{ row }">{{ formatMoney(row.amountSource, row.amountSourceUnit) }}</template></el-table-column>
                <el-table-column label="折合金额" min-width="140"><template #default="{ row }">{{ formatMoney(row.amountYuan, 'CNY') }}</template></el-table-column>
              </el-table>
            </template>
          </div>
        </section>
      </CaseWorkingDetails>
      <section class="panel case-detail-section case-task-section">
        <header class="case-section-heading">
  <h2>03 二级任务</h2>
  <div class="case-section-heading-actions button-layout">
    <span>共 {{ tasks.length }} 项</span>
    <el-button v-if="canManageTasks && assignableTasks.length" type="primary" plain :icon="UserFilled" :loading="batchAssignmentOpening" @click="openBatchTaskAssignment()">批量分配任务</el-button>
    <el-button v-if="canAddTask" type="primary" :icon="Plus" @click="addTaskOpen = true">新增二级任务</el-button>
  </div>
</header>
        <el-alert v-if="taskDeletionError" type="error" :title="taskDeletionError" :closable="false" />
        <SecondaryTaskTable
          class="case-task-table"
          :rows="taskTableRows"
          name-label="二级任务"
          :column-widths="{ name: 184, executor: 104, status: 104, completedAt: 140 }"
          :actions-width="300"
          hide-time-range
          empty-text="投标任务暂未生成二级任务。"
        >
          <template #extra-columns>
            <el-table-column label="任务要求" min-width="128"><template #default="{ row }"><span>{{ taskRequirementLabel(row.source) || '—' }}</span><el-tag v-if="taskBlocked(row.source)" size="small" type="danger">阻塞</el-tag></template></el-table-column>
          </template>
          <template #actions="{ row }">
            <TableRowActions :actions="taskRowActions(row)" @select="action => runTaskRowAction(row, action)">
              <template #extra>
                <el-dropdown
                  v-if="row.source.allowedActions?.includes('RENAME') || canTransferTask(row.source)"
                  trigger="click"
                  @command="(command: string) => runTaskRowMenu(row, command)"
                >
                  <ActionButton class="table-row-actions__secondary" @click.stop>更多</ActionButton>
                  <template #dropdown><el-dropdown-menu>
                    <el-dropdown-item v-if="row.source.allowedActions?.includes('RENAME')" command="rename" :disabled="renameTaskMutation.isLoading.value">修改任务名称</el-dropdown-item>
                    <el-dropdown-item v-if="canTransferTask(row.source)" command="transfer">改派执行人</el-dropdown-item>
                  </el-dropdown-menu></template>
                </el-dropdown>
                <ActionButton v-if="row.source.applicability !== 'NOT_APPLICABLE' && ['PENDING', 'PAUSED'].includes(row.source.status) && row.source.allowedActions?.includes('DELETE_ADDITIONAL')"  type="danger" :loading="deleteTaskMutation.isLoading.value" @click.stop="deleteAddedTask(row.source)">删除</ActionButton>
              </template>
            </TableRowActions>
          </template>
        </SecondaryTaskTable>
        <details v-if="historicalTasks.length" class="case-historical-tasks">
          <summary>历史二级任务（{{ historicalTasks.length }}）</summary>
          <ul>
            <li v-for="task in historicalTasks" :key="task.taskId">
              <ActionButton @click="openHistoricalTask(task)">{{ task.taskName }} · {{ task.taskCode }}</ActionButton>
            </li>
          </ul>
        </details>
      </section>
      <BatchTaskAssignmentDialog
        v-if="batchTaskAssignmentDialogOpen"
        v-model="batchTaskAssignmentDialogOpen"
        :rows="batchAssignmentRows"
        :initial-task-id="initialBatchTaskId"
        :people="assignmentPeopleOptions"
        :people-loading="assignmentPeopleQuery.isFetching.value"
        :people-error="assignmentPeopleQuery.error.value?.message || ''"
        :saving="batchAssignmentMutation.isLoading.value"
        :save-error="batchAssignmentError"
        @retry-people="assignmentPeopleQuery.refetch()"
        @save="saveBatchTaskAssignment"
      />
      <el-alert v-if="hasWorkspaceAction('OPEN_FINANCE_WORKSPACE') && !canManageTasks" title="可查看，办理需对应职责" type="info" :closable="false" show-icon />

      <CaseEvaluationPanel
        v-if="caseEvaluationVisible"
        :case-id="caseId"
        :department-id="caseRow.departmentId"
        :responsible-account-id="caseRow.responsibleAccountId"
        :prepared-outcome="caseFlow?.outcome ?? null"
        :requires-prepared-outcome="Boolean(caseFlow?.templateVersion)"
        :can-read-evaluation="canReadEvaluation"
      />
      <section class="panel case-detail-section">
        <header class="case-section-heading"><h2>投标任务历史</h2><span>{{ history.length }} 条记录</span></header>
        <ol v-if="history.length" class="case-history-list">
          <li v-for="event in history" :key="event.auditEventId">
            <strong>{{ historyLabel(event.eventType) }}</strong>
            <time>{{ formatDate(event.occurredAt) }}</time>
            <p v-if="event.detail">{{ safeText(event.detail) }}</p>
          </li>
        </ol>
        <el-empty v-else description="暂无投标任务历史记录。" :image-size="80" />
      </section>
      <CaseResponsibilityTransferPanel
        :case-id="caseId"
        :department-id="caseRow.departmentId"
        :responsible-account-id="caseRow.responsibleAccountId"
        :can-transfer="canTransferResponsibility"
        :case-version="caseRow.version"
      />
    </template>
    </template>
    <AddTenderTaskDialog v-if="addTaskOpen" v-model="addTaskOpen" :case-id="caseId" :awaiting-opening-confirmation="awaitingOpeningConfirmation" @created="taskCreated" />
    <TenderTaskDrawer :settlement-flow="settlementFlow" :model-value="taskDrawerOpen" :task-id="selectedTaskId" :initial-tab="selectedTaskTab" focused @update:model-value="updateTaskDrawer" />
  </main>
</template>

<style scoped lang="scss" src="./InternalTenderCaseDetailPage.scss"></style>
