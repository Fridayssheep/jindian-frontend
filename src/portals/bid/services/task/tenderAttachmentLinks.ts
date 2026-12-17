import { selectedBusinessDepartment } from '../http/client'
import type { InternalTenderTaskAttachment } from './tenderTaskTypes'
import { documentVersionContentUrl, documentVersionPreviewUrl } from '../../../../shared/services/documents/documentUpload'

/**
 * 业务附件只按文件柜固定版本下载。历史 attachmentId 不拼成文件柜地址，
 * 也不回退 Blob fetch；缺少 documentVersionId 时明确提示契约不完整。
 */
export function tenderAttachmentContentUrl(file: Pick<InternalTenderTaskAttachment, 'documentVersionId'>): string {
  const documentVersionId = (file.documentVersionId || '').trim()
  if (!documentVersionId) throw new Error('该附件尚未接入文件柜固定版本，暂不能下载，请联系管理员核对。')
  return documentVersionContentUrl(documentVersionId, selectedBusinessDepartment())
}

export function tenderAttachmentPreviewUrl(file: Pick<InternalTenderTaskAttachment, 'documentVersionId'>): string {
  const documentVersionId = (file.documentVersionId || '').trim()
  if (!documentVersionId) throw new Error('该附件尚未接入文件柜固定版本，暂不能预览，请联系管理员核对。')
  return documentVersionPreviewUrl(documentVersionId, selectedBusinessDepartment())
}

/** 中标通知书按结果/移交事实上的固定版本下载。 */
export function awardNoticeContentUrl(documentVersionId: string | null | undefined): string {
  const value = (documentVersionId || '').trim()
  if (!value) throw new Error('中标通知书尚未接入文件柜固定版本，暂不能下载，请联系管理员核对。')
  return documentVersionContentUrl(value, selectedBusinessDepartment())
}
