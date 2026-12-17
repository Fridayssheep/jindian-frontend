import type { InternalTaskFinanceContext, InternalTaskFinanceRelationshipContext, InternalTaskFinanceState } from './types'
import { api } from '../http/client'
import { internalAuthorizationKey } from '../internalTenderQueries'
import { getTenderTaskDetail, requireTenderSection } from '../task/tenderTasks'
import { useBidBusinessContextStore } from '../../stores/businessContext'

export function taskFinanceQueryKey(section: 'task-context' | 'task-state' | 'settlement-ledger', taskId: string) {
  return ['internal', 'finance', section, taskId, internalAuthorizationKey(), useBidBusinessContextStore().selectedDepartmentId]
}

export function getInternalTaskFinanceContext(taskId: string): Promise<InternalTaskFinanceContext> {
  return api(`/finance/task-context/${encodeURIComponent(taskId)}`)
}

export function getInternalTaskFinanceState(taskId: string): Promise<InternalTaskFinanceState> {
  return getTenderTaskDetail(taskId, ['finance']).then(detail => requireTenderSection(detail.finance))
}

export function getInternalTaskFinanceRelationships(taskId: string): Promise<InternalTaskFinanceRelationshipContext> {
  return getTenderTaskDetail(taskId, ['financeRelationships']).then(detail => requireTenderSection(detail.financeRelationships))
}
