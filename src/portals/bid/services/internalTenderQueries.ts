import { dictionaryQueryOptions, referenceQueryKeys } from './referenceQueryPolicy'
import { computed, unref, type MaybeRef } from 'vue'
import { useQuery } from 'vue-query'
import { getTenderCaseDetail, getTenderTaskDetail, requireTenderSection, getInternalTenderCaseSnapshot, listInternalTenderCaseHistory, listInternalTenderCaseTasks, listInternalTenderCases, listInternalTenderTaskHistory, listInternalTenderTasks, listInternalManagedTenderTasks } from './task/tenderTasks'
import { getInternalTenderDictionaries, getInternalTenderEntrustmentSubmission, listInternalTenderEntrustmentSubmissions, type InternalTenderDictionaryItem, type InternalTenderEntrustmentSubmissionDetail, type InternalTenderEntrustmentSubmissionRow } from './tender/entrustments'
import { hasInternalSession, internalIdentity, selectedBusinessDepartment } from './identityaccess/sessionScope'
import { type InternalPageSlice } from './http/pagination'
import { type InternalTenderCaseHistoryRow, type InternalTenderCaseOverview, type InternalTenderCaseResult, type InternalTenderCaseResultRevision, type InternalTenderCaseRow, type InternalTenderCaseSnapshotResponse, type InternalTenderReadParams, type InternalTenderTaskApproval, type InternalTenderTaskAttachment, type InternalTenderTaskDeliverable, type InternalTenderTaskHistoryRow, type InternalTenderTaskOverview, type InternalTenderWorkTaskRow } from './task/tenderTaskTypes'
import { statusTagMeta, tenderTaskStatusTag, type StatusTagMeta } from '../../../shared/labels/statusCatalog'
import type { InternalTenderCaseReadParams } from './task/tenderTaskTypes'
import { withCallableQueryActions } from '../../../shared/query/withCallableQueryActions'

const caseListKey = ['internal', 'tender', 'cases'] as const
export const internalTenderQueryKeys = {
  cases: caseListKey,
  caseList: (params: InternalTenderCaseReadParams, identity: string) => [...caseListKey, identity, params] as const,
  taskList: (params: InternalTenderReadParams, identityKey = '') => ['internal', 'tender', 'tasks', identityKey, params.page, params.pageSize, params.status || '', params.caseId || '', params.executorAccountId || '', params.assignmentStatus || ''] as const,
  managedTaskList: (params: InternalTenderReadParams) => ['internal', 'tender', 'task-management', params.page, params.pageSize, params.status || '', params.caseId || '', params.executorAccountId || '', params.assignmentStatus || ''] as const,
  caseReadModel: (id: string) => ['internal', 'tender', 'case-read-model', id] as const,
  caseSnapshot: (id: string) => ['internal', 'tender', 'case-snapshot', id] as const,
  taskReadModel: (id: string) => ['internal', 'tender', 'task-read-model', id] as const,
  entrustmentSubmissionHistory: (id: string, identityKey: string) => ['internal', 'tender', 'entrustment-submissions', id, identityKey] as const,
  entrustmentSubmissionSnapshot: (id: string, version: number, identityKey: string) => ['internal', 'tender', 'entrustment-submission', id, version, identityKey] as const,
}

export function internalAuthorizationKey(): string {
  const identity = internalIdentity.value
  if (!identity) return 'anonymous'
  const grants = identity.grants
    .map(grant => `${grant.departmentType ?? ''}\u0000${grant.departmentId ?? ''}\u0000${grant.roleCode}\u0000${grant.dataScope}`)
    .sort()
  return JSON.stringify([identity.accountId, identity.personId, grants])
}

export function useInternalTenderEntrustmentSubmissionHistoryQuery(entrustmentId: MaybeRef<string | null | undefined>) {
  const id = computed(() => unref(entrustmentId) || '')
  const identityKey = computed(internalAuthorizationKey)
  return useQuery<InternalTenderEntrustmentSubmissionRow[], Error>({
    queryKey: computed(() => internalTenderQueryKeys.entrustmentSubmissionHistory(id.value, identityKey.value)),
    queryFn: async () => {
      const rows = await listInternalTenderEntrustmentSubmissions(id.value)
      if (!Array.isArray(rows) || rows.some(row => row.entrustmentId !== id.value || !Number.isInteger(row.submissionVersion) || row.submissionVersion < 1)) {
        throw new Error('后端返回的提交历史格式无效，无法展示版本列表。')
      }
      return rows
    },
    enabled: computed(() => hasInternalSession.value && Boolean(id.value)),
    retry: false,
  })
}

export function useInternalTenderEntrustmentSubmissionQuery(
  entrustmentId: MaybeRef<string | null | undefined>,
  version: MaybeRef<number | null | undefined>,
) {
  const id = computed(() => unref(entrustmentId) || '')
  const selectedVersion = computed(() => unref(version) ?? null)
  const identityKey = computed(internalAuthorizationKey)
  return useQuery<InternalTenderEntrustmentSubmissionDetail, Error>({
    queryKey: computed(() => internalTenderQueryKeys.entrustmentSubmissionSnapshot(id.value, selectedVersion.value ?? 0, identityKey.value)),
    queryFn: async () => {
      const currentId = id.value
      const currentVersion = selectedVersion.value
      if (currentVersion === null) throw new Error('尚未选择提交版本。')
      const snapshot = await getInternalTenderEntrustmentSubmission(currentId, currentVersion)
      if (snapshot.submission.entrustmentId !== currentId || snapshot.submission.submissionVersion !== currentVersion) {
        throw new Error('后端返回的提交快照与所选版本不一致，已停止展示。')
      }
      return snapshot
    },
    enabled: computed(() => hasInternalSession.value && Boolean(id.value) && Number.isInteger(selectedVersion.value) && (selectedVersion.value ?? 0) > 0),
    retry: false,
  })
}

export interface InternalTenderCaseListItem {
  id: string
  code: string
  projectName: string
  responsibleName: string | null
  awardTag: StatusTagMeta
  version: number
  totalTasks: number
  completedTasks: number
  inProgressTasks: number
  notStartedTasks: number
  blockedTasks: number
  requiredOutstanding: number
  overallCompletionPercent: number
  nearestDeadline: string | null
  nearestTask: null | { id: string; name: string }
}

export interface InternalTenderTaskListItem {
  applicability?: string
  assignmentPending?: boolean
  allowedActions: string[]
  id: string
  code: string
  caseId: string
  caseCode: string | null
  caseName: string | null
  projectName: string | null
  name: string
  type: string
  responsibleAccountId: string
  executorAccountId: string | null
  departmentId: string
  responsibleName: string | null
  executorName: string | null
  statusCode: string
  statusLabel: string
  version: number
  required: boolean
  plannedStartAt: string | null
  plannedEndAt: string | null
  completedAt: string | null
  blocked: boolean
  deleted: boolean
}

const tenderTaskProcessOrder: Record<string, number> = {
  COMMISSION_COLLECTION: 10,
  BID_DOCUMENT: 20,
  BOND_PAYMENT: 30,
  OPENING_RESULT: 40,
  RESULT_HANDOVER: 50,
  BOND_REFUND: 60,
  PERFORMANCE_BOND_REFUND: 65,
  EXPENSE_REIMBURSEMENT: 70,
  GENERAL: 80,
  TENDER_SETTLEMENT: 90,
  SETTLEMENT: 90,
}

export function isRetiredTenderTaskType(taskType: string) {
  return taskType === 'BID_DOCUMENT' || taskType === 'RESULT_HANDOVER'
}

export function sortTenderTasksByProcess<T extends { taskType?: string; type?: string; taskCode?: string; code?: string; caseId?: string; caseCode?: string | null; taskId?: string; id?: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((left, right) => {
    const leftCase = left.caseCode || left.caseId || ''
    const rightCase = right.caseCode || right.caseId || ''
    const caseOrder = leftCase.localeCompare(rightCase, 'zh-CN', { numeric: true })
    if (caseOrder) return caseOrder
    const leftType = left.taskType || left.type || ''
    const rightType = right.taskType || right.type || ''
    const typeOrder = (tenderTaskProcessOrder[leftType] ?? 100) - (tenderTaskProcessOrder[rightType] ?? 100)
    if (typeOrder) return typeOrder
    return (left.taskCode || left.code || left.taskId || left.id || '').localeCompare(right.taskCode || right.code || right.taskId || right.id || '', 'zh-CN', { numeric: true })
  })
}

export function mapInternalTenderCaseOverview(row: InternalTenderCaseOverview): InternalTenderCaseListItem {
  const nearestTask = row.nearestDeadlineTaskId && row.nearestDeadlineTaskName
    ? { id: row.nearestDeadlineTaskId, name: row.nearestDeadlineTaskName }
    : null
  return {
    id: row.caseId,
    code: row.caseCode,
    projectName: row.projectName,
    responsibleName: row.responsibleDisplayName ?? null,
    awardTag: statusTagMeta('bid.caseAward', row.awardStatus || 'UNRECORDED'),
    version: row.version,
    totalTasks: row.totalTasks,
    completedTasks: row.completedTasks,
    inProgressTasks: row.inProgressTasks,
    notStartedTasks: row.notStartedTasks,
    blockedTasks: row.blockedTasks,
    requiredOutstanding: row.requiredOutstanding,
    overallCompletionPercent: row.overallCompletionPercent,
    nearestDeadline: row.nearestDeadline,
    nearestTask,
  }
}

export function mapInternalTenderTaskOverview(row: InternalTenderTaskOverview): InternalTenderTaskListItem {
  return { allowedActions: row.allowedActions ?? [], applicability: row.applicability, assignmentPending: row.assignmentPending,
    id: row.taskId,
    code: row.taskCode,
    caseId: row.caseId,
    caseCode: row.caseCode ?? null,
    caseName: row.caseName ?? null,
    projectName: row.projectName ?? null,
    name: row.taskName,
    type: row.taskType,
    responsibleAccountId: row.responsibleAccountId,
    executorAccountId: row.executorAccountId,
    departmentId: row.departmentId,
    responsibleName: row.responsibleDisplayName ?? null,
    executorName: row.executorDisplayName ?? null,
    statusCode: row.status,
    statusLabel: tenderTaskStatusTag(row.status, Boolean(row.executorAccountId) && !row.assignmentPending, row.deleted, row.applicability).label,
    version: row.version,
    required: row.requiredTask && row.applicability !== 'NOT_APPLICABLE',
    plannedStartAt: row.plannedStartAt,
    plannedEndAt: row.plannedEndAt,
    completedAt: row.actualCompletedAt,
    blocked: row.blocked && row.applicability !== 'NOT_APPLICABLE',
    deleted: Boolean(row.deleted),
  }
}

/** 案卷表单读取的受保护字典类型；编码到中文名称以字典为唯一事实来源。 */
export type InternalTenderDictionaryType = 'TENDER_TYPE' | 'TENDER_FORM' | 'BUSINESS_CATEGORY' | 'ENGINEERING_TYPE' | 'QUALIFICATION' | 'QUALIFICATION_LEVEL' | 'COST_SCOPE' | 'COST_DEFINITION' | 'BOND_TYPE' | 'PAYMENT_METHOD'

export function useInternalTenderDictionaryQuery(dictionaryType: InternalTenderDictionaryType) {
  return useQuery<InternalTenderDictionaryItem[], Error>({
    queryKey: computed(() => referenceQueryKeys.tenderDictionary(dictionaryType, internalAuthorizationKey())),
    queryFn: () => getInternalTenderDictionaries(dictionaryType),
    enabled: computed(() => hasInternalSession.value),
    ...dictionaryQueryOptions,
  })
}

/**
 * 将后端字典编码映射为用户可见中文名称。
 * 字典接口只返回启用项，历史编码回退显示原始编码，避免把已有数据抹成空值。
 */
export function tenderDictionaryLabel(items: readonly InternalTenderDictionaryItem[] | undefined, code: string | null | undefined): string {
  if (!code) return '—'
  return items?.find(item => item.itemCode === code)?.itemName || code
}

/** 已退出新选用的投标类型仍保留中文名称，历史案卷不因字典停用只剩编码。 */
export const historicalTenderTypeNames: Readonly<Record<string, string>> = {
  E: '年度分公司配合（一般）',
  F: '年度分公司配合（简单）',
  G: '陪标单位标书检查',
  H: '设置招标文件',
  I: '答疑或质疑',
  GENERAL: '常规投标',
}

/** 投标类型名称：当前启用项取字典，退出项取历史名称，未知编码仍回退原编码。 */
export function tenderTypeLabel(items: readonly InternalTenderDictionaryItem[] | undefined, code: string | null | undefined): string {
  if (!code) return '—'
  return items?.find(item => item.itemCode === code)?.itemName || historicalTenderTypeNames[code] || code
}

export function useInternalTenderCasesQuery(params: MaybeRef<InternalTenderCaseReadParams>, ready: MaybeRef<boolean> = true) {
  return withCallableQueryActions(useQuery({
    queryKey: computed(() => internalTenderQueryKeys.caseList(unref(params), internalAuthorizationKey())),
    queryFn: ({ queryKey: [, , , , requested], signal }) => listInternalTenderCases(requested, signal),
    enabled: computed(() => hasInternalSession.value && unref(ready)),
    retry: false,
    keepPreviousData: false,
  }))
}

export function useInternalTenderTasksQuery(params: MaybeRef<InternalTenderReadParams>) {
  const current = computed(() => unref(params))
  const identityKey = computed(internalAuthorizationKey)
  return useQuery<InternalPageSlice<InternalTenderTaskOverview>, Error>({
    queryKey: computed(() => internalTenderQueryKeys.taskList(current.value, identityKey.value)),
    queryFn: () => listInternalTenderTasks(current.value),
    enabled: computed(() => hasInternalSession.value),
    retry: false,
  })
}

export function useInternalTenderManagedTasksQuery(params: MaybeRef<InternalTenderReadParams>) {
  const current = computed(() => unref(params))
  return useQuery<InternalPageSlice<InternalTenderTaskOverview>, Error>({
    queryKey: computed(() => [...internalTenderQueryKeys.managedTaskList(current.value), internalAuthorizationKey()]),
    queryFn: () => listInternalManagedTenderTasks(current.value),
    enabled: computed(() => hasInternalSession.value),
    retry: false,
  })
}

export interface InternalTenderCaseReadModel {
  projectId?: string | null
  primaryTaskId?: string | null
  allowedActions: string[]
  case: InternalTenderCaseRow
  tasks: InternalTenderWorkTaskRow[]
  results: InternalTenderCaseResult[]
  resultSubmissions: InternalTenderCaseResultRevision[]
  history: InternalTenderCaseHistoryRow[]
}

export function useInternalTenderCaseReadModelQuery(caseId: MaybeRef<string | null | undefined>) {
  const id = computed(() => unref(caseId) || '')
  return useQuery<InternalTenderCaseReadModel, Error>({
    queryKey: computed(() => [...internalTenderQueryKeys.caseReadModel(id.value), internalAuthorizationKey()]),
    queryFn: async () => {
      const currentId = id.value
      const [detail, tasks, history] = await Promise.all([
        getTenderCaseDetail(currentId, ['results']),
        listInternalTenderCaseTasks(currentId),
        listInternalTenderCaseHistory(currentId),
      ])
      const results = requireTenderSection(detail.results)
      return { projectId: detail.projectId, primaryTaskId: detail.primaryTaskId, case: detail.caseInfo, allowedActions: detail.allowedActions, tasks, results: results.facts, resultSubmissions: results.submissions, history }
    },
    enabled: computed(() => hasInternalSession.value && Boolean(id.value)),
    retry: false,
  })
}

export function useInternalTenderCaseSnapshotQuery(caseId: MaybeRef<string | null | undefined>) {
  const id = computed(() => unref(caseId) || '')
  return useQuery<InternalTenderCaseSnapshotResponse, Error>({
    queryKey: computed(() => [...internalTenderQueryKeys.caseSnapshot(id.value), internalAuthorizationKey()]),
    queryFn: () => getInternalTenderCaseSnapshot(id.value),
    enabled: computed(() => hasInternalSession.value && Boolean(id.value)),
    retry: false,
  })
}

export interface InternalTenderTaskReadModel {
  allowedActions: string[]
  task: InternalTenderWorkTaskRow
  history: InternalTenderTaskHistoryRow[]
  deliverables: InternalTenderTaskDeliverable[]
  noCollection: import('./task/tenderTaskTypes').NoCollectionSubmission[]
  approvals: InternalTenderTaskApproval[]
  attachments: InternalTenderTaskAttachment[]
}

export function useInternalTenderTaskReadModelQuery(taskId: MaybeRef<string | null | undefined>, active: MaybeRef<boolean> = true) {
  const id = computed(() => unref(taskId) || '')
  const scope = computed(() => JSON.stringify([internalAuthorizationKey(), selectedBusinessDepartment()]))
  const query = useQuery<{ scope: string; model: InternalTenderTaskReadModel }, Error>({
    queryKey: computed(() => [...internalTenderQueryKeys.taskReadModel(id.value), scope.value]),
    queryFn: async () => {
      const currentId = id.value
      const requestedScope = scope.value
      const [detail, history] = await Promise.all([
        getTenderTaskDetail(currentId, ['submissions', 'approvals', 'attachments']),
        listInternalTenderTaskHistory(currentId),
      ])
      return { scope: requestedScope, model: { task: detail.task, allowedActions: detail.allowedActions, history, deliverables: requireTenderSection(detail.submissions).documents,
        noCollection: detail.submissions?.noCollection ?? [],
        approvals: requireTenderSection(detail.approvals), attachments: requireTenderSection(detail.attachments) } }
    },
    enabled: computed(() => hasInternalSession.value && Boolean(id.value) && unref(active)),
    retry: false,
  })
  const data = computed(() => {
    const result = query.data.value
    return result?.scope === scope.value && result.model.task.taskId === id.value ? result.model : undefined
  })
  return { ...query, data }
}
