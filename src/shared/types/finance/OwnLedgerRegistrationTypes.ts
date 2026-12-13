import type { BusinessAttachmentFile } from '../../services/documents/businessFileSelection'
export interface BrandFinanceRegistrationInput {
  taskId?: string
  typeCode?: string
  amount: number
  counterpartyName: string
  invoiceMode: string
  details: Record<string, unknown>
  files: BusinessAttachmentFile[]
}

export type OwnLedgerManualField = 'account' | 'recipient' | 'remitter' | 'amount' | 'interest' | 'subjects' | 'parties'
export type OwnLedgerManualFields = Partial<Record<OwnLedgerManualField, true>>

/** 只随未保存的界面草稿传递，保存单据时不发送。 */
export interface BrandFinanceDraft extends BrandFinanceRegistrationInput {
  manual?: OwnLedgerManualFields
  beforeTaskDefaults?: {
    account?: string
    remitter?: string
    amount?: number
    interest?: string
    subjects?: Record<string, unknown>
    parties?: { principalSubjectId: string; agentSubjectId: string }
  }
}

/** 表单仅在确认关联或移除时提供当前输入，打开、关闭选择器不修改草稿。 */
export interface OwnLedgerTaskBindingSlot {
  captureDraft: () => BrandFinanceDraft
  disabled: boolean
  disabledReason: string
  taskId?: string
  locked: boolean
  receiptAmount?: number | null
  pendingPrimaryTask: PendingFinancePrimaryTask | null
  bindTask: (taskId: string, draft: BrandFinanceDraft) => void
  clearTask: (draft: BrandFinanceDraft, primary?: PendingFinancePrimaryTask | null) => void
}

export interface PendingFinancePrimaryTask {
  id: string
  name: string
  projectName: string
  number: string
  typeCode: 'TENDER' | 'SUPERVISION'
}
