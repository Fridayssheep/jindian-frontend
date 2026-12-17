import type { FinanceRegistrationRelationshipInput } from '../../services/finance/registrations'
import type { InternalTenderWorkTaskRow } from '../../services/task/tenderTaskTypes'
import type { FinancePayeeSelectionFields } from '../../../../shared/types/finance/FinancePayee'

export type BoundFeeLine = {
  caseId?: string; taskId?: string; taskName: string; caseName?: string; projectName: string
  remark: string; amount: number; lineId?: string; obligationId?: string; obligationAmount?: number | null
  expenseClaimId?: string; recipientPersonId?: string; recipientNameSnapshot?: string
  intent?: string; taskType?: string; requiredTask?: boolean
}

export interface PaymentRequestCreationForm extends FinancePayeeSelectionFields {
  applicationDate: string
  financeCategory: string
  financeSubcategory: string
  registrationEntrusted: boolean | null
  registrationRelationships: FinanceRegistrationRelationshipInput[]
  paymentAccountReferenceId: string
  paymentAccountName: string
  paymentBankCard: string
  paymentBankName: string
  businessRemark: string
  payeeBankCity?: string
  receiptRemark: string
  invoiceMode: string
  amount: number
  feeLines: BoundFeeLine[]
}

export interface PaymentRequestCreationContext {
  form: PaymentRequestCreationForm
  task?: InternalTenderWorkTaskRow
  taskId: string
  departmentId: string
  subject: { subjectId: string; subjectName: string }
  hasFinanceSubcategories: boolean
  departmentExpense: boolean
  registrationRelationshipTask: boolean
  mappingConfirmed: boolean
  relationshipMappingCode?: string
  accounts?: Array<{ accountReferenceId: string; subjectId: string }>
  payeeAccounts?: Array<{ accountReferenceId: string }>
  paymentAccountSubjectId: string
  entrusted: boolean | null | undefined
  draftId: string
  buildRegistrationRelationships: () => FinanceRegistrationRelationshipInput[]
}
