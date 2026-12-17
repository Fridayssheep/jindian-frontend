import type { TenderBondAccount } from '../tender/entrustments'
import { listInternalFinanceAccounts } from './directory'
import type { FinanceObligationDisplay, FinanceWorkflowPartyDisplay } from '../../../../shared/types/finance/FinancePartyDisplay'

export interface InternalFinanceSubject {
  subjectId: string
  subjectCode: string
  subjectName: string
  subjectType: string
  status: string
  version?: number
}

export interface InternalFinanceWorkflow {
  executionRole?: 'OWN_PAYMENT' | 'DELEGATED_PAYMENT' | 'ENTRUSTED_PAYMENT' | 'OWN_RECEIPT'
  responsibilityMaterializeAt?: string
  id: string
  kind: string
  status: string
  subjectId: string
  subjectName: string
  departmentId: string
  typeCode: string
  invoiceMode: string | null
  sourceType: string | null
  sourceId: string | null
  projectId: string | null
  caseId: string | null
  taskId: string | null
  taskAssigneeAccountId: string | null
  applicantAccountId: string
  applicantName: string | null
  applicantAccountExists: boolean
  counterpartyName: string | null
  requestedAmount: number
  actualAmount: number | null
  details: Record<string, unknown>
  accountReferenceId: string | null
  accountName: string | null
  bankName: string | null
  maskedAccountNumber: string | null
  occurredAt: string | null
  createdAt?: string | null
  confirmedByAccountId: string | null
  version: number
  returnReason: string | null
  attachmentIds: string[]
  counterpartySubjectId: string | null
  /** 服务端按记录投影的能力集合；旧服务未返回时保持前端兼容行为。 */
  allowedActions?: string[] | null
  onBehalfOfAccountIdRequired?: boolean
  /** 经工作流记录权限校验后，从登记关系计划不可变快照投影。 */
  partyDisplay?: FinanceWorkflowPartyDisplay | null
  relationshipResponsibilities?: InternalFinanceRelationshipResponsibility[] | null
}

export interface InternalTaskFinanceState {
  taskId: string
  status: string
  completionEligible: boolean
  blockingReasons: string[]
  obligations: Array<Partial<FinanceObligationDisplay> & { id: string; direction: string; amount: number; remainingAmount: number; state: string; subjectId: string; counterpartyKind: string; counterpartyId: string; successorId: string | null; version: number }>
  netObligations: Array<Partial<FinanceObligationDisplay> & { id: string; direction: string; amount: number; remainingAmount: number; state: string; subjectId: string; counterpartyKind: string; counterpartyId: string; successorId: string | null; version: number }>
  sources: Array<{ sourceId: string; targetId: string; signedAmount: number; operationId: string }>
  remainingAmount: number
  version: number
  asOf: string
}

export interface InternalTaskFinanceContext {
  taskId: string
  sourceIdentity: { projectId: string; primaryTaskId: string; primaryTaskTypeCode: string; taskId: string; taskTypeCode: string; departmentId: string; primaryTaskVersion: number; taskVersion: number }
  records: InternalFinanceWorkflow[]
  events: InternalFinanceEvent[]
  boundPaymentEventId: string | null
  ledger?: import('../tenderSettlementApi').TaskLedger
}

export interface InternalFinanceRelationshipResponsibility extends Partial<FinanceObligationDisplay> {
  planLineId: string; responsibilityCode: string; participantRole: string; counterpartyKind: string; counterpartyId: string; financeSubjectId: string; counterpartyName: string; direction: string; amount: number; obligationId: string
  ruleCode: string | null; ruleVersion: number | null
  snapshotSourceCode?: string | null; relationshipInputVersion?: number | null; entrusted?: boolean | null
  principalReferenceId?: string | null
  trustorRole?: string | null; trustorSubjectId?: string | null; trustorName?: string | null
  trusteeRole?: string | null; trusteeSubjectId?: string | null; trusteeName?: string | null
  recipientRole?: string | null; recipientId?: string | null; recipientName?: string | null
  responsibilitySubjectId?: string | null; responsibilitySubjectName?: string | null
  cashBearing?: boolean | null; cashResponsibilityCode?: string | null
  cashSubjectId?: string | null; cashSubjectName?: string | null
  cashCounterpartySubjectId?: string | null; cashCounterpartyName?: string | null
}

export interface InternalFinanceEvent {
  eventId: string
  eventType: string
  direction: string
  subjectId: string
  subjectName: string
  counterpartySubjectId: string | null
  counterpartyName: string | null
  departmentId: string
  projectId: string | null
  caseId: string | null
  taskId: string | null
  amount: number
  occurredAt: string
  confirmedAt: string | null
  confirmedByAccountId: string | null
  version: number
  accountName?: string | null
  bankName?: string | null
  maskedAccountNumber?: string | null
  evidenceAttachmentIds?: string[]
  sourceType?: string
  sourceId?: string
  sourceVersion?: number | null
  bankTransactionStatus?: string
  bankTransactions?: Array<{ bankTransactionId: string; lineNo: number; amount: number; direction: string; accountReferenceId?: string | null; accountSource: 'OWN' | 'OTHER'; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; bankTransactionReference?: string | null; counterpartyName?: string | null; counterpartyMaskedAccountNumber?: string | null; otherAccountReason?: string | null; evidenceAttachmentIds: string[] }>
  relationshipResponsibilities?: InternalFinanceRelationshipResponsibility[]
}

export interface InternalFinanceBond {
  paymentEventId: string
  workflowRecordId: string
  caseId: string | null
  projectId: string | null
  subjectId: string
  subjectName: string
  departmentId: string
  bondTypeCode: string | null
  principalAmount: number
  tenderWrittenOffPrincipalAmount: number
  tenderOutstandingPrincipalAmount: number
  paidAt: string | null
  balanceVersion: number
  maskedAccountNumber: string | null
  returns: Array<{ returnEventId: string; workflowRecordId: string; principalAmount: number; interestAmount: number; occurredAt: string; recordKind: string }>
  counterpartySubjectId: string | null
  counterpartyName: string | null
  entrusted?: boolean | null
}

export interface InternalTaskBondContext {
  source: InternalFinanceBond | null
  receiptAccounts: Awaited<ReturnType<typeof listInternalFinanceAccounts>>
}

export interface InternalFinanceDepartment { departmentId: string; departmentCode: string; departmentName: string; status: string }

export interface InternalSettlementEventCandidate {
  eventId: string; eventType: string; sourceType: string; sourceId: string | null; caseId: string; taskId: string | null; taskName?: string | null
  subjectId: string; amount: number; confirmedAt: string; component: string | null; exclusionReason: string | null
  direction: string | null; counterpartySubjectId: string | null
}

export interface InternalTaskFinanceRelationshipContext {
  bondAccount?: TenderBondAccount | null
  verifiedBondPayeeAccount?: { accountReferenceId: string; accountVersion: number } | null
  taskId: string
  caseId: string
  taskType: string
  selectedRuleCode: string | null
  version: number
  options: Array<{ ruleCode: string; ruleVersion: number; businessTypeCode: string; routeCode: string; ruleSource: string; lines: Array<{ responsibilityCode: string; participantRole: string; direction: string; counterpartyKind: string; amountBasis: string; amountRatio: number | null }> }>
  participants: Array<{ role: string; counterpartyKind: string | null; counterpartyId: string | null; financeSubjectId: string | null; nameSnapshot: string; resolutionStatus: string; version: number }>
  blockingReasons: string[]
  bondTypeCode: string | null
  bondAmountCny: number | null
  bondEntrustmentStatus?: 'ENTRUSTED' | 'NOT_ENTRUSTED' | 'UNRECORDED' | 'CONFLICT' | string | null
}

export interface InternalSettlementObligationCandidate extends Partial<FinanceObligationDisplay> {
  obligationId: string; version: number; taskId: string; taskName: string; taskType: string; direction: string
  amount: number; remainingAmount: number; state: string; subjectId: string; departmentId: string
  counterpartyKind: string; counterpartyId: string; counterpartySubjectId: string | null
  component: string | null; exclusionReason: string | null
  /** 服务端计算的分量计入金额；历史快照未保存时不在客户端补算。 */
  componentAmount?: number | null
  costPayment?: { payerName: string | null; payeeName: string | null } | null
}

export interface InternalSettlementCandidateBasis { caseId: string; taskId: string; taskName?: string | null; events: InternalSettlementEventCandidate[]; obligations: InternalSettlementObligationCandidate[]; allowedActions: string[] }

export interface InternalSettlementSelection {
  taskId: string; eventIds: string[]; obligations: Array<{ obligationId: string; version: number }>
  formulaCode: string; serviceFee?: number | null; costAmount?: number | null; refundAmount?: number | null
}

export interface InternalSettlementWorkflowPreview {
  remark?: string | null
  previewId: string; caseId: string; taskId: string; subjectId: string; departmentId: string; formulaCode: string; formulaVersion: string
  sourceLines: InternalSettlementEventCandidate[]; obligationLines: InternalSettlementObligationCandidate[]
  commissionTotal: number; incomeTotal: number; costTotal: number; pendingSettlementAmount: number
  calculations: Record<string, { receivable: number; actualIncome: number; settlementAmount: number; netAmount: number; direction: string }>
  counterpartyKind: string | null; counterpartyId: string | null; counterpartySubjectId: string | null
}

export interface InternalSettlementWorkflowSnapshot {
  id: string; version: number; status: 'DRAFT' | 'SUBMITTED' | 'RETURNED' | 'CONFIRMED' | 'FINANCE_CONFIRMED' | string
  caseId: string; taskId: string; subjectId: string; departmentId: string; formulaCode: string; formulaVersion: string
  preview: InternalSettlementWorkflowPreview; confirmationOpinion: string | null; actorAccountId: string
  occurredAt: string; supersedesId: string | null; requestId: string; allowedActions: string[]
}

/** R3-C2 第一版：只表示可审计的计算预览/快照，不代表资金事实。 */
export interface InternalSettlementSourceLine {
  eventId: string
  eventType: string
  sourceType: string
  sourceId: string | null
  caseId: string
  taskId: string | null
  taskName?: string | null
  subjectId: string
  amount: number
  confirmedAt: string
  component: string | null
  exclusionReason: string | null
}
