import type { InternalFinanceEvent } from './types'
import { api } from '../http/client'

export interface InternalFinanceEventSearch {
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

export interface InternalFinanceEventSummary {
  recordCount: number
  income: number
  outflow: number
  nonCash: number
}

export interface InternalFinanceEventPage<T = InternalFinanceEvent> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface InternalFinanceEventQueryView<T = InternalFinanceEvent> {
  page: InternalFinanceEventPage<T> | null
  summary: InternalFinanceEventSummary | null
}

export function requireFinanceEventSection<T>(value: T | null, message: string): T {
  if (value == null) throw new Error(message)
  return value
}

export interface InternalFinanceWorkflowSummary {
  paymentRequests: number
  confirmedPayments: number
  incomeRequests: number
  confirmedIncome: number
}

export interface InternalSystemLedgerRow {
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

export interface InternalSystemLedgerPage {
  items: InternalSystemLedgerRow[]
  page: number
  pageSize: number
  total: number
}

export interface InternalSystemLedgerView {
  page: InternalSystemLedgerPage
  summary: InternalFinanceWorkflowSummary
  options: InternalSystemLedgerOptions
}

export interface InternalSystemLedgerOption {
  code: string
  label: string
}

export interface InternalSystemLedgerOptions {
  ledgerKinds: InternalSystemLedgerOption[]
  statuses: InternalSystemLedgerOption[]
  statusesByLedgerKind: Record<string, InternalSystemLedgerOption[]>
  accounts?: string[]
  receiptAccounts?: string[]
}

export function listInternalFinanceEvents(): Promise<{ items: InternalFinanceEvent[]; page: number; pageSize: number; total: number }> {
  return searchInternalFinanceEvents({})
}

export function listInternalFinanceEventTypes(): Promise<string[]> {
  return api<{ eventTypes: string[] }>('/finance/reference-data?sections=eventTypes').then(result => result.eventTypes)
}

export function getInternalFinanceEvent(eventId: string): Promise<InternalFinanceEvent> {
  return api(`/finance/events/${encodeURIComponent(eventId)}`)
}

export function searchInternalFinanceEvents(params: InternalFinanceEventSearch): Promise<InternalFinanceEventPage> {
  const query = new URLSearchParams({ sections: 'items', page: String(params.page ?? 1), pageSize: String(params.pageSize ?? 100) })
  for (const key of ['ledgerKind', 'applicantKeyword', 'accountKeyword', 'receiptAccountKeyword', 'categoryType', 'categoryCode', 'subcategoryCode', 'eventId', 'sourceId', 'subjectId', 'departmentId', 'projectId', 'caseId', 'taskId', 'projectName', 'taskName', 'eventType', 'applicantAccountId', 'accountReferenceId', 'workflowStatus', 'applicationFrom', 'applicationTo', 'occurredFrom', 'occurredTo'] as const) {
    if (params[key]?.trim()) query.set(key, params[key]!.trim())
  }
  return api<InternalFinanceEventQueryView>(`/finance/events?${query}`).then(view => requireFinanceEventSection(view.page, '财务流水列表未返回，请刷新后重试。'))
}

export function summarizeInternalFinanceEvents(params: InternalFinanceEventSearch): Promise<InternalFinanceEventSummary> {
  const query = new URLSearchParams({ sections: 'summary' })
  for (const key of ['ledgerKind', 'applicantKeyword', 'accountKeyword', 'receiptAccountKeyword', 'categoryType', 'categoryCode', 'subcategoryCode', 'eventId', 'sourceId', 'subjectId', 'departmentId', 'projectId', 'caseId', 'taskId', 'projectName', 'taskName', 'eventType', 'applicantAccountId', 'accountReferenceId', 'workflowStatus', 'applicationFrom', 'applicationTo', 'occurredFrom', 'occurredTo'] as const) {
    if (params[key]?.trim()) query.set(key, params[key]!.trim())
  }
  return api<InternalFinanceEventQueryView>(`/finance/events?${query}`).then(view => requireFinanceEventSection(view.summary, '财务流水汇总未返回，请刷新后重试。'))
}

const systemLedgerFilterKeys = ['ledgerKind', 'projectId', 'caseId', 'taskId', 'projectName', 'taskName', 'applicantKeyword', 'accountKeyword', 'receiptAccountKeyword', 'accountSelection', 'receiptAccountSelection', 'categoryType', 'categoryCode', 'subcategoryCode', 'workflowStatus', 'applicationFrom', 'applicationTo'] as const

export function summarizeInternalFinanceWorkflows(params: InternalFinanceEventSearch): Promise<InternalFinanceWorkflowSummary> {
  const query = new URLSearchParams()
  for (const key of systemLedgerFilterKeys) {
    if (params[key]?.trim()) query.set(key, params[key]!.trim())
  }
  query.set('sections', 'summary')
  return api<InternalSystemLedgerView>(`/finance/system-ledger?${query}`).then(view => view.summary)
}

export function searchInternalSystemLedger(params: InternalFinanceEventSearch): Promise<InternalSystemLedgerPage> {
  const query = new URLSearchParams({ page: String(params.page ?? 1), pageSize: String(params.pageSize ?? 10) })
  for (const key of systemLedgerFilterKeys) {
    if (params[key]?.trim()) query.set(key, params[key]!.trim())
  }
  query.set('sections', 'items')
  return api<InternalSystemLedgerView>(`/finance/system-ledger?${query}`).then(view => view.page)
}

export function readInternalSystemLedgerView(params: InternalFinanceEventSearch): Promise<InternalSystemLedgerView> {
  const query = new URLSearchParams({ page: String(params.page ?? 1), pageSize: String(params.pageSize ?? 10) })
  for (const key of systemLedgerFilterKeys) {
    if (params[key]?.trim()) query.set(key, params[key]!.trim())
  }
  query.set('sections', 'items,summary,options')
  return api<InternalSystemLedgerView>(`/finance/system-ledger?${query}`)
}

export function listInternalSystemLedgerOptions(ledgerKind?: string): Promise<InternalSystemLedgerOptions> {
  const query = new URLSearchParams({ sections: 'options' })
  if (ledgerKind && ledgerKind !== 'ALL') query.set('ledgerKind', ledgerKind)
  return api<InternalSystemLedgerView>(`/finance/system-ledger?${query}`).then(view => view.options)
}
