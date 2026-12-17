import type {
  AccountSetBankAccount,
  AccountSetContact,
  AccountSetDirectoryEntry,
  AccountSetManagementAdapter,
} from '../../../shared/types/finance/AccountSetManagementTypes'
import { archiveDepartmentDirectoryEntry, deleteDepartmentDirectoryContact, deleteDepartmentDirectoryEntry, listDepartmentDirectoryContacts, listDepartmentDirectoryEntries, saveDepartmentDirectoryContact, saveDepartmentDirectoryEntry, type InternalCustomerContact, type InternalDepartmentCustomer } from './foundation/directories'
import { deleteDepartmentBankAccount, deletePartyBankAccount, getInternalDepartmentMaintenanceContext, listDepartmentBankAccounts, listPartyBankAccounts, saveDepartmentBankAccount, savePartyBankAccount, setPartyBankAccountStatus, setDepartmentBankAccountStatus, type InternalDepartmentBankAccount } from './finance/directory'
import { useBidBusinessContextStore } from '../stores/businessContext'

import * as owners from './foundation/owners'
import * as brands from './finance/brandDirectory'

async function unavailable<T>(): Promise<T> {
  throw new Error('当前门户未启用该维护目录')
}

function toInternalContact(contact: AccountSetContact | null): InternalCustomerContact | null {
  if (!contact) return null
  return {
    id: contact.id,
    customerId: contact.customerId,
    name: contact.name,
    position: contact.position,
    phone: contact.phone,
    email: contact.email,
    status: contact.status || 'ACTIVE',
    version: contact.version || 0,
  }
}

function fromInternalContact(contact: InternalCustomerContact): AccountSetContact {
  return {
    id: contact.id,
    customerId: contact.customerId,
    name: contact.name,
    position: contact.position || '',
    phone: contact.phone || '',
    email: contact.email || '',
    status: contact.status,
    version: contact.version,
  }
}

function toInternalAccount(account: AccountSetBankAccount, fallbackDepartmentId = ''): InternalDepartmentBankAccount {
  return {
    accountReferenceId: account.accountReferenceId,
    subjectId: account.subjectId || '',
    departmentId: account.departmentId || fallbackDepartmentId,
    accountName: account.accountName,
    bankName: account.bankName,
    maskedAccountNumber: account.maskedAccountNumber,
    accountAttribute: account.accountAttribute,
    accountHolder: account.accountHolder,
    status: account.status,
    version: account.version || 0,
  }
}

function toInternalEntry(entry: AccountSetDirectoryEntry | null): InternalDepartmentCustomer | null {
  if (!entry) return null
  return { ...entry, version: entry.version || 0, departmentId: null, departmentName: null }
}

export const bidAccountSetManagementAdapter: AccountSetManagementAdapter = {
  cacheKey: 'bid',
  async resolveScope(signal, directoryDepartmentId) {
    const selectedDepartmentId = useBidBusinessContextStore().selectedDepartmentId
    const requestedDepartmentId = directoryDepartmentId || selectedDepartmentId
    const context = await getInternalDepartmentMaintenanceContext(requestedDepartmentId, signal)
    const targetDepartmentId = context.directoryDepartmentId
    if (!requestedDepartmentId && !targetDepartmentId && context.registrationAvailable === false) {
      const directoryOptions = context.directoryDepartmentOptions ?? context.bankAccountScopes.flatMap(({ departmentId, departmentName }) =>
        departmentId ? [{ departmentId, departmentName }] : [])
      if (directoryOptions.length > 1) return { scope: null, directoryOptions }
    }
    if (!targetDepartmentId || requestedDepartmentId && requestedDepartmentId !== targetDepartmentId) {
      return { scope: null, error: '当前请求尚未取得有效的投标账套目录范围。' }
    }
    const scope = context.bankAccountScopes.find(row => row.departmentId === targetDepartmentId)
    if (!scope) return { scope: null, error: '当前投标办理部门尚未配置核算主体，请联系管理员。' }
    const alternatives = context.directoryDepartmentOptions
    const directoryOptions = !directoryDepartmentId && alternatives?.length
      ? [{ departmentId: targetDepartmentId, departmentName: scope.departmentName }, ...alternatives]
      : undefined
    return { scope: { ...scope, financialDirectoriesAvailable: context.registrationAvailable === true }, directoryOptions }
  },
  listDepartmentDirectoryEntries,
  async listDepartmentDirectoryContacts(kind, scopeId, entryId) {
    return kind === 'OWNER' ? owners.listOwnerContacts(entryId) : (await listDepartmentDirectoryContacts(kind, scopeId, entryId)).map(fromInternalContact)
  },
  async saveDepartmentDirectoryEntry(kind, scopeId, name, entry) {
    return kind === 'OWNER' ? owners.saveOwnerUnit({ departmentId: scopeId }, name, entry) : saveDepartmentDirectoryEntry(kind, scopeId, name, toInternalEntry(entry))
  },
  archiveDepartmentDirectoryEntry: (kind, scope, entry, reason) => kind === 'OWNER' ? owners.changeOwnerUnit(entry, 'archive', reason) : archiveDepartmentDirectoryEntry(kind, scope, toInternalEntry(entry)!, reason),
  deleteDepartmentDirectoryEntry: (kind, scope, entry, reason) => kind === 'OWNER' ? owners.changeOwnerUnit(entry, 'delete', reason) : deleteDepartmentDirectoryEntry(kind, scope, toInternalEntry(entry)!, reason),
  async saveDepartmentDirectoryContact(kind, scopeId, entryId, contact, form) {
    if (kind === 'OWNER') return owners.saveOwnerContact(entryId, contact, form)
    const saved = await saveDepartmentDirectoryContact(kind, scopeId, entryId, toInternalContact(contact), form)
    return fromInternalContact(saved)
  },
  async deleteDepartmentDirectoryContact(kind, scopeId, contact, reason) {
    if (kind === 'OWNER') return owners.deleteOwnerContact(contact, reason)
    await deleteDepartmentDirectoryContact(kind, scopeId, toInternalContact(contact)!, reason)
  },
  getOwnerUnit: owners.getOwnerUnit,
  listOwnerUnits: (search, scopeId) => owners.listOwnerUnits(search, { departmentId: scopeId }),
  rememberOwner: (id, scopeId) => owners.rememberOwner(id, { departmentId: scopeId }),
  restoreOwner: entry => owners.changeOwnerUnit(entry, 'restore', '恢复公共业主'),
  setOwnerContactStatus: owners.setOwnerContactStatus,
  setInternalBrandCompanyContactStatus: brands.setInternalBrandCompanyContactStatus,
  listInternalBrandCompanies: brands.listInternalBrandCompanies,
  listInternalBrandCompanyContacts: brands.listInternalBrandCompanyContacts,
  saveInternalBrandCompanyContact: brands.saveInternalBrandCompanyContact,
  deleteInternalBrandCompanyContact: brands.deleteInternalBrandCompanyContact,
  listDepartmentBankAccounts,
  async saveDepartmentBankAccount(form, account) {
    return saveDepartmentBankAccount(form, account ? toInternalAccount(account, form.departmentId) : null)
  },
  setDepartmentBankAccountStatus: (account, active) => setDepartmentBankAccountStatus(toInternalAccount(account), active),
  deleteDepartmentBankAccount: (account, reason) => deleteDepartmentBankAccount(toInternalAccount(account), reason),
  listPartyBankAccounts,
  async savePartyBankAccount(kind, partyId, form, account) {
    if (kind === 'AGENT') return brands.saveBrandCard(partyId, form, account)
    return savePartyBankAccount(kind, partyId, form, account ? toInternalAccount(account, form.departmentId) : null)
  },
  setPartyBankAccountStatus: (kind, partyId, account, active, departmentId) => kind === 'AGENT'
    ? brands.setBrandCardStatus(partyId, account, active, departmentId)
    : setPartyBankAccountStatus(kind, partyId, toInternalAccount(account, departmentId), active, departmentId),
  deletePartyBankAccount: (kind, partyId, account, reason, departmentId) => kind === 'AGENT'
    ? brands.deleteBrandCard(partyId, account, reason, departmentId)
    : deletePartyBankAccount(kind, partyId, toInternalAccount(account, departmentId), reason, departmentId),
  listBrandCustomers: unavailable,
  createBrandCustomer: unavailable,
}
