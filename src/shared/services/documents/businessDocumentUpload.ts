import type { DocumentUploadProgressHandler } from './multipartTransport'
import { createUuid } from '../../createUuid'
import type { BusinessAttachmentFile } from './businessFileSelection'
import type {
  ArchiveDocumentView,
  BusinessLinkMetadata,
  BusinessLinkUsageType,
  DocumentUploadBusinessType,
  BusinessDocumentAdapter,
} from '../../types/documents/DocumentCenterTypes'

export function businessAttachmentFileError(file: BusinessAttachmentFile | null, label = '附件'): string {
  if (!file) return `请选择${label}文件`
  if (file.size < 1) return `${label}不能为空`
  return ''
}

/** 业务关联目标；与 metadata 一起进入同一个 multipart，后端原子创建。 */
export interface BusinessDocumentLinkTarget {
  businessType: DocumentUploadBusinessType
  /** TASK_DELIVERABLE=workTaskId；财务=单据 ID。 */
  businessId: string
  usageType: BusinessLinkUsageType | null
  /** 任务=expectedTaskVersion；财务=当前单据 version。 */
  expectedBusinessVersion: number
  deliverableName?: string
  /** 由目标业务原子替换的原附件 ID，不能用于普通新增。 */
  replaceAttachmentId?: string
}

export interface BusinessDocumentUploadInput {
  adapter: Pick<BusinessDocumentAdapter, 'create'>
  title?: string
  file: File
  link: BusinessDocumentLinkTarget
  /** 网络重试复用同一键；换文件、用途或业务目标必须生成新键。 */
  idempotencyKey: string
  /** 对话框关闭或身份/业务范围变化时中止尚未发送及进行中的请求。 */
  signal?: AbortSignal
  onProgress?: DocumentUploadProgressHandler
}

export interface BusinessDocumentUploadResult {
  document: ArchiveDocumentView
  /** 固定版本 ID：后续下载、关联展示只认这个版本，不跟随最新指针。 */
  versionId: string
  /** 该固定版本的物理附件 ID（旧业务字段兼容引用）。 */
  attachmentId: string
  /** 业务记录真实版本；财务为递增后版本，任务为当前任务版本。 */
  businessVersion: number
  businessLink: BusinessLinkMetadata
}

export function businessLinkIdempotencyKey(scope: string): string {
  return `${scope}:${createUuid()}`
}

/**
 * 单次 POST /api/internal/documents（multipart metadata+file）。
 * metadata.businessLink 让后端在同一事务内创建文档、不可变版本和业务关联；
 * 前端不再先 create 再 linkBusiness，也不在失败时删除孤儿文档。
 */
export async function uploadBusinessDocument(input: BusinessDocumentUploadInput): Promise<BusinessDocumentUploadResult> {
  input.signal?.throwIfAborted()
  const fileError = businessAttachmentFileError(input.file)
  if (fileError) throw new Error(fileError)
  if (!input.link.businessId) throw new Error('缺少业务记录标识，无法关联文档')
  if (!input.idempotencyKey) throw new Error('缺少关联幂等键，无法建立业务关联')
  if (!Number.isInteger(input.link.expectedBusinessVersion) || input.link.expectedBusinessVersion < 0) {
    throw new Error('缺少业务记录版本，请刷新后重试')
  }
  const { businessType } = input.link
  if (businessType !== 'TASK_DELIVERABLE'
      && businessType !== 'FINANCE_INCOME_RECORD'
      && businessType !== 'FINANCE_PAYMENT_REQUEST') {
    throw new Error('当前业务类型不支持上传附件')
  }
  const deliverableName = businessType === 'TASK_DELIVERABLE' ? input.link.deliverableName?.trim() : undefined
  if (businessType === 'TASK_DELIVERABLE' && (!deliverableName || ('submissionId' in input.link && input.link.submissionId != null))) {
    throw new Error('任务成果附件须随本次成果提交，不能补传到已有记录')
  }
  const businessLink: BusinessLinkMetadata = {
    businessType,
    businessId: input.link.businessId,
    usageType: businessType === 'TASK_DELIVERABLE' ? null : input.link.usageType,
    idempotencyKey: input.idempotencyKey,
    expectedBusinessVersion: input.link.expectedBusinessVersion,
    ...(deliverableName ? { deliverableName } : {}),
    ...(input.link.replaceAttachmentId ? { replaceAttachmentId: input.link.replaceAttachmentId } : {}),
  }
  const title = input.title?.trim()
  const document = await input.adapter.create({ ...(title ? { title } : {}), businessLink }, input.file, input.signal, input.onProgress)
  const businessVersion = document.businessVersion
  if (typeof businessVersion !== 'number' || !Number.isFinite(businessVersion)) {
    throw new Error('文档已创建但未返回业务版本，请联系管理员核对文件柜服务。')
  }
  // 只认后端本次命令返回的 uploadedVersionId；list/detail 为 null，绝不按最新指针或排序猜版本。
  const versionId = (document.uploadedVersionId || '').trim()
  if (!versionId) {
    throw new Error('文档已创建但未返回本次固定版本（uploadedVersionId），请联系管理员核对文件柜服务。')
  }
  const version = document.versions.find(item => item.id === versionId)
  if (!version) {
    throw new Error('本次固定版本不在返回的版本列表中，请联系管理员核对文件柜服务。')
  }
  return {
    document,
    versionId,
    attachmentId: version.attachmentId,
    businessVersion,
    businessLink,
  }
}
