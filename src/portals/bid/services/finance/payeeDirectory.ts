import { api, writeApi } from '../http/client'
import { withBusinessDepartmentHeader } from '../../../../shared/types/identityaccess/businessContext'
import type {
  FinancePayeeBankAccount,
  FinancePersonalPayee,
  FinancePersonalPayeeMaintenanceContext,
  FinancePersonalPayeeBankAccountInput,
  FinancePersonalPayeeInput,
  FinanceUnitCategory,
  FinanceUnitAccountContext,
} from '../../../../shared/types/finance/FinancePayee'

function payeeQuery(departmentId: string, extra: Record<string, string> = {}): string {
  return new URLSearchParams({ departmentId, ...extra }).toString()
}

export function getInternalFinancePersonalPayeeContext(departmentId: string): Promise<FinancePersonalPayeeMaintenanceContext> {
  return api(`/finance/payee-persons/context?${payeeQuery(departmentId)}`)
}

export function listInternalFinancePersonalPayees(departmentId: string, keyword = '', status = 'ACTIVE'): Promise<FinancePersonalPayee[]> {
  return api(`/finance/payee-persons?${payeeQuery(departmentId, { keyword, status })}`)
}

export function createInternalFinancePersonalPayee(departmentId: string, input: FinancePersonalPayeeInput): Promise<FinancePersonalPayee> {
  return writeApi('/finance/payee-persons', 'POST', { ...input, departmentId })
}

export function updateInternalFinancePersonalPayee(departmentId: string, payeeId: string, input: {
  displayName: string
  expectedVersion: number
}): Promise<FinancePersonalPayee> {
  return writeApi(`/finance/payee-persons/${encodeURIComponent(payeeId)}`, 'PUT', { ...input, departmentId })
}

export function setInternalFinancePersonalPayeeStatus(departmentId: string, payeeId: string, active: boolean, expectedVersion: number): Promise<void> {
  return writeApi(`/finance/payee-persons/${encodeURIComponent(payeeId)}/status`, 'PUT', { departmentId, active, expectedVersion })
}

export function listInternalFinancePersonalPayeeAccounts(departmentId: string, payeeId: string, status = 'ACTIVE'): Promise<FinancePayeeBankAccount[]> {
  return api(`/finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts?${payeeQuery(departmentId, { status })}`)
}

export function createInternalFinancePersonalPayeeAccount(departmentId: string, payeeId: string, input: FinancePersonalPayeeBankAccountInput): Promise<FinancePayeeBankAccount> {
  return writeApi(`/finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts`, 'POST', { ...input, departmentId, accountAttribute: 'PRIVATE_RESERVE' })
}

export function updateInternalFinancePersonalPayeeAccount(departmentId: string, payeeId: string, accountReferenceId: string, input: FinancePersonalPayeeBankAccountInput & { expectedVersion: number }): Promise<FinancePayeeBankAccount> {
  return writeApi(`/finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts/${encodeURIComponent(accountReferenceId)}`, 'PUT', { ...input, departmentId, accountAttribute: 'PRIVATE_RESERVE' })
}

export function setInternalFinancePersonalPayeeAccountStatus(departmentId: string, payeeId: string, accountReferenceId: string, active: boolean, expectedVersion: number): Promise<void> {
  return writeApi(`/finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts/${encodeURIComponent(accountReferenceId)}/status`, 'PUT', { departmentId, active, expectedVersion })
}

export function getInternalFinanceUnitPayeeContext(departmentId: string, counterpartyCategory: FinanceUnitCategory, counterpartyObjectId: string, signal?: AbortSignal): Promise<FinanceUnitAccountContext> {
  const query = payeeQuery(departmentId, { counterpartyCategory, counterpartyObjectId })
  return api(`/finance/recipient-accounts/context?${query}`, withBusinessDepartmentHeader({ signal }, departmentId))
}
