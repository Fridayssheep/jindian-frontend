import { requestInternalR4 } from './http/client'
import type { Obligation } from './tenderSettlementApi'
import { statusLabel } from '../../../shared/labels/statusCatalog'

export interface DispositionCommand {
  taskId: string; code: string; reason: string; versions: Record<string, number>; version: number; requestKey: string
  newObligation: null | { taskId: string; subjectId: string; counterpartyKind: string; counterpartyId: string; direction: string; amount: number; requestKey: string }
}
export interface DispositionRequest {
  id: string; requestKind: 'DISPOSITION'; direction: 'INCOME' | 'OUTFLOW'; taskId: string; caseId: string; taskName: string | null
  code: string; reason: string; applicantId: string; state: string; version: number; amount: number
  obligations: Obligation[]; allowedActions: string[]; formData: DispositionCommand | null
  noRefundSource?: { paymentEventId: string; obligationId: string; obligationVersion: number; obligationBalance: number; principalAmount: number; balanceVersion: number; supervisorId: string | null; approvedAt: string | null; approvalKey: string | null } | null
  history: Array<{ id: string; action: string; actorId: string; reason: string | null; occurredAt: string; payload: string }>
}
const root = '/finance/disposition-requests'
export function financeRequestError(error: unknown, fallback = '财务信息暂时无法加载，请刷新后重试'): string {
  return error instanceof Error && /[\u4e00-\u9fff]/.test(error.message) ? error.message : fallback
}
export const listDispositionRequests = (taskId?: string) => requestInternalR4<DispositionRequest[]>(root + (taskId ? `?taskId=${encodeURIComponent(taskId)}` : ''))
export const saveDispositionRequest = (id: string | null, body: DispositionCommand, submit: boolean) => {
  if (!id) return requestInternalR4<DispositionRequest>(`${root}?mode=${submit ? 'SUBMIT' : 'DRAFT'}`, 'POST', body)
  return requestInternalR4<DispositionRequest>(
    `${root}/${encodeURIComponent(id)}${submit ? '/submit' : ''}`, submit ? 'POST' : 'PATCH', body)
}
export const actOnDispositionRequest = (id: string, action: 'approve' | 'confirm' | 'return' | 'withdraw', version: number, reason: string, requestKey: string) => requestInternalR4<DispositionRequest>(`${root}/${encodeURIComponent(id)}/${action}`, 'POST', { version, reason, requestKey })
export function dispositionLabel(value: string) {
  return statusLabel('finance.disposition', value, '历史办理记录')
}
