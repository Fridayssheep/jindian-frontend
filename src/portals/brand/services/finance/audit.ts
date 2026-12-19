import { brandRequest as requestInternal } from '../identityaccess/brandRequest'

export async function readBrandFinanceAudit<T>(resourceType: 'INCOME' | 'PAYMENT' | 'EVENT', resourceId: string, slot: 'workflow' | 'event'): Promise<T[]> {
  type AuditPage = { items: Array<Record<string, T | null>>; pageSize: number; total: number }
  const query = new URLSearchParams({ resourceType, resourceId, pageSize: '100' })
  const first = await requestInternal<AuditPage>(`finance/audit-events?${query}`)
  const pages = [first]
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page += 1) {
    query.set('page', String(page))
    pages.push(await requestInternal<AuditPage>(`finance/audit-events?${query}`))
  }
  return pages.flatMap(page => page.items.map(entry => {
    const value = entry[slot]
    if (!value) throw new Error('审计响应结构不完整，请刷新后重试。')
    return value
  }))
}
