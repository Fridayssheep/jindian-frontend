import type { FinanceAttachmentDisplayMetadata } from './FinanceDocumentEvidence'
import type { FinanceBankAccountClassification } from '../../mappings/financeBankAccount'

export interface FinanceBankTransactionDraft {
  amount: number
  occurredAt: string
  accountReferenceId: string
  accountName: string
  bankName: string
  maskedAccountNumber: string
  bankTransactionReference: string
  counterpartyName: string
  counterpartyMaskedAccountNumber: string
}

export interface FinanceConfirmationBankLine extends FinanceBankTransactionDraft {
  evidenceAttachmentIds: string[]
}

export interface FinanceConfirmationAccount extends FinanceBankAccountClassification {
  accountReferenceId: string
  accountName: string
  bankName: string
  maskedAccountNumber: string
}

export interface FinanceConfirmationEvidence extends FinanceAttachmentDisplayMetadata {
  attachmentId: string
  filename: string
  /** 仅精确文档版本证据提供；旧附件继续由所属业务接口读取。 */
  contentUrl?: string
  documentVersionId?: string
  businessDepartmentId?: string
}
