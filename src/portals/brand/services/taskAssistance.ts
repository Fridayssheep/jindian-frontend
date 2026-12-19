import { brandRequest as requestInternal } from './identityaccess/brandRequest'
import type { FinanceKind } from '../../../shared/types/finance/FinanceModels'
import type { BrandTaskAssistance as TaskAssistance } from '../../../shared/types/finance/OwnLedgerAssistance'

export interface BrandTaskSourceIdentity {
  projectId: string
  primaryTaskId: string
  primaryTaskTypeCode: string
  taskId: string
  taskTypeCode: string
  departmentId: string
  primaryTaskVersion: number
  taskVersion: number
}

export interface BrandTaskAssistance {
  sourceIdentity: BrandTaskSourceIdentity
  principalSubjectId?: string
  agentSubjectId?: string
  delegationParties?: Array<{ subjectId: string; name: string }>
  cashCounterpartyName?: string
  receiptDefaults?: TaskAssistance['receiptDefaults']
  paymentDefaults?: TaskAssistance['paymentDefaults']
  paymentAccountReferenceId?: TaskAssistance['paymentAccountReferenceId']
  paymentAmount?: TaskAssistance['paymentAmount']
  bondPaymentRecipientDefaults?: TaskAssistance['bondPaymentRecipientDefaults']
  bondPaymentRecipientDefaultIssue?: TaskAssistance['bondPaymentRecipientDefaultIssue']
  sourceDefaultsRevision?: TaskAssistance['sourceDefaultsRevision']
  accountDefaultIssue?: TaskAssistance['accountDefaultIssue']
  refundablePrincipalAmount?: TaskAssistance['refundablePrincipalAmount']
  taskNumber: string
  taskName: string
  projectName: string
  taskStatus: string
  handlingStatus: string
  bondType: string | null
  definedPrincipal: number | null
  entrustment: string | null
  route: string | null
  blockedReason: string | null
  allowedActions: string[]
  fundsResults: Array<{ recordId: string; eventId: string; businessType: string; amount: number; occurredAt: string }>
}

export interface BrandTaskAssistancePage { items: BrandTaskAssistance[]; page: number; pageSize: number; total: number }

// 品牌身份及项目角色由后端会话解析，不发送客户端主体或部门选择。
export function listBrandTaskAssistance(input: { keyword: string; page: number; pageSize: number; primaryTaskTypeCode?: 'TENDER' | 'SUPERVISION'; primaryTaskId?: string; financeKind?: FinanceKind }, signal?: AbortSignal): Promise<BrandTaskAssistancePage> {
  const query = new URLSearchParams({ keyword: input.keyword, page: String(input.page), pageSize: String(input.pageSize) })
  if (input.primaryTaskTypeCode) query.set('primaryTaskTypeCode', input.primaryTaskTypeCode)
  if (input.primaryTaskId) query.set('primaryTaskId', input.primaryTaskId)
  if (input.financeKind) query.set('financeKind', input.financeKind)
  return requestInternal<BrandTaskAssistancePage>(`task-assistance/tasks?${query}`, { signal })
}

export function getBrandTaskAssistance(taskId: string, signal?: AbortSignal): Promise<BrandTaskAssistance> {
  return requestInternal<BrandTaskAssistance>(`task-assistance/tasks/${encodeURIComponent(taskId)}`, { signal })
}

export { taskAssistanceFinanceType } from '../../../shared/mappings/taskAssistanceFinanceType'
