import { requireSystemLedgerPage, requireSystemLedgerView, requireSystemLedgerOptions } from '../../../shared/mappings/systemLedgerResponse'
import { listInternalFinanceEventTypes, listInternalSystemLedgerOptions, readInternalSystemLedgerView, searchInternalSystemLedger, summarizeInternalFinanceWorkflows, type InternalFinanceEventSearch, type InternalFinanceWorkflowSummary, type InternalSystemLedgerOptions, type InternalSystemLedgerView } from './finance/ledger'
import { statusLabel } from '../../../shared/labels/statusCatalog'

/** Read confirmed facts directly. Obligations and cash allocations are separate resources. */
export async function readLedgerFromApi(params: InternalFinanceEventSearch) {
  const result = await searchInternalSystemLedger(params)
  requireSystemLedgerPage(result)
  return result
}

export async function readLedgerOptionsFromApi(ledgerKind?: string): Promise<InternalSystemLedgerOptions> {
  const result = await listInternalSystemLedgerOptions(ledgerKind)
  requireSystemLedgerOptions(result)
  return result
}

export async function readLedgerSummaryFromApi(params: InternalFinanceEventSearch): Promise<InternalFinanceWorkflowSummary> {
  const result = await summarizeInternalFinanceWorkflows(params)
  if (!result || ![result.paymentRequests, result.confirmedPayments, result.incomeRequests, result.confirmedIncome].every(value => Number.isFinite(Number(value)))) {
    throw new Error('系统流水汇总响应格式无效，请刷新后重试。')
  }
  return result
}

export async function readLedgerViewFromApi(params: InternalFinanceEventSearch): Promise<InternalSystemLedgerView> {
  const result = await readInternalSystemLedgerView(params)
  requireSystemLedgerView(result)
  return result
}

export async function readLedgerEventTypes() {
  const types = await listInternalFinanceEventTypes()
  if (!Array.isArray(types) || types.some(type => typeof type !== 'string' || !type.trim())) {
    throw new Error('系统流水事件类型响应格式无效，请刷新后重试。')
  }
  return [...new Set(types)].map(value => ({ value, label: statusLabel('finance.eventType', value, '其他财务事件') }))
}

export function ledgerEventLabel(code: string) {
  return statusLabel('finance.eventType', code, '其他财务事件')
}

export function ledgerDirectionLabel(code: string) {
  return statusLabel('finance.direction', code, '其他财务事实')
}
