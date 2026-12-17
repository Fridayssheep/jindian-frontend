export type PaymentStatus = 'draft' | 'departmentPending' | 'departmentReturned' | 'financePending' | 'financeReturned' | 'paymentPending' | 'ticketPending' | 'completed'
export interface FeeLine {
  id: string
  taskId: string
  taskName: string
  project: string
  description: string
  amount: number | null
  secondaryTaskId: string
  secondaryTaskName: string
  note: string
}
export interface Payment {
  id: string
  type: 'bond' | 'settlement' | 'other'
  typePath: string[]
  project: string
  amount: number | null
  applicantId: string
  applicant: string
  entityId: string
  subject: string
  date: string
  updatedAt: string
  status: PaymentStatus
  departmentReviewerId: string
  financeReviewerId: string
  linkedTask: 'yes' | 'no' | ''
  feeLines: FeeLine[]
  ticketMode: string
  entrusted: 'yes' | 'no' | ''
  entrustedDept: string
  note: string
  accountId: string
  accountName: string
  accountCity: string
  accountBank: string
  accountNumber: string
  accountSubject: string
  receiptNote: string
  attachments: string[]
  invoiceFiles: string[]
  contractFiles: string[]
  history: { actor: string; time: string; action: string; note: string }[]
}
