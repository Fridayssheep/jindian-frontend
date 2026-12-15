import type { AccountSetManagementAdapter } from '../../../shared/types/finance/AccountSetManagementTypes'
import { getInternalIdentity } from '../../../shared/services/internalSession'
import { getOperationsTask } from './operationsApi'
import * as owners from './foundation/owners'
import * as brands from './finance/brandDirectory'
import { operationsPartyBankAccounts } from './finance/partyBankAccounts'

async function unavailable<T>(): Promise<T> { throw new Error('运营公共资料页不维护客户或本方财务账套') }
/** taskId 只是待核验上下文；后端始终校验任务授权并解析部门。 */
export function operationsDirectoryAdapter(taskId: string): AccountSetManagementAdapter {
  const scope = taskId ? { taskId } : {}
  return {
    cacheKey: `operations:${taskId}`,
    async resolveScope() {
      if (taskId) {
        const task = await getOperationsTask(taskId)
        return { scope: { contextKey: task.task.id, departmentId: task.task.departmentId || null, departmentName: task.project.name + ' · 任务常用', financeSubjectId: null, financeSubjectName: null } }
      }
      const identity = await getInternalIdentity()
      const departments = [...new Set((identity.grants || []).map(grant => grant.departmentId).filter(Boolean))]
      return { scope: { contextKey: identity.accountId, departmentId: departments.length === 1 ? departments[0]! : null, departmentName: '当前运营身份', financeSubjectId: null, financeSubjectName: null } }
    },
    getOwnerUnit: owners.getOwnerUnit,
    listOwnerUnits: search => owners.listOwnerUnits(search, scope),
    rememberOwner: id => owners.rememberOwner(id, scope),
    restoreOwner: entry => owners.changeOwnerUnit(entry, 'restore', '恢复公共业主'),
    setOwnerContactStatus: owners.setOwnerContactStatus,
    setInternalBrandCompanyContactStatus: brands.setInternalBrandCompanyContactStatus,
    listDepartmentDirectoryEntries: unavailable,
    listDepartmentDirectoryContacts: (_kind, _scope, id) => owners.listOwnerContacts(id),
    saveDepartmentDirectoryEntry: (_kind, _scope, name, entry) => owners.saveOwnerUnit(scope, name, entry),
    archiveDepartmentDirectoryEntry: (_kind, _scope, entry, reason) => owners.changeOwnerUnit(entry, 'archive', reason),
    deleteDepartmentDirectoryEntry: (_kind, _scope, entry, reason) => owners.changeOwnerUnit(entry, 'delete', reason),
    saveDepartmentDirectoryContact: (_kind, _scope, id, contact, form) => owners.saveOwnerContact(id, contact, form),
    deleteDepartmentDirectoryContact: (_kind, _scope, contact, reason) => owners.deleteOwnerContact(contact, reason),
    listInternalBrandCompanies: brands.listInternalBrandCompanies,
    listInternalBrandCompanyContacts: brands.listInternalBrandCompanyContacts,
    saveInternalBrandCompanyContact: brands.saveInternalBrandCompanyContact,
    deleteInternalBrandCompanyContact: brands.deleteInternalBrandCompanyContact,
    ...operationsPartyBankAccounts(taskId),
    listDepartmentBankAccounts: unavailable, saveDepartmentBankAccount: unavailable, setDepartmentBankAccountStatus: unavailable, deleteDepartmentBankAccount: unavailable,
    listBrandCustomers: unavailable, createBrandCustomer: unavailable,
  }
}
