import type { InternalTaskFinanceRelationshipContext } from '../finance/types'
import { api, writeApi } from '../http/client'
import type { InternalPageSlice } from '../http/pagination'
import type { InternalTenderCaseFilters, TenderCaseSearchOptionField } from './tenderTaskTypes'
import type { InternalTenderCaseCreationInput, InternalTenderCaseHistoryRow, InternalTenderCaseOverview, InternalTenderCaseReadParams, InternalTenderCaseResult, InternalTenderCaseResultRevision, InternalTenderCaseRow, InternalTenderCaseSnapshotResponse, InternalTenderReadParams, InternalTenderTaskApproval, InternalTenderTaskAttachment, InternalTenderTaskDeliverable, InternalTenderTaskHistoryRow, InternalTenderTaskOverview, InternalTenderWorkTaskRow, TenderActivity, TenderCaseDetail, TenderCaseSection, TenderTaskDetail, TenderTaskSection } from './tenderTaskTypes'

export function getTenderCaseDetail(id: string, include: readonly TenderCaseSection[] = []): Promise<TenderCaseDetail> {
  return api(`/tender/cases/${encodeURIComponent(id)}?include=${include.join(',')}`)
}

export function getTenderTaskDetail(id: string, include: readonly TenderTaskSection[] = []): Promise<TenderTaskDetail> {
  return api(`/tender/tasks/${encodeURIComponent(id)}?include=${include.join(',')}`)
}

export function requireTenderSection<T>(section: T | null | undefined): T {
  if (section == null) throw new Error('请求的任务详情区块未返回，请刷新后重试')
  return section
}

export function readTenderActivities(target: { caseId: string } | { taskId: string }, page = 1, pageSize = 100): Promise<InternalPageSlice<TenderActivity>> {
  return api(`/tender/activities?${new URLSearchParams({ ...target, page: String(page), pageSize: String(pageSize) })}`)
}

async function allTenderActivities(target: { caseId: string } | { taskId: string }): Promise<TenderActivity[]> {
  const first = await readTenderActivities(target)
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / first.pageSize) - 1) }, (_, index) => readTenderActivities(target, index + 2, first.pageSize)))
  return [first, ...rest].flatMap(page => page.items).reverse()
}

function taskOverview(row: InternalTenderWorkTaskRow): InternalTenderTaskOverview {
  return { ...row, responsibleAccountId: row.primaryResponsibleAccountId }
}

export function saveInternalBondEntrustmentChoice(taskId: string, input: {
  status: 'UNRECORDED' | 'NOT_ENTRUSTED' | 'ENTRUSTED'
  expectedStatus: 'UNRECORDED' | 'NOT_ENTRUSTED' | 'ENTRUSTED' | 'CONFLICT'
}): Promise<InternalTaskFinanceRelationshipContext> {
  return writeApi<{relationships:InternalTaskFinanceRelationshipContext}>(`/tender/tasks/${encodeURIComponent(taskId)}/finance-configuration-changes`, 'POST', {type:'BOND_ENTRUSTMENT',...input}).then(result=>result.relationships)
}

export function selectInternalTaskFinanceRelationship(taskId: string, input: { ruleCode: string; expectedVersion: number; reason: string }): Promise<InternalTaskFinanceRelationshipContext> {
  return writeApi<{relationships:InternalTaskFinanceRelationshipContext}>(`/tender/tasks/${encodeURIComponent(taskId)}/finance-configuration-changes`, 'POST', {type:'RELATIONSHIP',...input}).then(result=>result.relationships)
}

export function submitInternalNoCommissionCollection(taskId: string, version: number, reason: string, idempotencyKey: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(taskId)}/exceptions`, 'POST', { type: 'NO_COLLECTION', expectedTaskVersion: version, reason, idempotencyKey })
}

export function reviewInternalNoCommissionCollection(taskId: string, submissionId: string, version: number, approved: boolean, reason: string, idempotencyKey: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(taskId)}/submissions/${encodeURIComponent(submissionId)}/decisions`, 'POST', { type: 'NO_COLLECTION', expectedTaskVersion: version, approved, reason, idempotencyKey })
}

export async function createInternalTenderCase(input: InternalTenderCaseCreationInput): Promise<{ caseId: string }> {
  if (typeof input.requestKey !== 'string' || !input.requestKey.trim()) throw new Error('缺少创建请求键，请刷新后重新提交。')
  return writeApi('/tender/cases', 'POST', input)
}

export function renameInternalTenderCase(caseId: string, input: { expectedVersion: number; taskName: string }): Promise<{ caseId: string; taskName: string; version: number }> {
  return writeApi(`/tender/cases/${encodeURIComponent(caseId)}/rename`, 'POST', input)
}

function tenderReadQuery(params: InternalTenderReadParams): URLSearchParams {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) })
  if (params.status?.trim()) query.set('status', params.status.trim())
  if (params.caseId?.trim()) query.set('caseId', params.caseId.trim())
  if (params.executorAccountId?.trim()) query.set('executorAccountId', params.executorAccountId.trim())
  if (params.assignmentStatus?.trim()) query.set('assignmentStatus', params.assignmentStatus.trim())
  return query
}

const caseFilterKeys = [
  'keyword', 'dateField', 'dateFrom', 'dateTo', 'openingResultSubmittedFrom', 'openingResultSubmittedTo',
  'companyIds', 'responsiblePersonIds', 'tenderFormCodes', 'tenderTypeCodes', 'awardStatus',
] as const satisfies readonly (keyof InternalTenderCaseFilters)[]

export function listInternalTenderCases(params: InternalTenderCaseReadParams, signal?: AbortSignal): Promise<InternalPageSlice<InternalTenderCaseOverview>> {
  const query = tenderReadQuery(params)
  for (const key of caseFilterKeys) {
    const value = params[key]
    if (typeof value === 'string') query.set(key, value)
    else for (const item of value ?? []) query.append(key, item)
  }
  return api(`/tender/cases?${query}`, { signal })
}

export function listTenderCaseSearchOptions(field: TenderCaseSearchOptionField, input: {
  keyword?: string; selectedIds?: readonly string[]; page: number; pageSize: number; signal?: AbortSignal
}): Promise<InternalPageSlice<{ value: string; label: string }>> {
  const query = new URLSearchParams({ field, page: String(input.page), pageSize: String(input.pageSize) })
  if (input.keyword) query.set('keyword', input.keyword)
  for (const id of input.selectedIds ?? []) query.append('selectedIds', id)
  return api(`/tender/cases/search-options?${query}`, { signal: input.signal })
}

export async function listInternalTenderTasks(params: InternalTenderReadParams): Promise<InternalPageSlice<InternalTenderTaskOverview>> {
  const result = await api<InternalPageSlice<InternalTenderWorkTaskRow>>(`/tender/tasks?view=MINE&${tenderReadQuery(params)}`)
  return { ...result, items: result.items.map(taskOverview) }
}

export async function retryInternalTenderTaskGeneration(caseId: string): Promise<string[]> {
  return writeApi<{taskIds:string[]}>(`/tender/cases/${encodeURIComponent(caseId)}/task-creation-requests`, 'POST', {type:'RETRY_GENERATION'}).then(created=>created.taskIds)
}

/** 任务管理查询与“我的任务”分离，后端按账号的对象范围返回可管理任务。 */
export async function listInternalManagedTenderTasks(params: InternalTenderReadParams): Promise<InternalPageSlice<InternalTenderTaskOverview>> {
  const result = await api<InternalPageSlice<InternalTenderWorkTaskRow>>(`/tender/tasks?view=MANAGEMENT&${tenderReadQuery(params)}`)
  return { ...result, items: result.items.map(taskOverview) }
}

export async function getInternalTenderCase(id: string): Promise<InternalTenderCaseRow> {
  return (await getTenderCaseDetail(id)).caseInfo
}

export async function getInternalTenderCaseByEntrustment(id: string): Promise<InternalTenderCaseRow> {
  const result = await api<InternalPageSlice<InternalTenderCaseOverview>>(`/tender/cases?entrustmentId=${encodeURIComponent(id)}&page=1&pageSize=1`)
  const row = result.items[0]
  if (!row) throw new Error('该委托尚未生成投标任务')
  return row
}

export async function getInternalTenderCaseSnapshot(id: string): Promise<InternalTenderCaseSnapshotResponse> {
  return requireTenderSection((await getTenderCaseDetail(id, ['snapshot'])).snapshot)
}

export async function listInternalTenderCaseTasks(id: string): Promise<InternalTenderWorkTaskRow[]> {
  const load = (page: number) => api<InternalPageSlice<InternalTenderWorkTaskRow>>(`/tender/tasks?view=CASE&caseId=${encodeURIComponent(id)}&page=${page}&pageSize=100`)
  const first = await load(1)
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / first.pageSize) - 1) }, (_, index) => load(index + 2)))
  return [first, ...rest].flatMap(page => page.items)
}

export async function listInternalTenderCaseResults(id: string): Promise<InternalTenderCaseResult[]> {
  return requireTenderSection((await getTenderCaseDetail(id, ['results'])).results).facts
}

export async function listInternalTenderCaseResultSubmissions(id: string): Promise<InternalTenderCaseResultRevision[]> {
  return requireTenderSection((await getTenderCaseDetail(id, ['results'])).results).submissions
}

export function submitInternalTenderCaseResult(taskId: string, taskVersion: number, input: {
  awarded: boolean
  awardAmount: number | null
  awardAmountText: string | null
  resultNote: string | null
  implementationDepartmentId: string | null
  supervisionDirector: string | null
  proposedSupervisors: string | null
}): Promise<{ resultId: string }> {
  return writeApi<{ submissionId: string }>(`/tender/tasks/${encodeURIComponent(taskId)}/submissions`, 'POST', {
    type: 'OPENING_RESULT',
    expectedTaskVersion: taskVersion,
    awarded: input.awarded,
    awardAmount: input.awardAmount,
    awardAmountText: input.awardAmountText,
    resultNote: input.resultNote,
    implementationDepartmentId: input.implementationDepartmentId,
    supervisionDirector: input.supervisionDirector,
    proposedSupervisors: input.proposedSupervisors,
  }).then(created => ({ resultId: created.submissionId }))
}

export function reviewInternalTenderCaseResult(taskId: string, resultId: string, version: number, confirmed: boolean, opinion: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(taskId)}/submissions/${encodeURIComponent(resultId)}/decisions`, 'POST', { type: 'OPENING_RESULT', expectedTaskVersion: version, confirmed, opinion })
}

export async function listInternalTenderCaseHistory(id: string): Promise<InternalTenderCaseHistoryRow[]> {
  return (await allTenderActivities({ caseId: id })).map(row => ({ ...row, auditEventId: row.activityId }))
}

export async function getInternalTenderTask(id: string): Promise<InternalTenderWorkTaskRow> {
  const taskId = id.trim()
  if (!taskId) throw new Error('缺少投标任务编号，无法读取任务。')
  return (await getTenderTaskDetail(taskId)).task
}

export function assignInternalTenderTask(id: string, version: number, input: { executorAccountId: string; startAt?: string; endAt?: string }): Promise<void> {
  return writeApi('/tender/task-scheduling-requests', 'POST', { type: 'ASSIGN', taskId: id, expectedVersion: version, ...input })
}

export interface TenderTaskExecutorChange {
  taskId: string
  version: number
  executorAccountId: string
}

export function assignInternalTenderTaskExecutors(changes: TenderTaskExecutorChange[]): Promise<void> {
  return writeApi('/tender/task-scheduling-requests', 'POST', {
    type: 'BATCH_ASSIGN',
    tasks: changes.map(({ taskId, version, executorAccountId }) => ({ taskId, expectedVersion: version, executorAccountId })),
  })
}

export function batchAssignInternalTenderTasks(input: { tasks: Array<{ taskId: string; version: number }>; assignExecutor: boolean; executorAccountId?: string; updateSchedule: boolean; startAt?: string; endAt?: string }): Promise<void> {
  if (!input.assignExecutor && !input.updateSchedule) throw new Error('请选择批量分配执行人或设置时间节点')
  const tasks = input.tasks.map(item => ({ taskId: item.taskId, expectedVersion: item.version }))
  if (input.assignExecutor && input.updateSchedule) return writeApi('/tender/task-scheduling-requests', 'POST', { type: 'BATCH_ASSIGN_AND_PLAN', tasks, executorAccountId: input.executorAccountId, startAt: input.startAt, endAt: input.endAt })
  if (input.assignExecutor) {
    const executorAccountId = input.executorAccountId
    if (!executorAccountId) throw new Error('请选择执行人。')
    return assignInternalTenderTaskExecutors(input.tasks.map(task => ({ ...task, executorAccountId })))
  }
  return writeApi('/tender/task-scheduling-requests', 'POST', { type: 'BATCH_PLAN', tasks, startAt: input.startAt, endAt: input.endAt })
}

export function transferInternalTenderTask(id: string, version: number, executorAccountId: string): Promise<void> {
  return writeApi('/tender/task-scheduling-requests', 'POST', { type: 'TRANSFER', taskId: id, expectedVersion: version, executorAccountId })
}

export function pauseInternalTenderTask(id: string, version: number, reason: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(id)}/state-changes`, 'POST', { type: 'PAUSE', expectedVersion: version, reason })
}

export function resumeInternalTenderTask(id: string, version: number): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(id)}/state-changes`, 'POST', { type: 'RESUME', expectedVersion: version })
}

export function planInternalTenderTask(id: string, version: number, input: { startAt: string; endAt: string }): Promise<void> {
  return writeApi('/tender/task-scheduling-requests', 'POST', { type: 'PLAN', taskId: id, expectedVersion: version, ...input })
}

export function deleteInternalTenderTask(id: string, version: number, reason: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(id)}/state-changes`, 'POST', { type: 'DELETE_ADDITIONAL', expectedVersion: version, reason })
}

export function renameInternalTenderTask(id: string, version: number, taskName: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(id)}/state-changes`, 'POST', { type: 'RENAME', expectedVersion: version, taskName })
}

export function submitInternalTenderDeliverable(id: string, version: number, name: string): Promise<{ submissionId: string; type: string }> {
  return writeApi(`/tender/tasks/${encodeURIComponent(id)}/submissions`, 'POST', { type: 'DOCUMENT', expectedTaskVersion: version, name })
}

export function reviewInternalTenderDeliverable(id: string, submissionId: string, version: number, approved: boolean, reason: string): Promise<void> {
  return writeApi(`/tender/tasks/${encodeURIComponent(id)}/submissions/${encodeURIComponent(submissionId)}/decisions`, 'POST', { type: 'DOCUMENT', expectedTaskVersion: version, approved, reason })
}

export async function listInternalTenderTaskHistory(id: string): Promise<InternalTenderTaskHistoryRow[]> {
  return (await allTenderActivities({ taskId: id })).map(row => ({ ...row, historyId: row.activityId, taskId: id }))
}

export async function listInternalTenderTaskDeliverables(id: string): Promise<InternalTenderTaskDeliverable[]> {
  return requireTenderSection((await getTenderTaskDetail(id, ['submissions'])).submissions).documents
}

export async function listInternalTenderTaskApprovals(id: string): Promise<InternalTenderTaskApproval[]> {
  return requireTenderSection((await getTenderTaskDetail(id, ['approvals'])).approvals)
}

export async function listInternalTenderTaskAttachments(id: string): Promise<InternalTenderTaskAttachment[]> {
  return requireTenderSection((await getTenderTaskDetail(id, ['attachments'])).attachments)
}
