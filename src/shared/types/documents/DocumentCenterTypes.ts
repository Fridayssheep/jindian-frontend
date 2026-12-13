import type { DocumentUploadProgressHandler } from '../../services/documents/multipartTransport'

export type DocumentUploadBusinessType =
  | 'TASK_DELIVERABLE'
  | 'FINANCE_INCOME_RECORD'
  | 'FINANCE_PAYMENT_REQUEST'
export type DocumentBusinessType = DocumentUploadBusinessType | 'TENDER_CASE_AWARD_NOTICE'

export type DocumentBusinessSource = DocumentBusinessType | 'TENDER_CASE' | 'PRIMARY_TASK' | 'WORK_TASK' | 'FINANCIAL_EVENT'

export type BusinessLinkUsageType = 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF'

/** 同一业务命令锁定目标版本，任务成果还指定已有提交或新成果名称。 */
export interface BusinessLinkMetadata {
  businessType: DocumentUploadBusinessType
  businessId: string
  usageType: BusinessLinkUsageType | null
  idempotencyKey: string
  expectedBusinessVersion: number
  deliverableName?: string
  replaceAttachmentId?: string
}

/** 不可见时，业务标识及定位字段由服务端省略或清空。 */
export interface DocumentBusinessLinkView {
  id: string
  documentId: string
  versionId: string
  versionNo: number
  businessType: DocumentBusinessType | string
  businessId: string | null
  active: boolean
  accessible: boolean
  displayCode?: string | null
  displayTitle?: string | null
  targetPortal?: string | null
  primaryTaskId?: string | null
  workTaskId?: string | null
  recordId?: string | null
}

export interface ArchiveDocument {
  id: string
  name: string
  projectId?: string | null
  projectName?: string | null
  ownerDepartmentName?: string | null
  uploaderName?: string | null
  latestVersionId?: string | null
  createdAt: string
  updatedAt: string
}

export interface ArchiveDocumentVersion {
  id: string
  documentId: string
  versionNo: number
  /** 当前的中标通知书和财务业务字段仍使用此 ID。 */
  attachmentId: string
  sha256?: string
  filename: string
  mediaType: string
  byteLength: number
  createdAt: string
}

export interface ArchiveDocumentView {
  document: ArchiveDocument
  versions: ArchiveDocumentVersion[]
  businessLinks?: DocumentBusinessLinkView[]
  /** 上传及幂等重放返回该次命令的固定版本。 */
  uploadedVersionId?: string | null
  businessVersion?: number | null
}

export interface ArchiveDocumentPage {
  items: ArchiveDocumentView[]
  page: number
  pageSize: number
  total: number
}

export interface CreateDocumentMetadata {
  title?: string
  businessLink: BusinessLinkMetadata
}

export interface DocumentListFilter {
  keyword: string
  projectId: string
  businessType?: DocumentBusinessSource | ''
  page: number
  pageSize: number
}

export interface DocumentReferenceOption {
  id: string
  label: string
  description?: string
}

export interface DocumentProjectCandidateResult {
  items: DocumentReferenceOption[]
  error: string
}

/** 业务写入只供已具备明确目标的业务表单调用。 */
export interface BusinessDocumentAdapter {
  create: (metadata: CreateDocumentMetadata, file: File, signal?: AbortSignal, onProgress?: DocumentUploadProgressHandler) => Promise<ArchiveDocumentView>
}

export interface DocumentCenterAdapter {
  cacheKey: string
  list: (filter: DocumentListFilter) => Promise<ArchiveDocumentPage>
  detail: (documentId: string) => Promise<ArchiveDocumentView>
  businessDepartmentId?: () => string
  businessLinkTarget?: (link: DocumentBusinessLinkView) => string
  searchProjects: (keyword: string) => Promise<DocumentProjectCandidateResult>
}
