import { requestInternal } from '../../../../shared/services/internalSession'
import { documentListQuery } from '../../../../shared/services/documents/documentBrowse'
import type {
  DocumentCenterAdapter,
  DocumentReferenceOption,
  ArchiveDocumentPage,
  ArchiveDocumentView,
} from '../../../../shared/types/documents/DocumentCenterTypes'
import { listOperationsTasks } from '../operationsApi'

async function taskCandidates(keyword: string) {
  const rows: Awaited<ReturnType<typeof listOperationsTasks>>['items'] = []
  for (let page = 1; ; page += 1) {
    const result = await listOperationsTasks(keyword.trim(), page)
    rows.push(...result.items)
    if (!result.items.length || rows.length >= result.total) return rows
  }
}

/** 运营门户文件柜适配器；项目候选来自已授权监理任务投影，不发送组织身份。 */
export const operationsDocumentCenterAdapter: DocumentCenterAdapter = {
  cacheKey: 'operations',
  list: filter => requestInternal<ArchiveDocumentPage>(`documents?${documentListQuery(filter)}`),
  detail: documentId => requestInternal<ArchiveDocumentView>(`documents/${encodeURIComponent(documentId)}`),
  businessLinkTarget: link => {
    // 运营门户只跳转监理任务详情；其它门户的业务记录只显示文字。
    if (!link.active || !link.accessible || (link.targetPortal !== 'OPERATIONS' && link.targetPortal !== 'OPERATIONS_CENTER')) return ''
    if (['TASK_DELIVERABLE', 'PRIMARY_TASK', 'WORK_TASK', 'FINANCE_PAYMENT_REQUEST'].includes(link.businessType) && link.primaryTaskId) {
      return `#/supervision/${encodeURIComponent(link.primaryTaskId)}`
    }
    return ''
  },
  async searchProjects(keyword: string) {
    try {
      const rows = await taskCandidates(keyword)
      const seen = new Map<string, DocumentReferenceOption>()
      for (const row of rows) {
        if (!seen.has(row.project.id)) seen.set(row.project.id, { id: row.project.id, label: row.project.name, description: row.task.code })
      }
      return { items: [...seen.values()], error: '' }
    } catch (error) {
      return { items: [], error: error instanceof Error ? error.message : '项目候选读取失败' }
    }
  },
}
