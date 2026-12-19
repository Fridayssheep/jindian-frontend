import { brandRequest as requestInternal } from '../identityaccess/brandRequest'
import type {
  FinanceManualBankAccountInput,
  FinancePayeeBankAccount,
  FinancePersonalPayee,
  FinancePersonalPayeeMaintenanceContext,
  FinancePersonalPayeeBankAccountInput,
  FinancePersonalPayeeInput,
  FinanceUnitCategory,
  FinanceUnitAccountContext,
  FinanceUnitDirectoryAccountCategory,
} from '../../../../shared/types/finance/FinancePayee'

/** 品牌账簿不携带部门维度；当前选定品牌上下文由 brandRequest 的请求头确定。 */
export function getFinancePersonalPayeeContext(): Promise<FinancePersonalPayeeMaintenanceContext> {
  return requestInternal('finance/payee-persons/context')
}

export function listFinancePersonalPayees(keyword = '', status = 'ACTIVE'): Promise<FinancePersonalPayee[]> {
  const query = new URLSearchParams({ keyword, status })
  return requestInternal<FinancePersonalPayee[]>(`finance/payee-persons?${query}`)
}

export function createFinancePersonalPayee(input: FinancePersonalPayeeInput): Promise<FinancePersonalPayee> {
  return requestInternal<FinancePersonalPayee>('finance/payee-persons', { method: 'POST', body: JSON.stringify(input) })
}

export function updateFinancePersonalPayee(payeeId: string, input: { displayName: string; expectedVersion: number }): Promise<FinancePersonalPayee> {
  return requestInternal<FinancePersonalPayee>(`finance/payee-persons/${encodeURIComponent(payeeId)}`, { method: 'PUT', body: JSON.stringify(input) })
}

export function setFinancePersonalPayeeStatus(payeeId: string, active: boolean, expectedVersion: number): Promise<void> {
  return requestInternal<void>(`finance/payee-persons/${encodeURIComponent(payeeId)}/status`, {
    method: 'PUT', body: JSON.stringify({ active, expectedVersion }),
  })
}

export function listFinancePersonalPayeeAccounts(payeeId: string, status = 'ACTIVE'): Promise<FinancePayeeBankAccount[]> {
  return requestInternal<FinancePayeeBankAccount[]>(`finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts?${new URLSearchParams({ status })}`)
}

export function createFinancePersonalPayeeAccount(payeeId: string, input: FinancePersonalPayeeBankAccountInput): Promise<FinancePayeeBankAccount> {
  const payload = {
    accountName: input.accountName,
    bankName: input.bankName,
    accountNumber: input.accountNumber,
    accountAttribute: 'PRIVATE_RESERVE' as const,
  }
  return requestInternal<FinancePayeeBankAccount>(`finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts`, {
    method: 'POST', body: JSON.stringify(payload),
  })
}

export function updateFinancePersonalPayeeAccount(
  payeeId: string,
  accountReferenceId: string,
  input: FinancePersonalPayeeBankAccountInput & { expectedVersion: number },
): Promise<FinancePayeeBankAccount> {
  const payload = {
    accountName: input.accountName,
    bankName: input.bankName,
    accountNumber: input.accountNumber,
    accountAttribute: 'PRIVATE_RESERVE' as const,
    expectedVersion: input.expectedVersion,
  }
  return requestInternal<FinancePayeeBankAccount>(
    `finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts/${encodeURIComponent(accountReferenceId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
  )
}

export function setFinancePersonalPayeeAccountStatus(
  payeeId: string,
  accountReferenceId: string,
  active: boolean,
  expectedVersion: number,
): Promise<void> {
  return requestInternal<void>(
    `finance/payee-persons/${encodeURIComponent(payeeId)}/bank-accounts/${encodeURIComponent(accountReferenceId)}/status`,
    { method: 'PUT', body: JSON.stringify({ active, expectedVersion }) },
  )
}

export function getFinanceUnitAccountContext(counterpartyCategory: FinanceUnitCategory, counterpartyObjectId: string, signal?: AbortSignal): Promise<FinanceUnitAccountContext> {
  const query = new URLSearchParams({ counterpartyCategory, counterpartyObjectId })
  return requestInternal(`finance/recipient-accounts/context?${query}`, { signal })
}

export function createFinanceUnitPayeeAccount(departmentId: string, category: FinanceUnitDirectoryAccountCategory, objectId: string, input: FinanceManualBankAccountInput): Promise<FinancePayeeBankAccount> {
  return requestInternal(`finance/counterparty-bank-accounts/${category}/${encodeURIComponent(objectId)}`, {
    method: 'POST',
    body: JSON.stringify({ account: { departmentId, accountName: input.accountName, bankName: input.bankName, maskedAccountNumber: input.accountNumber, ...(category === 'OWNER' ? {} : { accountAttribute: 'GENERAL' }) } }),
  })
}
