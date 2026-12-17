import { requestInternalR4 } from '../http/client'
import { getTenderCaseDetail, requireTenderSection } from './tenderTasks'
import type { InternalBondRefundCreation, InternalCaseTaskCreationOptions } from './tenderTaskTypes'

export function getCaseTaskCreationOptions(caseId: string): Promise<InternalCaseTaskCreationOptions> {
  return getTenderCaseDetail(caseId, ['creationOptions']).then(detail => requireTenderSection(detail.creationOptions))
}

export function getBondRefundCreation(caseId: string): Promise<InternalBondRefundCreation> {
  return getTenderCaseDetail(caseId, ['bondRefundCreation']).then(detail => requireTenderSection(detail.bondRefundCreation))
}

export function addCommissionCollectionTask(caseId: string, idempotencyKey: string, taskName: string): Promise<{ taskId: string }> {
  return requestInternalR4<{ taskIds: string[] }>(`/tender/cases/${encodeURIComponent(caseId)}/task-creation-requests`, 'POST', { type: 'ADD_COMMISSION_COLLECTION', idempotencyKey, taskName }).then(created => ({ taskId: created.taskIds[0]! }))
}

export function addBidDocumentTask(caseId: string, taskName: string): Promise<{ taskId: string }> {
  return requestInternalR4<{ taskIds: string[] }>(`/tender/cases/${encodeURIComponent(caseId)}/task-creation-requests`, 'POST', { type: 'ADD_BID_DOCUMENT', taskName }).then(created => ({ taskId: created.taskIds[0]! }))
}

export function addBondPaymentTask(caseId: string, idempotencyKey: string, routeCode: string, taskName: string): Promise<{ taskId: string }> {
  return requestInternalR4<{ taskIds: string[] }>(`/tender/cases/${encodeURIComponent(caseId)}/task-creation-requests`, 'POST', { type: 'ADD_BOND_PAYMENT', idempotencyKey, routeCode, taskName }).then(created => ({ taskId: created.taskIds[0]! }))
}

export function addBondRefundTask(caseId: string, idempotencyKey: string, paymentEventId: string, taskName: string): Promise<{ taskId: string }> {
  return requestInternalR4<{ taskIds: string[] }>(`/tender/cases/${encodeURIComponent(caseId)}/task-creation-requests`, 'POST', { type: 'ADD_BOND_REFUND', idempotencyKey, paymentEventId, taskName }).then(created => ({ taskId: created.taskIds[0]! }))
}
