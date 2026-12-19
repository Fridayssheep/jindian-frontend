import { ownerBankAccountFields } from '../../../../shared/mappings/financeBankAccount'
import { brandRequest } from '../identityaccess/brandRequest'
import type { AccountSetBankAccount, AccountSetBankAccountInput, AccountSetBankAccountList } from '../../../../shared/types/finance/AccountSetManagementTypes'

const cards = (ownerId: string) => `finance/counterparty-bank-accounts/OWNER/${encodeURIComponent(ownerId)}`

export function listOwnerCards(ownerId: string, status: string): Promise<AccountSetBankAccountList> {
  return brandRequest(`${cards(ownerId)}?status=${encodeURIComponent(status)}`)
}

export function saveOwnerCard(ownerId: string, form: AccountSetBankAccountInput, account: AccountSetBankAccount | null): Promise<AccountSetBankAccount> {
  const fields = ownerBankAccountFields(form)
  const body = { account: fields, ...(account ? { expectedVersion: account.version } : {}) }
  return account
    ? brandRequest(`${cards(ownerId)}/${encodeURIComponent(account.accountReferenceId)}`, { method: 'PUT', body: JSON.stringify(body) })
    : brandRequest(cards(ownerId), { method: 'POST', body: JSON.stringify(body) })
}

export function setOwnerCardStatus(ownerId: string, account: AccountSetBankAccount, active: boolean): Promise<void> {
  return brandRequest(`${cards(ownerId)}/${encodeURIComponent(account.accountReferenceId)}/status`, { method: 'PUT', body: JSON.stringify({ expectedVersion: account.version, active }) })
}

export function deleteOwnerCard(ownerId: string, account: AccountSetBankAccount, reason: string): Promise<void> {
  return brandRequest(`${cards(ownerId)}/${encodeURIComponent(account.accountReferenceId)}/delete`, { method: 'POST', body: JSON.stringify({ expectedVersion: account.version, reason }) })
}
