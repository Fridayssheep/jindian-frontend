import type { DocumentUploadProgressHandler } from '../../../../shared/services/documents/multipartTransport'
import { api, documentMultipartApi } from '../http/client'
import { useBidBusinessContextStore } from '../../stores/businessContext'
import { enabled, internalApiDisabledMessage } from '../identityaccess/sessionScope'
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
import { findInternalProjectCandidates } from '../foundation/projects'

/** 项目名称候选接口必须提供非空标准名称；空词只提示，不能发 `keyword=` 或退化为全量。 */
const PROJECT_KEYWORD_REQUIRED_MESSAGE = '请输入项目名称后再搜索项目。'

/** 投标门户文件柜适配器；候选复用本门户已有项目候选 service，不跨门户导入。 */
export const bidDocumentCenterAdapter: DocumentCenterAdapter & BusinessDocumentAdapter = {
  cacheKey: 'bid',
  businessDepartmentId: () => useBidBusinessContextStore().selectedDepartmentId,
  list: filter => api<ArchiveDocumentPage>(`/documents?${documentListQuery(filter)}`),
  detail: documentId => api<ArchiveDocumentView>(`/documents/${encodeURIComponent(documentId)}`),
  create: (metadata: CreateDocumentMetadata, file: File, signal?: AbortSignal, onProgress?: DocumentUploadProgressHandler) =>
    documentMultipartApi<ArchiveDocumentView>('/documents', documentMultipartBody(metadata, file), signal, onProgress),
  businessLinkTarget: link => {
    // 只跳转本门户的业务详情；targetPortal 不匹配时保持文字展示，不造跨门户路由。
    if (!link.active || !link.accessible || link.targetPortal !== 'BID') return ''
    if (link.businessType === 'TASK_DELIVERABLE') {
      return link.workTaskId ? `#/tasks/${encodeURIComponent(link.workTaskId)}?taskTab=complete` : ''
    }
    if (link.businessType === 'TENDER_CASE_AWARD_NOTICE') {
      // 案卷详情页按案卷 ID 路由；服务端未投影案卷 ID 时保持只读，不自行拼接业务 ID。
      return link.recordId ? `#/tenders/${encodeURIComponent(link.recordId)}` : ''
    }
    if (link.businessType === 'FINANCE_INCOME_RECORD') {
      return link.recordId ? `#/finance/income-registrations/${encodeURIComponent(link.recordId)}` : ''
    }
    if (link.businessType === 'FINANCE_PAYMENT_REQUEST') {
      return link.recordId ? `#/finance/payment-requests/${encodeURIComponent(link.recordId)}` : ''
    }
    if (link.businessType === 'FINANCIAL_EVENT') return link.recordId ? `#/finance/ledger?eventId=${encodeURIComponent(link.recordId)}` : ''
    if (link.businessType === 'WORK_TASK') return link.workTaskId ? `#/tasks/${encodeURIComponent(link.workTaskId)}` : ''
    if (link.businessType === 'TENDER_CASE' || link.businessType === 'PRIMARY_TASK') {
      return link.recordId ? `#/tenders/${encodeURIComponent(link.recordId)}` : ''
    }
    return ''
  },
  async searchProjects(keyword: string) {
    if (!enabled) return { items: [], error: internalApiDisabledMessage }
    // 项目名称候选接口不接受空关键词；所有使用该 adapter 的入口都先拦截，改为提示输入。
    if (!keyword.trim()) return { items: [], error: PROJECT_KEYWORD_REQUIRED_MESSAGE }
    try {
      const rows = await findInternalProjectCandidates(keyword)
      return { items: rows.map(row => ({ id: row.id, label: row.name, description: row.code })), error: '' }
    } catch (error) {
      return { items: [], error: error instanceof Error ? error.message : '项目候选读取失败' }
    }
  },
}
