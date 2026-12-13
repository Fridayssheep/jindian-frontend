import type { FinanceWorkflowPartyDisplay } from './FinancePartyDisplay'

export type FinanceExecutionRole = 'OWN_PAYMENT' | 'ENTRUSTED_PAYMENT' | 'DELEGATED_PAYMENT' | 'OWN_RECEIPT'
export type FinanceKind = 'INCOME' | 'PAYMENT'
export type FinanceResourceState = 'loading' | 'ready' | 'empty' | 'error' | 'readonly'

export interface FinanceLedgerColumnViewModel {
  key: string
  label: string
  width?: number | string
  minWidth?: number | string
  align?: 'left' | 'center' | 'right'
  fixed?: 'left' | 'right'
  showOverflowTooltip?: boolean
  action?: boolean
  actionLabel?: string
}

export interface FinanceLedgerSummaryCardViewModel {
  key: string
  label: string
  value: string | number
  /** 可选口径说明；为空时卡片只显示标签与数值。 */
  hint?: string
}

export interface FinanceRecordViewModel {
  projectId?: string | null
  id: string
  kind: FinanceKind
  status: string
  executionRole?: FinanceExecutionRole
  subjectName: string
  departmentName?: string | null
  amount: number
  occurredAt?: string | null
  counterpartyName?: string | null
  partyDisplay?: FinanceWorkflowPartyDisplay | null
  allowedActions: string[]
  version?: number
  typeCode?: string
  details?: Record<string, unknown>
  attachmentIds?: string[]
}

export interface FinanceEventViewModel {
  eventId: string
  eventType: string
  direction: string
  amount: number
  subjectName: string
  counterpartyName?: string | null
  accountName?: string | null
  bankName?: string | null
  maskedAccountNumber?: string | null
  occurredAt?: string | null
  confirmedAt?: string | null
  confirmedByAccountId?: string | null
  caseId?: string | null
  sourceId?: string | null
  evidenceAttachmentIds?: string[]
  bankTransactionStatus?: 'NOT_APPLICABLE' | 'TRACKED' | 'INCOMPLETE' | 'LEGACY_UNVERIFIED' | string
  bankTransactions?: FinanceBankTransactionViewModel[]
}

export interface FinanceBankTransactionViewModel {
  bankTransactionId: string
  lineNo: number
  amount: number
  direction: string
  accountReferenceId?: string | null
  accountSource: 'OWN' | 'OTHER'
  accountName: string
  bankName: string
  maskedAccountNumber: string
  occurredAt: string
  bankTransactionReference?: string | null
  counterpartyName?: string | null
  counterpartyMaskedAccountNumber?: string | null
  otherAccountReason?: string | null
  evidenceAttachmentIds: string[]
}

export interface FinancePageState<T> {
  state: FinanceResourceState
  rows: T[]
  error?: string
}

export interface FinanceListFilterState {
  keyword: string
  statusFilter: string
  appliedKeyword: string
  appliedStatus: string
}

export type FinanceRowAction = 'view' | 'edit' | 'submit' | 'approve' | 'return' | 'attachment' | 'invoice-review' | 'confirm' | 'external-complete'
export interface FinanceListAction {
  action: FinanceRowAction
  label: string
  source?: 'department-review' | 'invoice-review' | 'income-confirm' | 'payment-return'
  tone?: 'primary' | 'warning'
  /**
   * 列表动作统一为同尺寸描边按钮：查看/修改为白底灰边，办理动作为浅色底，
   * 退回等警示操作保留语义色；由 TableRowActions 统一渲染。
   */
  emphasis?: 'primary' | 'negative' | 'outline' | 'secondary' | 'default'
}
