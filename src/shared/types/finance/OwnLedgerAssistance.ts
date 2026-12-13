import type { FinancePayeeSelectionFields } from './FinancePayee'

type BrandTaskRecipientBankSnapshot = Pick<FinancePayeeSelectionFields,
  'payeeAccountName' | 'payeeBankName' | 'payeeBankCard' | 'payeeAccountAttribute' | 'payeeAccountHolder'>

export interface BrandTaskSourceIdentity {
  projectId: string
  primaryTaskId: string
  primaryTaskTypeCode: string
  taskId: string
  taskTypeCode: string
  departmentId: string
  primaryTaskVersion: number
  taskVersion: number
}

export interface BrandTaskAssistance {
  sourceIdentity: BrandTaskSourceIdentity
  principalSubjectId?: string
  agentSubjectId?: string
  delegationParties?: Array<{ subjectId: string; name: string }>
  cashCounterpartyName?: string
  paymentAccountReferenceId?: string | null
  paymentAmount?: number | null
  bondPaymentRecipientDefaults?: (BrandTaskRecipientBankSnapshot & {
    payeeType: 'APPLICANT' | 'PERSON' | 'UNIT'; payeeName: string
  }) | null
  bondPaymentRecipientDefaultIssue?: string | null
  sourceDefaultsRevision?: string | null
  accountDefaultIssue?: string | null
  refundablePrincipalAmount?: number | null
  receiptDefaults?: { financeCategoryCode: string; financeSubcategoryCode: string; remitterName: string; amount?: number | null; accountReferenceId?: string; principalAmount?: number | null; interestAmount?: number | null } | null
  paymentDefaults?: {
    financeCategoryCode: string; financeSubcategoryCode: string; amount: number; payeeName: string
    recipient?: (BrandTaskRecipientBankSnapshot & { payeeType: 'APPLICANT' | 'PERSON' | 'UNIT' }) | null
  } | null
  taskNumber: string
  taskName: string
  projectName: string
  taskStatus: string
  handlingStatus: string
  bondType: string | null
  definedPrincipal: number | null
  entrustment: string | null
  route: string | null
  blockedReason: string | null
  allowedActions: string[]
  fundsResults: Array<{ recordId: string; eventId: string; businessType: string; amount: number; occurredAt: string }>
}

export interface BrandTaskAssistancePage { items: BrandTaskAssistance[]; page: number; pageSize: number; total: number }
