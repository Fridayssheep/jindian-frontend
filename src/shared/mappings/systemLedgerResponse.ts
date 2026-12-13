import type { SystemLedgerPage, SystemLedgerView, SystemLedgerOptions, ObligationPage, ObligationView, SystemLedgerResponse, ObligationLedgerResponse, FinanceObligationDetail } from '../types/finance/SystemLedger'
const finiteAmount = (value: unknown): boolean => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number.isFinite(Number(value))

export function requireSystemLedgerPage(page: SystemLedgerPage | null | undefined): SystemLedgerPage {
  if (!page || !Array.isArray(page.items) || !Number.isInteger(page.total) || page.total < 0 || !Number.isInteger(page.page) || page.page < 1 || !Number.isInteger(page.pageSize) || page.pageSize < 1 || page.items.some(row => !row || typeof row.rowId !== 'string' || !['WORKFLOW', 'EVENT'].includes(row.rowKind) || !finiteAmount(row.requestedAmount ?? row.eventAmount))) throw new Error('系统流水响应格式无效，请刷新后重试。')
  return page
}
export function requireSystemLedgerOptions(options: SystemLedgerOptions | null | undefined): SystemLedgerOptions {
  const validOptions = (items: unknown): boolean => Array.isArray(items) && items.every(item => item && typeof item.code === 'string' && typeof item.label === 'string')
  if (!options || !validOptions(options.ledgerKinds) || !validOptions(options.statuses) || !options.statusesByLedgerKind || typeof options.statusesByLedgerKind !== 'object' || !Object.values(options.statusesByLedgerKind).every(validOptions)) throw new Error('系统流水筛选项暂时无法读取，请刷新后重试。')
  return options
}
export function requireSystemLedgerView(view: SystemLedgerResponse): SystemLedgerView {
  requireSystemLedgerPage(view?.page)
  if (!view.summary || ![view.summary.paymentRequests, view.summary.confirmedPayments, view.summary.incomeRequests, view.summary.confirmedIncome].every(finiteAmount)) throw new Error('系统流水汇总响应格式无效，请刷新后重试。')
  requireSystemLedgerOptions(view.options)
  return view as SystemLedgerView
}
export function requireObligationPage(page: ObligationPage | null | undefined): ObligationPage {
  if (!page || !Array.isArray(page.items) || !Number.isInteger(page.total) || page.total < 0 || !Number.isInteger(page.page) || page.page < 1 || !Number.isInteger(page.pageSize) || page.pageSize < 1 || page.items.some(row => !row?.obligation || typeof row.obligation.id !== 'string' || !finiteAmount(row.obligation.amount) || !finiteAmount(row.obligation.remainingAmount))) throw new Error('往来台账响应缺少记录区块，请刷新后重试。')
  return page
}
export function requireObligationView(view: ObligationLedgerResponse): ObligationView {
  requireObligationPage(view?.page)
  if (!view.summary || ![view.summary.total, view.summary.openReceivable, view.summary.openPayable].every(finiteAmount) || !Array.isArray(view.summary.byCounterparty) || view.summary.byCounterparty.some(row => !row || typeof row.counterpartyKind !== 'string' || typeof row.counterpartyId !== 'string' || ![row.receivable, row.payable, row.openAmount, row.openReceivable, row.openPayable].every(finiteAmount)) || !Array.isArray(view.counterparties) || !Array.isArray(view.subjects)) throw new Error('往来台账响应缺少汇总或筛选区块，请刷新后重试。')
  return view as ObligationView
}

export function requireObligationDetail(detail: FinanceObligationDetail): FinanceObligationDetail {
  if (!detail?.obligation || !Array.isArray(detail.taskIds) || detail.taskIds.some(id => typeof id !== 'string')
    || ![detail.history, detail.dispositions, detail.requests].every(rows => Array.isArray(rows) && rows.every(row => row && typeof row === 'object'))) throw new Error('往来详情响应资料不完整，请刷新后重试。')
  if (![detail.obligation.amount, detail.obligation.remainingAmount].every(finiteAmount)
    || detail.requests.some(row => ![row.requestedAmount, row.linkedAmount].every(finiteAmount))) throw new Error('往来详情金额资料不完整，请刷新后重试。')
  if (!detail.subjectDisplay || !detail.counterpartyDisplay
    || typeof detail.subjectDisplay.resolutionStatus !== 'string'
    || typeof detail.counterpartyDisplay.resolutionStatus !== 'string') throw new Error('往来详情缺少对象展示资料，请刷新后重试。')
  return detail
}
