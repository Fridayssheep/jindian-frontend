import { financeError } from '../financeApi'
import { readBrandFinanceAudit } from './audit'
import { brandRequest } from '../identityaccess/brandRequest'
import type { SystemLedgerEventTrace, SystemLedgerAdapter, SystemLedgerSearch, SystemLedgerResponse, SystemLedgerEventDetail, ObligationLedgerResponse, FinanceObligationDetail, SystemLedgerDictionaryItem } from '../../../../shared/types/finance/SystemLedger'
import { requireSystemLedgerPage, requireSystemLedgerView, requireSystemLedgerOptions, requireObligationPage, requireObligationView } from '../../../../shared/mappings/systemLedgerResponse'
function query(path: string, sections: string, params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams({ sections })
  for (const [key, value] of Object.entries(params)) if (value !== undefined && String(value).trim()) search.set(key, String(value).trim())
  return `${path}?${search}`
}
const ledger = (params: SystemLedgerSearch, sections: string) => brandRequest<SystemLedgerResponse>(query('finance/system-ledger', sections, { ...params, page: params.page ?? 1, pageSize: params.pageSize ?? 10 }))
export const brandSystemLedgerAdapter: SystemLedgerAdapter = {
  readLedger: async params => requireSystemLedgerPage((await ledger(params, 'items')).page),
  readView: async params => requireSystemLedgerView(await ledger(params, 'items,summary,options')),
  readOptions: async kind => requireSystemLedgerOptions((await ledger(kind && kind !== 'ALL' ? { ledgerKind: kind } : {}, 'options')).options),
  readObligations: async params => requireObligationPage((await brandRequest<ObligationLedgerResponse>(query('finance/obligations', 'items', params))).page),
  readObligationView: async params => requireObligationView(await brandRequest<ObligationLedgerResponse>(query('finance/obligations', 'items,summary,options', params))),
  readEventTrace: async id => {
    const [allocations, history] = await Promise.allSettled([readEventAllocations(id), readBrandFinanceAudit<NonNullable<SystemLedgerEventTrace['history']>[number]>('EVENT', id, 'event')])
    return { allocations: allocations.status === 'fulfilled' ? allocations.value : undefined, history: history.status === 'fulfilled' ? history.value : undefined, allocationError: allocations.status === 'rejected' ? financeError(allocations.reason) : '', historyError: history.status === 'rejected' ? financeError(history.reason) : '' }
  },
  readEvent: id => brandRequest<SystemLedgerEventDetail>(`finance/events/${encodeURIComponent(id)}`),
}
export const readBrandObligationDetail = (id: string) => brandRequest<FinanceObligationDetail>(`finance/obligations/${encodeURIComponent(id)}`)
export async function readBrandLedgerDictionaries() {
  const result = await brandRequest<{ dictionaries: SystemLedgerDictionaryItem[]; paymentRequestCategories: SystemLedgerDictionaryItem[] }>('finance/reference-data?sections=dictionaries,paymentRequestCategories')
  if (!Array.isArray(result.dictionaries) || !Array.isArray(result.paymentRequestCategories)) throw new Error('财务分类字典暂时无法读取，请刷新后重试。')
  return result
}

async function readEventAllocations(id: string): Promise<NonNullable<SystemLedgerEventTrace['allocations']>> {
  const event = await brandRequest<{ allocations?: SystemLedgerEventTrace['allocations'] }>(`finance/events/${encodeURIComponent(id)}?include=allocations`)
  if (!Array.isArray(event.allocations)) throw new Error('财务流水响应缺少往来分配区块，请刷新后重试。')
  return event.allocations
}
