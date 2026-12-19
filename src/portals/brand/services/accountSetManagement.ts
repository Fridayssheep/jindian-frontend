import * as owners from './foundation/owners'
import * as brands from './finance/brandDirectory'
import * as ownerCards from './finance/ownerBankAccounts'
import type {
  AccountSetBankAccountInput,
  AccountSetManagementAdapter,
} from '../../../shared/types/finance/AccountSetManagementTypes'
import type { BusinessContext } from '../../../shared/types/identityaccess/businessContext'
import {
  createBrandFinanceCustomer,
  createBrandBankAccount,
  deleteBrandBankAccount,
  getBrandBankAccountContext,
  listManagedBrandBankAccounts,
  listBrandFinanceCounterparties,
  setBrandBankAccountStatus,
  updateBrandBankAccount,
  type BrandManagedBankAccount,
} from './financeApi'

function asBrandBankAccount(account: import('../../../shared/types/finance/AccountSetManagementTypes').AccountSetBankAccount): BrandManagedBankAccount {
  return {
    accountReferenceId: account.accountReferenceId,
    subjectId: account.subjectId || '',
    departmentId: null,
    accountName: account.accountName,
    bankName: account.bankName,
    maskedAccountNumber: account.maskedAccountNumber,
    status: account.status,
    version: account.version || 0,
    accountAttribute: account.accountAttribute,
    accountHolder: account.accountHolder,
  }
}

function toBrandBankAccountInput(form: AccountSetBankAccountInput) {
  return {
    accountName: form.accountName,
    bankName: form.bankName,
    maskedAccountNumber: form.maskedAccountNumber,
    accountAttribute: form.accountAttribute || undefined,
    accountHolder: form.accountHolder || undefined,
  }
}

export function createBrandAccountSetManagementAdapter(getContext: () => BusinessContext | null): AccountSetManagementAdapter {
  return {
  cacheKey: 'brand',
  async resolveScope(signal) {
    const context = getContext()
    if (!context) return { scope: null, error: '请选择品牌业务部门。' }
    const bankContext = await getBrandBankAccountContext(signal)
    const verifiedScope = bankContext.directoryDepartmentId === context.departmentId
      ? bankContext.bankAccountScopes?.find(row => row.departmentId === context.departmentId && row.financeSubjectId === context.subjectId)
      : undefined
    return {
      scope: {
        departmentId: context.departmentId,
        departmentName: context.departmentName,
        financeSubjectId: context.subjectId,
        financeSubjectName: context.subjectName,
        allowedActions: verifiedScope?.allowedActions,
      },
    }
  },
  getOwnerUnit: owners.getOwnerUnit,
  listOwnerUnits: search => owners.listOwnerUnits(search),
  rememberOwner: id => owners.rememberOwner(id),
  restoreOwner: entry => owners.changeOwnerUnit(entry, 'restore', '恢复公共业主'),
  setOwnerContactStatus: owners.setOwnerContactStatus,
  setInternalBrandCompanyContactStatus: brands.setInternalBrandCompanyContactStatus,
  listDepartmentDirectoryEntries: async () => { throw new Error('请使用公共业主分页目录') },
  listDepartmentDirectoryContacts: (_kind, _scope, id) => owners.listOwnerContacts(id),
  saveDepartmentDirectoryEntry: (_kind, _scope, name, entry) => owners.saveOwnerUnit({}, name, entry),
  archiveDepartmentDirectoryEntry: (_kind, _scope, entry, reason) => owners.changeOwnerUnit(entry, 'archive', reason),
  deleteDepartmentDirectoryEntry: (_kind, _scope, entry, reason) => owners.changeOwnerUnit(entry, 'delete', reason),
  saveDepartmentDirectoryContact: (_kind, _scope, id, contact, form) => owners.saveOwnerContact(id, contact, form),
  deleteDepartmentDirectoryContact: (_kind, _scope, contact, reason) => owners.deleteOwnerContact(contact, reason),
  listInternalBrandCompanies: brands.listInternalBrandCompanies,
  listInternalBrandCompanyContacts: brands.listInternalBrandCompanyContacts,
  saveInternalBrandCompanyContact: brands.saveInternalBrandCompanyContact,
  deleteInternalBrandCompanyContact: brands.deleteInternalBrandCompanyContact,
  async listDepartmentBankAccounts(_scopeId, status) {
    return listManagedBrandBankAccounts(status)
  },
  async saveDepartmentBankAccount(form, account) {
    const input = toBrandBankAccountInput(form)
    if (account) return updateBrandBankAccount(account.accountReferenceId, account.version || 0, input)
    return createBrandBankAccount(input)
  },
  setDepartmentBankAccountStatus: (account, active) => setBrandBankAccountStatus(asBrandBankAccount(account), active),
  deleteDepartmentBankAccount: (account, reason) => deleteBrandBankAccount(asBrandBankAccount(account), reason),
  listPartyBankAccounts: (kind, id, _scope, status) => kind === 'OWNER' ? ownerCards.listOwnerCards(id, status) : brands.listBrandCards(id, status),
  savePartyBankAccount: (kind, id, form, account) => kind === 'OWNER' ? ownerCards.saveOwnerCard(id, form, account) : brands.saveBrandCard(id, form, account),
  setPartyBankAccountStatus: (kind, id, account, active) => kind === 'OWNER' ? ownerCards.setOwnerCardStatus(id, account, active) : brands.setBrandCardStatus(id, account, active),
  deletePartyBankAccount: (kind, id, account, reason) => kind === 'OWNER' ? ownerCards.deleteOwnerCard(id, account, reason) : brands.deleteBrandCard(id, account, reason),
  async listBrandCustomers(_scopeId) {
    const rows = await listBrandFinanceCounterparties('CUSTOMER')
    return rows.map(row => ({ objectId: row.objectId, name: row.name }))
  },
  async createBrandCustomer(_scopeId, name) {
    return createBrandFinanceCustomer(name)
  },
  }
}
