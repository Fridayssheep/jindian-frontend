import type { OwnerDirectoryPage, OwnerDirectorySearch } from '../OwnerDirectoryTypes'

export type AccountSetDirectoryKind = 'CUSTOMER' | 'OWNER'
export type AccountSetBankAccountPartyKind = 'CUSTOMER' | 'AGENT' | 'OWNER'
export type AccountSetSection = 'BANK' | 'CUSTOMER' | 'OWNER' | 'AGENT' | 'BRAND_CUSTOMER' | 'PERSONAL_PAYEE'

export interface AccountSetManagementScope {
  departmentId: string | null
  departmentName: string
  contextKey?: string
  financeSubjectId: string | null
  financeSubjectName: string | null
  allowedActions?: readonly string[]
  financialDirectoriesAvailable?: boolean
}

export interface AccountSetBankAccountContext {
  directoryDepartmentId: string | null
  directoryDepartmentOptions?: AccountSetDirectoryScopeOption[]
  bankAccountScopes: AccountSetManagementScope[]
  registrationAvailable?: boolean
}

export interface AccountSetDirectoryScopeOption {
  departmentId: string
  departmentName: string
}

export interface AccountSetScopeResolution {
  scope: AccountSetManagementScope | null
  directoryOptions?: AccountSetDirectoryScopeOption[]
  error?: string
}

export interface AccountSetDirectoryEntry {
  id: string
  name: string
  code: string
  status: string
  version?: number
}

export interface AccountSetContact {
  id: string
  customerId: string
  name: string
  position: string
  phone: string
  email: string
  status?: string
  version?: number
}

export interface AccountSetBankAccountInput {
  departmentId: string
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute?: string | null
  accountHolder?: string | null
}

export interface AccountSetBankAccount extends Omit<AccountSetBankAccountInput, 'departmentId'> {
  accountReferenceId: string
  subjectId?: string
  departmentId: string | null
  status: string
  version?: number
  scopeName?: string | null
  allowedActions?: readonly string[]
}

export interface AccountSetBankAccountList {
  accounts: AccountSetBankAccount[]
  financeSubjectMapped?: boolean
  allowedActions?: readonly string[]
}

export interface AccountSetFinanceSubject {
  subjectId: string
  subjectCode: string
  subjectName: string
  subjectType: string
  status: string
  brandCompanyScope?: string | null
  version?: number
}

export interface AccountSetBrandCustomer {
  objectId: string
  name: string
}

export interface AccountSetManagementAdapter {
  /** Stable cache partition for this portal and its authenticated scope. */
  cacheKey: string
  /** Resolves the current scope or presents directory-only options from the authenticated session. */
  resolveScope(signal?: AbortSignal, directoryDepartmentId?: string): Promise<AccountSetScopeResolution>

  listDepartmentDirectoryEntries(kind: AccountSetDirectoryKind, scopeId: string, status: string, keyword: string): Promise<AccountSetDirectoryEntry[]>
  listDepartmentDirectoryContacts(kind: AccountSetDirectoryKind, scopeId: string, entryId: string): Promise<AccountSetContact[]>
  saveDepartmentDirectoryEntry(kind: AccountSetDirectoryKind, scopeId: string, name: string, entry: AccountSetDirectoryEntry | null): Promise<AccountSetDirectoryEntry>
  archiveDepartmentDirectoryEntry(kind: AccountSetDirectoryKind, scopeId: string, entry: AccountSetDirectoryEntry, reason: string): Promise<unknown>
  deleteDepartmentDirectoryEntry(kind: AccountSetDirectoryKind, scopeId: string, entry: AccountSetDirectoryEntry, reason: string): Promise<unknown>
  saveDepartmentDirectoryContact(kind: AccountSetDirectoryKind, scopeId: string, entryId: string, contact: AccountSetContact | null, form: Omit<AccountSetContact, 'id' | 'customerId'>): Promise<AccountSetContact>
  deleteDepartmentDirectoryContact(kind: AccountSetDirectoryKind, scopeId: string, contact: AccountSetContact, reason: string): Promise<unknown>

  getOwnerUnit(id: string): Promise<AccountSetDirectoryEntry>
  listOwnerUnits(search: OwnerDirectorySearch, scopeId: string): Promise<OwnerDirectoryPage>
  rememberOwner(id: string, scopeId: string): Promise<unknown>
  restoreOwner(entry: AccountSetDirectoryEntry): Promise<unknown>
  setOwnerContactStatus(contact: AccountSetContact, active: boolean): Promise<void>
  setInternalBrandCompanyContactStatus(contact: AccountSetContact, active: boolean): Promise<void>
  listInternalBrandCompanies(scopeId: string, status: string): Promise<AccountSetFinanceSubject[]>
  listInternalBrandCompanyContacts(subjectId: string, scopeId: string, status: string): Promise<AccountSetContact[]>
  saveInternalBrandCompanyContact(subjectId: string, departmentId: string, contact: AccountSetContact | null, form: Omit<AccountSetContact, 'id' | 'customerId'>): Promise<AccountSetContact>
  deleteInternalBrandCompanyContact(contact: AccountSetContact, departmentId: string, reason: string): Promise<void>

  listDepartmentBankAccounts(scopeId: string, status: string): Promise<AccountSetBankAccount[]>
  saveDepartmentBankAccount(form: AccountSetBankAccountInput, account: AccountSetBankAccount | null): Promise<AccountSetBankAccount>
  setDepartmentBankAccountStatus(account: AccountSetBankAccount, active: boolean): Promise<void>
  deleteDepartmentBankAccount(account: AccountSetBankAccount, reason: string): Promise<void>

  listPartyBankAccounts(kind: AccountSetBankAccountPartyKind, partyId: string, scopeId: string, status: string, signal?: AbortSignal): Promise<AccountSetBankAccountList>
  savePartyBankAccount(kind: AccountSetBankAccountPartyKind, partyId: string, form: AccountSetBankAccountInput, account: AccountSetBankAccount | null): Promise<AccountSetBankAccount>
  setPartyBankAccountStatus(kind: AccountSetBankAccountPartyKind, partyId: string, account: AccountSetBankAccount, active: boolean, departmentId: string): Promise<void>
  deletePartyBankAccount(kind: AccountSetBankAccountPartyKind, partyId: string, account: AccountSetBankAccount, reason: string, departmentId: string): Promise<void>

  listBrandCustomers(scopeId: string): Promise<AccountSetBrandCustomer[]>
  createBrandCustomer(scopeId: string, name: string): Promise<AccountSetBrandCustomer>
}

export interface AccountSetManagementFeature {
  key: AccountSetSection
  label: string
}
