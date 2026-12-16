import { request } from './configuration'

export async function readFinanceManagementAudit<T>(
  resourceType: 'ACCOUNTING_CONFIGURATION' | 'FINANCE_DICTIONARY',
  slot: 'configuration' | 'dictionary',
): Promise<T[]> {
  type AuditPage = { items: Array<Record<string, T | null>>; pageSize: number; total: number }
  const query = new URLSearchParams({ resourceType, pageSize: '100' })
  const first = await request<AuditPage>('/api/internal/finance/audit-events?' + query)
  const pages = [first]
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page += 1) {
    query.set('page', String(page))
    pages.push(await request<AuditPage>('/api/internal/finance/audit-events?' + query))
  }
  return pages.flatMap(page => page.items.map(row => {
    const value = row[slot]
    if (!value) throw new Error('管理审计响应结构不完整，请刷新后重试。')
    return value
  }))
}
