import type { DocumentUploadProgressHandler } from '../../../../shared/services/documents/multipartTransport'
import { brandRequest as requestInternal } from '../identityaccess/brandRequest'
import { useBrandBusinessContextStore } from '../../stores/businessContext'
import { documentListQuery } from '../../../../shared/services/documents/documentBrowse'
import { documentMultipartBody } from '../../../../shared/services/documents/documentUpload'
import type {
  CreateDocumentMetadata,
  BusinessDocumentAdapter,
  DocumentCenterAdapter,
  DocumentReferenceOption,
  ArchiveDocumentPage,
  ArchiveDocumentView,
} from '../../../../shared/types/documents/DocumentCenterTypes'
import { listBrandPrimaryTasks } from '../primaryTaskAssistance'

async function taskCandidates(keyword: string) {
  const rows: Awaited<ReturnType<typeof listBrandPrimaryTasks>>['items'] = []
  for (let page = 1; ; page += 1) {
    const result = await listBrandPrimaryTasks({ keyword: keyword.trim(), page, pageSize: 50 })
    rows.push(...result.items)
    if (!result.items.length || rows.length >= result.total) return rows
  }
}

/** 品牌门户文件柜适配器；请求强制携带当前品牌部门头，候选复用本门户已有 service。 */
export const brandDocumentCenterAdapter: DocumentCenterAdapter & BusinessDocumentAdapter = {
  cacheKey: 'brand',
  businessDepartmentId: () => useBrandBusinessContextStore().selectedDepartmentId,
  list: filter => requestInternal<ArchiveDocumentPage>(`documents?${documentListQuery(filter)}`),
  detail: documentId => requestInternal<ArchiveDocumentView>(`documents/${encodeURIComponent(documentId)}`),
  create: (metadata: CreateDocumentMetadata, file: File, signal?: AbortSignal, onProgress?: DocumentUploadProgressHandler) =>
    requestInternal<ArchiveDocumentView>('documents', { method: 'POST', body: documentMultipartBody(metadata, file), signal }, 'json', onProgress),
  businessLinkTarget: link => {
    // 只使用服务端已授权的本门户定位字段，不将业务原始 ID 猜作任务或财务记录。
    if (!link.active || !link.accessible || link.targetPortal !== 'BRAND') return ''
    if (link.businessType === 'PRIMARY_TASK') return link.primaryTaskId ? `#/tasks/primary/${encodeURIComponent(link.primaryTaskId)}` : ''
    if (['WORK_TASK', 'TASK_DELIVERABLE'].includes(link.businessType)) return link.workTaskId ? `#/tasks/work/${encodeURIComponent(link.workTaskId)}` : ''
    if (link.businessType === 'FINANCE_INCOME_RECORD') return link.recordId ? `#/finance/income-registrations/${encodeURIComponent(link.recordId)}` : ''
    if (link.businessType === 'FINANCE_PAYMENT_REQUEST') return link.recordId ? `#/finance/payment-requests/${encodeURIComponent(link.recordId)}` : ''
    if (link.businessType === 'FINANCIAL_EVENT') return link.recordId ? `#/finance/ledger?eventId=${encodeURIComponent(link.recordId)}` : ''
    return ''
  },
  async searchProjects(keyword: string) {
    // 品牌门户项目候选来自已授权参与的一级任务投影；没有独立项目搜索接口。
    try {
      const rows = await taskCandidates(keyword)
      const seen = new Map<string, DocumentReferenceOption>()
      for (const row of rows) {
        if (!seen.has(row.projectId)) seen.set(row.projectId, { id: row.projectId, label: row.projectName, description: row.primaryTaskNumber })
      }
      return { items: [...seen.values()], error: '' }
    } catch (error) {
      return { items: [], error: error instanceof Error ? error.message : '项目候选读取失败' }
    }
  },
}
