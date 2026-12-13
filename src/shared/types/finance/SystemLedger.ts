import type { Ref } from 'vue'
import type { FinanceEventViewModel } from './FinanceModels'
import type { FinanceObligationDisplay } from './FinancePartyDisplay'

export interface SystemLedgerSearch {
  page?: number
  pageSize?: number
  ledgerKind?: string
  applicantKeyword?: string
  accountKeyword?: string
  receiptAccountKeyword?: string
  accountSelection?: string
  receiptAccountSelection?: string
  categoryType?: string
  categoryCode?: string
  subcategoryCode?: string
  eventId?: string
  sourceId?: string
  subjectId?: string
  departmentId?: string
  projectId?: string
  caseId?: string
  taskId?: string
  eventType?: string
  applicantAccountId?: string
  accountReferenceId?: string
  workflowStatus?: string
  applicationFrom?: string
  applicationTo?: string
  occurredFrom?: string
  occurredTo?: string
  projectName?: string
  taskName?: string
}

export interface SystemLedgerEventSummary {
  recordCount: number
  income: number
  outflow: number
  nonCash: number
}

export interface SystemLedgerEventPage<T = SystemLedgerEventDetail> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface SystemLedgerEventQueryView<T = SystemLedgerEventDetail> {
  page: SystemLedgerEventPage<T> | null
  summary: SystemLedgerEventSummary | null
}


export interface SystemLedgerSummary {
  paymentRequests: number
  confirmedPayments: number
  incomeRequests: number
  confirmedIncome: number
}

export interface SystemLedgerRow {
  rowId: string
  rowKind: 'WORKFLOW' | 'EVENT'
  ledgerKind: 'PAYMENT' | 'INCOME' | null
  workflowId: string | null
  eventId: string | null
  eventType: string | null
  applicationNumber: string | null
  sourceId: string | null
  applicationAt: string | null
  applicantAccountId: string | null
  workflowStatus: string | null
  workflowStatusLabel: string | null
  requestedAmount: number | null
  eventAmount: number | null
  subjectId: string
  subjectName: string
  projectId: string | null
  projectName: string | null
  caseId: string | null
  taskId: string | null
  taskName: string | null
  paymentAccountReferenceId: string | null
  paymentAccountName: string | null
  paymentBankName: string | null
  paymentMaskedAccountNumber: string | null
  receiptAccountName: string | null
  receiptBankName: string | null
  receiptMaskedAccountNumber: string | null
  receiptAccountReferenceId: string | null
  categoryType: string | null
  categoryCode: string | null
  subcategoryCode: string | null
  eventDirection: string | null
  eventStatus: string | null
  registeredPaymentAccount?: string
  registeredReceiptAccount?: string
  actualCashAccount?: string
  linkedEvents: Array<{
    eventId: string
    eventType: string
    eventAmount: number
    occurredAt: string
    eventDirection: string
    eventStatus: string
    accountReferenceId: string | null
    accountName: string | null
    bankName: string | null
    maskedAccountNumber: string | null
  }>
}

export interface SystemLedgerPage {
  items: SystemLedgerRow[]
  page: number
  pageSize: number
  total: number
}

export interface SystemLedgerView {
  page: SystemLedgerPage
  summary: SystemLedgerSummary
  options: SystemLedgerOptions
}

export interface SystemLedgerOption {
  code: string
  label: string
}

export interface SystemLedgerOptions {
  ledgerKinds: SystemLedgerOption[]
  statuses: SystemLedgerOption[]
  statusesByLedgerKind: Record<string, SystemLedgerOption[]>
  accounts?: string[]
  receiptAccounts?: string[]
}


export interface Obligation { id: string; subjectId: string; departmentId: string | null; counterpartyKind: string; counterpartyId: string; direction: string; amount: number; remainingAmount: number; state: string; writeOffReason: string | null; successorId: string | null; version: number; createdAt?: string }
export interface ObligationRelatedTask { taskId: string | null; taskName: string | null; projectName: string | null }
export interface ObligationRow extends Partial<FinanceObligationDisplay> { obligation: Obligation; taskId: string | null; taskName: string | null; projectName: string | null; subjectName: string; counterpartyName: string; counterpartyType: string | null; categoryType?: string | null; categoryCode?: string | null; subcategoryCode?: string | null; relatedEventIds?: string[]; relatedTasks?: ObligationRelatedTask[] }
export interface ObligationPage { items: ObligationRow[]; page: number; pageSize: number; total: number }
export interface ObligationView { page: ObligationPage; summary: ObligationSummary; subjects: ObligationSubjectOption[]; counterparties: ObligationCounterpartyOption[] }
export interface CounterpartyObligationSummary { counterpartyKind: string; counterpartyId: string; counterpartyName: string; counterpartyType: string | null; receivable: number; payable: number; openAmount: number; openReceivable: number; openPayable: number }
export interface ObligationSummary { total: number; receivable: number; payable: number; openAmount: number; settledAmount: number; openReceivable: number; openPayable: number; byCounterparty: CounterpartyObligationSummary[] }
export interface ObligationSubjectOption { subjectId: string; subjectName: string }
export interface ObligationCounterpartyOption { counterpartyKind: string; counterpartyId: string; counterpartyName: string; counterpartyType: string | null }

export interface FinanceObligation {
  id: string; subjectId: string; departmentId: string | null; counterpartyKind: string; counterpartyId: string;
  direction: 'INCOME'|'OUTFLOW'; amount: number; remainingAmount: number; state: string;
  writeOffReason?: string | null; successorId?: string | null; version: number; createdBy: string; createdAt: string
}

export interface FinanceObligationDetail extends FinanceObligationDisplay {
  obligation: FinanceObligation; taskIds: string[];
  history: Array<{ id:string; action:string; actorId:string; requestKey:string; payload:string; resultId:string; reason:string; occurredAt:string }>;
  dispositions: Array<{ id:string; taskId:string; code:string; reason:string; decidedBy:string; confirmedBy:string | null; state:string; targetId?:string|null; version:number }>;
  requests: Array<{ id:string; requestedAmount:number; linkedAmount:number; status:string; occurredAt?:string|null; version:number }>
}


export interface SystemLedgerEventDetail extends FinanceEventViewModel { subjectId?: string; taskId?: string | null }

export const emptySystemLedgerFilters = () => ({ ledgerKind: 'ALL', applicantKeyword: '', applicationDates: [] as string[], accountSelection: '', receiptAccountSelection: '', projectName: '', taskName: '', projectId: '', caseId: '', taskId: '', workflowStatus: '', categoryType: '', categoryCode: '', subcategoryCode: '' })
export const emptySystemObligationFilters = () => ({ obligationNo: '', subjectId: '', direction: '', state: '', projectName: '', counterpartySelection: '', categoryType: '', categoryCode: '', subcategoryCode: '', createdFrom: '', createdTo: '' })
export const createSystemLedgerState = () => ({ filters: emptySystemLedgerFilters(), applied: { ledgerKind: 'ALL' } as SystemLedgerSearch, page: 1, pageSize: 10, obligationFilters: emptySystemObligationFilters(), appliedObligationFilters: emptySystemObligationFilters(), obligationPage: 1, obligationPageSize: 10 })
export interface SystemLedgerDictionaryItem { id?: string; type: string; code: string; name: string; parentCode?: string | null; status: string; historical?: boolean }
export interface SystemLedgerQueryState { error: Readonly<Ref<unknown>>; isFetching: Readonly<Ref<boolean>>; refetch: (() => unknown) | Ref<() => unknown> }
export interface SystemLedgerDictionaries {
  query: SystemLedgerQueryState
  paymentCategories: SystemLedgerQueryState & { data: Readonly<Ref<SystemLedgerDictionaryItem[] | undefined>> }
  options: (type: string, parent?: string) => SystemLedgerDictionaryItem[]
  label: (type: string, value: string) => string
}
export interface SystemLedgerAdapter {
  readLedger: (params: SystemLedgerSearch) => Promise<SystemLedgerPage>
  readView: (params: SystemLedgerSearch) => Promise<SystemLedgerView>
  readOptions: (kind?: string) => Promise<SystemLedgerOptions>
  readObligations: (params: Record<string, string | number | undefined>) => Promise<ObligationPage>
  readObligationView: (params: Record<string, string | number | undefined>) => Promise<ObligationView>
  readEvent: (id: string) => Promise<SystemLedgerEventDetail>
  readEventTrace?: (id: string) => Promise<SystemLedgerEventTrace>
  openSource?: (row: SystemLedgerRow) => void
}
export interface SystemLedgerWorkspaceOptions {
  adapter: SystemLedgerAdapter
  workspace: ReturnType<typeof createSystemLedgerState>
  authorizationKey: Readonly<Ref<string>>
  enabled: Readonly<Ref<boolean>>
  cacheKey: string
  dictionaries: SystemLedgerDictionaries
  taskLabel: string
}

export type ObligationDetailSummary = {
  subjectName?: string | null
  counterpartyName?: string | null
  departmentName?: string | null
  projectName?: string | null
  taskName?: string | null
  relatedTasks?: Array<{ taskId: string | null; taskName: string | null; projectName: string | null }>
}

export interface ObligationDetailAdapter {
  readDetail: (id: string) => Promise<FinanceObligationDetail>
  readDirectory: (departmentId: string, actorIds: string[]) => Promise<{ departmentName: string; actorNames: Record<string, string> }>
  openTask: (taskId: string, isCurrent: () => boolean) => void | Promise<void>
  openRequest: (id: string) => void
  openSuccessor: (id: string) => void
}

export interface SystemLedgerEventTrace {
  allocations?: Array<{ allocationId: string; obligationId: string; obligationNo?: string | null; counterpartyName: string | null; amount: number; direction: string; createdAt: string }>
  history?: Array<{ auditEventId: string; eventType: string; actorAccountId?: string | null; occurredAt: string; detail?: string | null }>
  allocationError?: string
  historyError?: string
}

/** HTTP分区响应：未请求的区块由服务端返回null；适配器校验后才转为完整视图。 */
export interface SystemLedgerResponse { page: SystemLedgerPage | null; summary: SystemLedgerSummary | null; options: SystemLedgerOptions | null }
export interface ObligationLedgerResponse { page: ObligationPage | null; summary: ObligationSummary | null; subjects: ObligationSubjectOption[] | null; counterparties: ObligationCounterpartyOption[] | null }
