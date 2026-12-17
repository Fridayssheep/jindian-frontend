import { requestInternalR4 } from './http/client'
import { financeWorkflowWriteApi } from './http/financeWorkflow'
import { readInternalFinanceAudit } from './finance/audit'
import { getTenderCaseDetail, requireTenderSection } from './task/tenderTasks'
export interface ExpenseLine { description: string; amount: number }
export interface ExpenseDraft { caseId:string;subjectId:string;counterpartyKind?:string|null;counterpartyId?:string|null;lines:ExpenseLine[] }
export interface ExpenseClaim extends ExpenseDraft { id:string;taskId:string|null;applicantId:string;recipientPersonId?:string|null;recipientNameSnapshot?:string|null;paymentWorkflowRecordId?:string|null;paymentEventId?:string|null;state:string;amount:number;reason:string|null;version:number }
export interface ExpenseClaimView extends ExpenseClaim { allowedActions: string[] }
export interface CaseFlow {caseId:string;templateVersion:string|null;outcome:string|null;allowedActions:string[];sourceBondTypeCode?:string|null;effectiveBondTypeCode?:string|null;bondTypeVersion?:number;bondTypeChangeBlockers?:string[]}
export const getCaseFlow=(id:string)=>getTenderCaseDetail(id, ['flow']).then(detail => requireTenderSection(detail.flow))
export const changeCaseBondType=(id:string,body:{bondTypeCode:string;reason:string;expectedVersion:number})=>requestInternalR4<void>(`/tender/cases/${encodeURIComponent(id)}/finance-configuration-changes`,'POST',{type:'CHANGE_BOND_TYPE',...body},undefined,'void')
const root='/finance/expense-claims'
export const listExpenseClaims=(caseId:string)=>requestInternalR4<ExpenseClaimView[]>(`${root}?caseId=${encodeURIComponent(caseId)}`)
export const createExpenseReimbursementTask=(caseId:string,requestKey:string,taskName:string)=>requestInternalR4<{taskId:string}>(`/tender/cases/${encodeURIComponent(caseId)}/expense-tasks`,'POST',{requestKey,taskName})
export const updateExpenseClaim=(id:string,version:number,draft:ExpenseDraft,signal?:AbortSignal)=>financeWorkflowWriteApi<ExpenseClaim>(`${root}/${encodeURIComponent(id)}`,'PATCH',{version,draft},signal)
export const submitExpenseClaim=(id:string,version:number,signal?:AbortSignal)=>financeWorkflowWriteApi<ExpenseClaim>(`${root}/${encodeURIComponent(id)}/submit`,'POST',{version},signal)
export const withdrawExpenseClaim=(id:string,version:number,reason:string,signal?:AbortSignal)=>financeWorkflowWriteApi<ExpenseClaim>(`${root}/${encodeURIComponent(id)}/withdraw`,'POST',{version,reason},signal)

export const expenseClaimHistory=(id:string)=>readInternalFinanceAudit<{id:string;action:string;actorId:string;reason:string|null;claimVersion:number;occurredAt:string}>('EXPENSE', id, 'expense')

export const returnExpenseClaim=(id:string,version:number,reason:string,signal?:AbortSignal)=>financeWorkflowWriteApi<ExpenseClaim>(`${root}/${encodeURIComponent(id)}/return`,'POST',{version,reason},signal)
