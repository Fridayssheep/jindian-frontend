import { ownerBankAccountFields } from '../../../../shared/mappings/financeBankAccount'
import type { AccountSetBankAccountContext } from '../../../../shared/types/finance/AccountSetManagementTypes'
import { withBusinessDepartmentHeader } from '../../../../shared/types/identityaccess/businessContext'
import type { InternalFinanceDepartment, InternalFinanceSubject } from './types'
import type { InternalDirectoryKind } from '../foundation/directories'
import { api } from '../http/client'
import { getTenderCaseDetail, requireTenderSection } from '../task/tenderTasks'
import { financeWorkflowWriteApi } from '../http/financeWorkflow'

export interface InternalDepartmentBankAccount {
  accountReferenceId: string
  subjectId: string
  departmentId: string
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute?: string | null
  accountHolder?: string | null
  status: 'ACTIVE' | 'INACTIVE' | string
  version: number
  allowedActions?: readonly string[]
}

export interface InternalDepartmentBankAccountInput {
  departmentId: string
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute?: string | null
  accountHolder?: string | null
}

export type InternalBankAccountPartyKind = 'CUSTOMER' | 'AGENT' | 'OWNER'

export interface InternalPartyBankAccountDirectory {
  partyKind: InternalBankAccountPartyKind
  partyId: string
  financeSubjectId: string
  financeSubjectMapped: boolean
  accounts: InternalDepartmentBankAccount[]
  departmentId: string | null
  allowedActions?: readonly string[]
}

export const directoryPath = (kind: InternalDirectoryKind) => kind === 'CUSTOMER'
  ? '/foundation-data/customers'
  : `/foundation-data/party-directories/${kind}`

/** 账套维护按当前选中业务目标读取范围；不能从登录角色的第一条部门推断。 */
export async function getInternalDepartmentMaintenanceContext(departmentId?: string, signal?: AbortSignal): Promise<AccountSetBankAccountContext> {
  const context = await api<AccountSetBankAccountContext>('/finance/context?include=bankAccountScopes',
    departmentId ? withBusinessDepartmentHeader({ signal }, departmentId) : { signal })
  if (!context.bankAccountScopes) throw new Error('财务上下文未返回账户维护范围，请刷新后重试。')
  return context
}

export function listDepartmentBankAccounts(departmentId: string, status: string): Promise<InternalDepartmentBankAccount[]> {
  const query = new URLSearchParams({ departmentId, status })
  return api(`/finance/bank-accounts?${query.toString()}`)
}

export function saveDepartmentBankAccount(input: InternalDepartmentBankAccountInput, account: InternalDepartmentBankAccount | null): Promise<InternalDepartmentBankAccount> {
  const path = account ? `/finance/bank-accounts/${encodeURIComponent(account.accountReferenceId)}` : '/finance/bank-accounts'
  return financeWorkflowWriteApi(path, account ? 'PUT' : 'POST',
    account ? { account: input, expectedVersion: account.version } : input, undefined, input.departmentId)
}

export function setDepartmentBankAccountStatus(account: InternalDepartmentBankAccount, active: boolean): Promise<void> {
  return financeWorkflowWriteApi(`/finance/bank-accounts/${encodeURIComponent(account.accountReferenceId)}/status`, 'PUT', {
    departmentId: account.departmentId, active, expectedVersion: account.version,
  })
}

export function deleteDepartmentBankAccount(account: InternalDepartmentBankAccount, reason: string): Promise<void> {
  return financeWorkflowWriteApi(`/finance/bank-accounts/${encodeURIComponent(account.accountReferenceId)}/delete`, 'POST', {
    departmentId: account.departmentId, expectedVersion: account.version, reason,
  })
}

function partyBankAccountPath(kind: InternalBankAccountPartyKind, partyId: string): string {
  return `/finance/counterparty-bank-accounts/${kind}/${encodeURIComponent(partyId)}`
}

export function listPartyBankAccounts(kind: InternalBankAccountPartyKind, partyId: string, departmentId: string, status: string, signal?: AbortSignal): Promise<InternalPartyBankAccountDirectory> {
  const query = new URLSearchParams({ departmentId, status })
  return api(`${partyBankAccountPath(kind, partyId)}?${query.toString()}`, departmentId ? withBusinessDepartmentHeader({ signal }, departmentId) : { signal })
}

export function savePartyBankAccount(kind: InternalBankAccountPartyKind, partyId: string, input: InternalDepartmentBankAccountInput, account: InternalDepartmentBankAccount | null): Promise<InternalDepartmentBankAccount> {
  const path = partyBankAccountPath(kind, partyId)
  const fields = kind === 'OWNER' ? { ...ownerBankAccountFields(input), departmentId: input.departmentId } : input
  return financeWorkflowWriteApi(account ? `${path}/${encodeURIComponent(account.accountReferenceId)}` : path, account ? 'PUT' : 'POST',
    account ? { account: fields, expectedVersion: account.version } : { account: fields }, undefined, input.departmentId)
}

export function setPartyBankAccountStatus(kind: InternalBankAccountPartyKind, partyId: string, account: InternalDepartmentBankAccount, active: boolean, departmentId?: string): Promise<void> {
  return financeWorkflowWriteApi(`${partyBankAccountPath(kind, partyId)}/${encodeURIComponent(account.accountReferenceId)}/status`, 'PUT', {
    departmentId: account.departmentId, active, expectedVersion: account.version,
  }, undefined, departmentId)
}

export function deletePartyBankAccount(kind: InternalBankAccountPartyKind, partyId: string, account: InternalDepartmentBankAccount, reason: string, departmentId?: string): Promise<void> {
  return financeWorkflowWriteApi(`${partyBankAccountPath(kind, partyId)}/${encodeURIComponent(account.accountReferenceId)}/delete`, 'POST', {
    departmentId: account.departmentId, expectedVersion: account.version, reason,
  }, undefined, departmentId)
}

export interface InternalFinanceContext {
  subjectId: string | null
  subjectName: string | null
  departmentId: string | null
  departmentName: string | null
  registrationAvailable: boolean
  capabilities?: string[]
  allowedActions?: string[]
}

export function getInternalIncomeContext(departmentId: string, signal?: AbortSignal): Promise<InternalFinanceContext> {
  return api('/finance/context', withBusinessDepartmentHeader({ signal }, departmentId))
}

export function listInternalFinanceSubjects(): Promise<InternalFinanceSubject[]> {
  return api('/finance/subjects')
}

/** Business subject metadata; bank accounts and financial actions remain independently authorized. */
export function listInternalSubjects(subjectType?: string): Promise<InternalFinanceSubject[]> {
  return api(`/subjects${subjectType ? `?subjectType=${encodeURIComponent(subjectType)}` : ''}`)
}

export type FinanceCounterpartyOption={category:'AGENT'|'CUSTOMER'|'OWNER'|'DEPARTMENT';objectId:string;subjectId:string;name:string;departmentId:string|null;departmentName:string|null;mapped:boolean}

export function listFinanceCounterpartyOptions(category: FinanceCounterpartyOption['category'], departmentId: string, signal?: AbortSignal): Promise<FinanceCounterpartyOption[]> {
  return api(`/finance/counterparty-options?category=${category}&departmentId=${encodeURIComponent(departmentId)}`,
    departmentId ? withBusinessDepartmentHeader({ signal }, departmentId) : { signal })
}

export type InternalCaseFinanceParticipant={role:string;counterpartyKind:string|null;counterpartyId:string|null;financeSubjectId:string|null;nameSnapshot:string;resolutionStatus:string;version:number}

export async function listInternalCaseFinanceParticipants(caseId:string):Promise<InternalCaseFinanceParticipant[]>{return requireTenderSection((await getTenderCaseDetail(caseId, ['financeParticipants'])).financeParticipants)}

export function listInternalConfirmationAccounts(kind: 'INCOME'|'PAYMENT', id: string): ReturnType<typeof listInternalFinanceAccounts> {
  const segment = kind === 'PAYMENT' ? 'payment-requests' : 'income-records'
  return api(`/finance/${segment}/${encodeURIComponent(id)}/confirmation-bank-accounts`)
}

export function listInternalFinanceCapabilities(): Promise<string[]> { return api<{ capabilities: string[] }>('/finance/reference-data?sections=capabilities').then(result => result.capabilities) }

export function listInternalFinanceCounterparties(): Promise<InternalFinanceSubject[]> { return api('/finance/subjects/counterparties') }

export function listInternalFinanceDepartments(subjectId: string): Promise<InternalFinanceDepartment[]> { return api(`/finance/subjects/${encodeURIComponent(subjectId)}/departments`) }

export function listInternalFinanceAccounts(subjectId: string, departmentId?: string, signal?: AbortSignal): Promise<Array<{ accountReferenceId: string; subjectId: string; departmentId: string; accountShortName: string | null; accountAttribute: string | null; accountHolder?: string | null; accountName: string; bankName: string; maskedAccountNumber: string; paymentTypes: string[]; paymentAuditorAccountId: string | null; accountAdminAccountId: string | null; status: string }>> {
  const query = departmentId ? `?departmentId=${encodeURIComponent(departmentId)}` : ''
  return api(`/finance/subjects/${encodeURIComponent(subjectId)}/accounts${query}`, {
    ...(departmentId ? withBusinessDepartmentHeader({ signal }, departmentId) : { signal }),
    method: 'GET',
  })
}

export interface FinanceDictionaryItem {
  incomeTaskRequired?: boolean; unlinkedIncomeAllowed?: boolean;
  type: string; code: string; name: string; status: string; sortOrder: number
  parentCode: string | null; legacyValue: string | null; historical: boolean; version: number
  secondaryRequired?: boolean
}

export function listFinanceDictionaries(businessScope: 'TASK' | 'DEPARTMENT' = 'TASK'): Promise<FinanceDictionaryItem[]> { const scope = businessScope === 'TASK' ? '' : '&businessScope=DEPARTMENT'; return api<{ dictionaries: FinanceDictionaryItem[] }>(`/finance/reference-data?sections=dictionaries${scope}`).then(result => result.dictionaries) }

export function listPaymentRequestCategories(businessScope: 'TASK' | 'DEPARTMENT' = 'TASK'): Promise<FinanceDictionaryItem[]> { const scope = businessScope === 'TASK' ? '' : '&businessScope=DEPARTMENT'; return api<{ paymentRequestCategories: FinanceDictionaryItem[] }>(`/finance/reference-data?sections=paymentRequestCategories${scope}`).then(result => result.paymentRequestCategories) }
