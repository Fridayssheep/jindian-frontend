import type { DocumentListFilter } from '../../types/documents/DocumentCenterTypes'

export function documentListQuery(filter: DocumentListFilter): string {
  const query = new URLSearchParams({ page: String(filter.page), pageSize: String(filter.pageSize) })
  if (filter.keyword.trim()) query.set('keyword', filter.keyword.trim())
  if (filter.projectId) query.set('projectId', filter.projectId)
  if (filter.businessType) query.set('businessType', filter.businessType)
  return query.toString()
}
