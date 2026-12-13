import type { FinanceAttachmentDisplayMetadata } from './FinanceDocumentEvidence'
import type { StatusTagTone } from '../../labels/statusCatalog'

export interface FinanceRecordDetailField {
  label: string
  value: string
  wide?: boolean
}

export interface FinanceRecordDetailColumn {
  key: string
  label: string
  minWidth?: string | number
  align?: 'left' | 'center' | 'right'
}

export interface FinanceRecordDetailSection {
  title: string
  fields?: FinanceRecordDetailField[]
  columns?: FinanceRecordDetailColumn[]
  rows?: Array<Record<string, string>>
}

export interface FinanceRecordDetailAttachment extends FinanceAttachmentDisplayMetadata {
  attachmentId: string
  filename: string
  category: string
  documentVersionId?: string
}

export interface FinanceRecordDetailEvent {
  key: string
  actor: string
  occurredAt: string
  title: string
  detail: string
}

export interface FinanceRecordDetailProps {
  recordType: string
  recordNumber: string
  statusLabel: string
  statusTone: StatusTagTone
  amountLabel: string
  amount: string
  sections: FinanceRecordDetailSection[]
  returnReason?: string | null
  showAttachments?: boolean
  attachments?: FinanceRecordDetailAttachment[]
  businessDepartmentId?: string
  attachmentsLoading?: boolean
  attachmentError?: string
  events?: FinanceRecordDetailEvent[]
  showEvents?: boolean
  eventsLoading?: boolean
  eventsError?: string
  eventsTitle?: string
  eventsEmptyText?: string
}
