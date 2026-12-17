import { api } from '../http/client'

export interface FinanceWorkflowAudit { eventType:string; actorName:string; occurredAt:string; detail:string|null }

export function getIncomeWorkflowHistory(id: string): Promise<FinanceWorkflowAudit[]> {
  return readInternalFinanceAudit<FinanceWorkflowAudit>('INCOME', id, 'workflow')
}

export function getPaymentWorkflowHistory(id: string): Promise<FinanceWorkflowAudit[]> {
  return readInternalFinanceAudit<FinanceWorkflowAudit>('PAYMENT', id, 'workflow')
}

export async function readInternalFinanceAudit<T>(
  resourceType: 'INCOME' | 'PAYMENT' | 'EXPENSE' | 'INVOICE' | 'EVENT',
  resourceId: string,
  slot: 'workflow' | 'expense' | 'invoice' | 'event',
): Promise<T[]> {
  type AuditPage = { items: Array<Record<string, T | null>>; page: number; pageSize: number; total: number }
  const query = new URLSearchParams({ resourceType, resourceId, pageSize: '100' })
  const first = await api<AuditPage>(`/finance/audit-events?${query}`)
  const pages = [first]
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page += 1) {
    query.set('page', String(page))
    pages.push(await api<AuditPage>(`/finance/audit-events?${query}`))
  }
  return pages.flatMap(page => page.items.map(entry => {
    const payload = entry[slot]
    if (!payload) throw new Error('审计响应结构不完整，请刷新后重试。')
    return payload
  }))
}
