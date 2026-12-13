export interface FinanceDocumentEvidence extends FinanceAttachmentDisplayMetadata {
  attachmentId: string
  documentId: string
  documentVersionId: string
  originalFilename: string
  attachmentType: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF'
  contentUrl: string
}

export interface FinanceAttachmentDisplayMetadata {
  mediaType?: string | null
  byteLength?: number | null
  uploadedAt?: string | null
  allowedActions?: readonly string[]
}

export interface FinanceAttachmentDisplayRow extends FinanceAttachmentDisplayMetadata {
  id: string
  name: string
  documentVersionId?: string
  contentUrl?: string
  businessDepartmentId?: string
}
