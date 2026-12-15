import { requestInternal } from '../../../shared/services/internalSession'
import { readFinanceDocumentEvidence } from '../../../shared/mappings/financeDocumentEvidence'
import type { FinanceDocumentEvidence } from '../../../shared/types/finance/FinanceDocumentEvidence'

export const supervisionBondTaskType = 'SUPERVISION_PERFORMANCE_BOND_PAYMENT'
export const supervisionBondScenario = 'SUPERVISION_PERFORMANCE_BOND_DELEGATED_V1'

export interface OperationsTask {
  task: { id: string; code: string; projectId: string; responsibleAccountId: string; departmentId: string | null; status: string; financeCloseStatus: string; version: number }
  name: string
  project: { id: string; name: string; ready: boolean; parties: Array<{ projectPartyId: string; role: string; sourceId: string; name: string }> }
  nodes: Array<{ id: string; code: string; primaryTaskId: string; type: string; name: string; status: string; version: number }>
  agreementStatus: string
  allowedActions: string[]
}
export interface OperationsTaskPage { items: OperationsTask[]; page: number; pageSize: number; total: number }
export interface OperationsParticipants {
  projectVersion: number
  primaryTaskVersion: number
  items: Array<{ roleCode: string; roleName: string; name: string | null; resolutionStatus: string; allowedActions: string[]; unavailableReason: string | null }>
}
export interface OperationsPayment {
  id: string
  kind: string
  taskId: string | null
  projectId: string | null
  status: string
  executionRole: string
  requestedAmount: number
  actualAmount: number | null
  counterpartyName: string | null
  applicantName: string | null
  accountName: string | null
  bankName: string | null
  maskedAccountNumber: string | null
  details: { supervisionScenarioCode?: string; externalPaymentNote?: string }
  version: number
  allowedActions: string[]
}
export interface OperationsFinanceContext {
  taskId: string
  records: OperationsPayment[]
  ledger: { obligations: Array<{ id: string; counterpartyId: string; direction: string; amount: number; remainingAmount: number; state: string }> } | null
}
export interface CompleteOperationsPayment { id: string; version: number; completionKey: string }

const encoded = encodeURIComponent
export function listOperationsTasks(keyword: string, page: number): Promise<OperationsTaskPage> {
  return requestInternal(`supervision/tasks?${new URLSearchParams({ keyword, page: String(page), pageSize: '20' })}`)
}
export function getOperationsTask(id: string): Promise<OperationsTask> {
  return requestInternal(`supervision/tasks/${encoded(id)}`)
}
export function getOperationsParticipants(projectId: string, taskId: string): Promise<OperationsParticipants> {
  return requestInternal(`foundation/projects/${encoded(projectId)}/participants?${new URLSearchParams({ primaryTaskId: taskId })}`)
}
export function getOperationsFinanceContext(taskId: string): Promise<OperationsFinanceContext> {
  return requestInternal(`finance/task-context/${encoded(taskId)}`)
}
export function getOperationsPayment(id: string): Promise<OperationsPayment> {
  return requestInternal(`finance/payment-requests/${encoded(id)}`)
}
export function getOperationsDocumentEvidence(id: string): Promise<FinanceDocumentEvidence[]> {
  return requestInternal<unknown>(`finance/payment-requests/${encoded(id)}/document-evidence`)
    .then(value => readFinanceDocumentEvidence(value, 'PAYMENT'))
}
export function completeOperationsPayment({ id, ...body }: CompleteOperationsPayment): Promise<OperationsPayment> {
  return requestInternal(`finance/payment-requests/${encoded(id)}/external-complete`, { method: 'POST', body: JSON.stringify(body) })
}

/** 只按真实来源标识筛选，不把普通请款或其他项目记录当作监理代付。 */
export function isOperationsBondPayment(row: OperationsPayment, projectId: string, taskId: string): boolean {
  return row.kind === 'PAYMENT' && row.projectId === projectId && row.taskId === taskId
    && row.details?.supervisionScenarioCode === supervisionBondScenario
}
