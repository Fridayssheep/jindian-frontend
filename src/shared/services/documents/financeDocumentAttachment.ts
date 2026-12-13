import type { BusinessAttachmentFile } from './businessFileSelection'
import type { BusinessLinkUsageType } from '../../types/documents/DocumentCenterTypes'
import type { BusinessDocumentUploadResult } from './businessDocumentUpload'
import { requireBusinessDocumentUpload } from './businessDocumentUploadCoordinator'

export type FinanceAttachmentKind = 'INCOME' | 'PAYMENT'
export type FinanceAttachmentPurpose = BusinessLinkUsageType

export interface FinanceDocumentAttachmentInput {
  kind: FinanceAttachmentKind
  recordId: string
  /** 当前单据 version；后端在同一事务内校验并递增。 */
  recordVersion: number
  file: BusinessAttachmentFile
  purpose: FinanceAttachmentPurpose
  replaceAttachmentId?: string
  signal?: AbortSignal
}

export function financeAttachmentBusinessType(kind: FinanceAttachmentKind) {
  return kind === 'INCOME' ? 'FINANCE_INCOME_RECORD' as const : 'FINANCE_PAYMENT_REQUEST' as const
}

/**
 * 财务附件保留真实用途，目标范围由服务端按单据解析。
 */
export async function uploadFinanceDocumentAttachment(input: FinanceDocumentAttachmentInput): Promise<BusinessDocumentUploadResult> {
  const purpose = input.purpose
  return requireBusinessDocumentUpload({
    businessType: financeAttachmentBusinessType(input.kind),
    businessId: input.recordId,
    file: input.file,
    expectedBusinessVersion: input.recordVersion,
    usageType: purpose,
    ...(input.replaceAttachmentId ? { replaceAttachmentId: input.replaceAttachmentId } : {}),
    signal: input.signal,
  })
}
