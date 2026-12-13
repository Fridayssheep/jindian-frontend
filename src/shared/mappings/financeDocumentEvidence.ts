import type { FinanceAttachmentDisplayMetadata, FinanceDocumentEvidence } from '../types/finance/FinanceDocumentEvidence'
import type { FinanceConfirmationEvidence } from '../types/finance/FinancePaymentConfirmation'
import { documentVersionContentUrl } from '../services/documents/documentUpload'

/** 来源接口必须返回可识别的精确版本；不把缺失接口或异常响应当作空凭证。 */
export function readFinanceDocumentEvidence(value: unknown, kind: 'INCOME' | 'PAYMENT'): FinanceDocumentEvidence[] {
  if (!Array.isArray(value)) throw new Error('文件柜凭证响应不完整，请刷新后重试。')
  // 财务附件按真实用途投影：收入只有回单；请款可以是票据或付款凭证。
  const expectedTypes = kind === 'INCOME' ? ['EVIDENCE'] : ['INVOICE', 'PAYMENT_PROOF']
  const seen = new Set<string>()
  for (const item of value) {
    if (!item || typeof item !== 'object' || ['attachmentId', 'documentId', 'documentVersionId', 'originalFilename', 'contentUrl'].some(key => typeof item[key] !== 'string' || !item[key].trim())
      || !expectedTypes.includes(item.attachmentType) || item.contentUrl !== documentVersionContentUrl(item.documentVersionId)
      || seen.has(item.attachmentId)) throw new Error('文件柜凭证响应不完整，请刷新后重试。')
    seen.add(item.attachmentId)
  }
  return value as FinanceDocumentEvidence[]
}

export function financeAttachmentDisplayMetadata(row: FinanceAttachmentDisplayMetadata): FinanceAttachmentDisplayMetadata {
  return { byteLength: row.byteLength, mediaType: row.mediaType, uploadedAt: row.uploadedAt,
    allowedActions: Array.isArray(row.allowedActions) ? row.allowedActions.filter(action => action === 'REMOVE' || action === 'REPLACE') : [] }
}

export function financeConfirmationDocumentEvidence(row: FinanceAttachmentDisplayMetadata & { attachmentId: string; documentVersionId: string }, filename: string, businessDepartmentId?: string): FinanceConfirmationEvidence {
  return { ...financeAttachmentDisplayMetadata(row), attachmentId: row.attachmentId, documentVersionId: row.documentVersionId, filename, businessDepartmentId,
    contentUrl: documentVersionContentUrl(row.documentVersionId, businessDepartmentId) }
}

export function mergeFinanceConfirmationEvidence(legacy: FinanceConfirmationEvidence[], documents: FinanceDocumentEvidence[], businessDepartmentId?: string): FinanceConfirmationEvidence[] {
  const result = new Map(legacy.map(item => [item.attachmentId, item]))
  for (const item of documents) result.set(item.attachmentId, financeConfirmationDocumentEvidence(item, item.originalFilename, businessDepartmentId))
  return [...result.values()]
}

export interface FinanceEvidenceCorrection {
  previousAttachmentId: string
  replacementAttachmentId?: string
}

/** 纠正回单时保持原来的收付行，不能把第二笔转账回单默认勾到第一笔。 */
export function correctedFinanceEvidenceSelection(ids: readonly string[], validIds: ReadonlySet<string>, correction: FinanceEvidenceCorrection): string[] {
  return [...new Set(ids.flatMap(id => {
    const current = id === correction.previousAttachmentId ? correction.replacementAttachmentId : id
    return current && validIds.has(current) ? [current] : []
  }))]
}
