import type { FinanceObligationDisplay } from '../../../shared/types/finance/FinancePartyDisplay'
import { requireObligationPage, requireObligationView } from '../../../shared/mappings/systemLedgerResponse'
import { requestInternalR4 } from './http/client'
import { getInternalTaskFinanceContext } from './finance/taskContext'
import { getTenderTaskDetail, requireTenderSection } from './task/tenderTasks'
export interface Obligation { id: string; subjectId: string; departmentId: string; counterpartyKind: string; counterpartyId: string; direction: string; amount: number; remainingAmount: number; state: string; writeOffReason: string | null; successorId: string | null; version: number }
export interface ObligationRelatedTask { taskId: string | null; taskName: string | null; projectName: string | null }
export interface ObligationRow extends Partial<FinanceObligationDisplay> { obligation: Obligation; taskId: string; taskName: string; projectName: string; subjectName: string; counterpartyName: string; counterpartyType: string | null; categoryType?: string | null; categoryCode?: string | null; subcategoryCode?: string | null; relatedEventIds?: string[]; relatedTasks?: ObligationRelatedTask[] }
export interface ObligationPage { items: ObligationRow[]; page: number; pageSize: number; total: number }
export interface ObligationView { page: ObligationPage; summary: ObligationSummary; subjects: ObligationSubjectOption[]; counterparties: ObligationCounterpartyOption[] }
export interface CounterpartyObligationSummary { counterpartyKind: string; counterpartyId: string; counterpartyName: string; counterpartyType: string | null; receivable: number; payable: number; openAmount: number; openReceivable: number; openPayable: number }
export interface ObligationSummary { total: number; receivable: number; payable: number; openAmount: number; settledAmount: number; openReceivable: number; openPayable: number; byCounterparty: CounterpartyObligationSummary[] }
export interface ObligationSubjectOption { subjectId: string; subjectName: string }
export interface ObligationCounterpartyOption { counterpartyKind: string; counterpartyId: string; counterpartyName: string; counterpartyType: string | null }
export interface TaskFlow { taskId: string; templateVersion: string | null; applicability: string; completionResult: string | null; reason: string | null; blocked: boolean; version: number; predecessors: Array<{taskId:string;taskName:string;reason:string}> }
export interface TaskQuota { limitAmount:number|null; assignedAmount:number; availableAmount:number|null; state:'WITHIN_LIMIT'|'OVER_LIMIT'|'MISSING'; message:string|null }
export interface TaskLedger { obligationDisplays?: Record<string, FinanceObligationDisplay>; taskVersion:number; attributedAmounts:Record<string,number>; taskId: string; obligations: Obligation[]; sources: Array<{sourceId:string;targetId:string;signedAmount:number;operationId:string}>; history: Array<{id:string;action:string;actorId:string;reason:string;occurredAt:string}>; dispositions: Array<{id:string;code:string;reason:string;state:string;version:number;targetId:string|null}>; requiredPendingAmount: number; optionalPendingAmount: number; allowedActions: string[]; closingSheets: Array<{id:string;payload:string;confirmedBy:string;confirmedAt:string}>; revocableObligationIds:string[] }
export interface Netting { versions: Record<string, number>; reason: string; requestKey: string; settlementTaskId?: string }
export interface NettingPreview { sources: Obligation[]; direction: string; netAmount: number }
const root='/finance/obligations'
export const getTaskFlow=(id:string)=>getTenderTaskDetail(id, ['flow']).then(detail => requireTenderSection(detail.flow))
export const prepareTaskOutcome=(id:string,body:{outcome:string;reason:string;version:number})=>requestInternalR4<void>(`/tender/cases/${encodeURIComponent(id)}/closure-requests`,'POST',{type:body.outcome==='STOPPED'?'STOP':body.outcome==='AWARDED'?'HANDOVER_AWARDED':'CLOSE_UNWON',expectedVersion:body.version,reason:body.reason},undefined,'void')
export const getTaskLedger = async (id: string): Promise<TaskLedger> => {
  const context = await getInternalTaskFinanceContext(id)
  if (!context.ledger) throw new Error('任务资金账本未返回，请刷新后重试。')
  return context.ledger
}
function obligationQuery(params: Record<string, string | number | undefined>, sections: string): string {
  const query = new URLSearchParams({ sections })
  for (const [key, value] of Object.entries(params)) if (value !== undefined && String(value).trim()) query.set(key, String(value))
  return `${root}?${query}`
}
export const searchObligations = (params: Record<string, string | number | undefined>) =>
  requestInternalR4<ObligationView>(obligationQuery(params, 'items')).then(view => requireObligationPage(view.page))
export const summarizeObligations = (params: Record<string, string | undefined>) =>
  requestInternalR4<ObligationView>(obligationQuery(params, 'summary')).then(view => view.summary)
export const searchObligationsView = (params: Record<string, string | number | undefined>) =>
  requestInternalR4<ObligationView>(obligationQuery(params, 'items,summary,options')).then(requireObligationView)
export const listObligations = async () => {
  const first = await searchObligations({ pageSize: 100 })
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / first.pageSize) - 1) },
    (_, index) => searchObligations({ page: index + 2, pageSize: first.pageSize })))
  return [first, ...rest].flatMap(page => page.items.map(row => ({ ...row.obligation, obligationNo: row.obligationNo, subjectDisplay: row.subjectDisplay, counterpartyDisplay: row.counterpartyDisplay, successorObligationNo: row.successorObligationNo })))
}
export const revokeObligation=(taskId:string,id:string,body:{reason:string;version:number;requestKey:string})=>requestInternalR4<void>(`${root}/${encodeURIComponent(id)}/revoke`,'POST',{...body,taskId},undefined,'void')
export const previewNetting=(body:Netting)=>requestInternalR4<NettingPreview>(`/finance/netting/preview`,'POST',body)
export const confirmNetting=(body:Netting)=>requestInternalR4<Obligation>(`/finance/netting/confirm`,'POST',body)

export const confirmBondApplicability=(id:string,body:{applicable:boolean;reason:string;version:number})=>requestInternalR4<void>(`/tender/tasks/${encodeURIComponent(id)}/finance-configuration-changes`,'POST',{type:'BOND_APPLICABILITY',expectedVersion:body.version,applicable:body.applicable,reason:body.reason},undefined,'void')
