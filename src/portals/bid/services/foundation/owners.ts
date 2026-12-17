import { api, writeApi } from '../http/client'
import type { AccountSetContact, AccountSetDirectoryEntry } from '../../../../shared/types/finance/AccountSetManagementTypes'
import type { OwnerDirectoryPage, OwnerDirectorySearch, ProjectOwnerView } from '../../../../shared/types/OwnerDirectoryTypes'
import { withBusinessDepartmentHeader } from '../../../../shared/types/identityaccess/businessContext'

const base = '/foundation/owner-units'
const path = (id: string) => `${base}/${encodeURIComponent(id)}`
export interface OwnerScope { departmentId?: string; taskId?: string }
export function listOwnerUnits(search: OwnerDirectorySearch, scope: OwnerScope = {}): Promise<OwnerDirectoryPage> {
  const query = new URLSearchParams({ ...scope, ...search, page: String(search.page), pageSize: String(search.pageSize) })
  return api(`${base}?${query}`, scope.departmentId ? withBusinessDepartmentHeader(undefined, scope.departmentId) : undefined)
}
export function getOwnerUnit(id: string): Promise<AccountSetDirectoryEntry> { return api(path(id)) }
export function rememberOwner(id: string, scope: OwnerScope = {}): Promise<AccountSetDirectoryEntry> { return writeApi(`${path(id)}/common`, 'POST', scope, scope.departmentId) }
export function saveOwnerUnit(scope: OwnerScope, name: string, entry: AccountSetDirectoryEntry | null): Promise<AccountSetDirectoryEntry> {
  const body = { ...scope, name, ...(entry ? { expectedVersion: entry.version } : {}) }
  return entry ? writeApi(path(entry.id), 'PUT', body) : writeApi(base, 'POST', body, scope.departmentId)
}
export function changeOwnerUnit(entry: AccountSetDirectoryEntry, action: 'archive' | 'restore' | 'delete', reason: string): Promise<AccountSetDirectoryEntry> {
  return writeApi(`${path(entry.id)}/${action}`, 'POST', { expectedVersion: entry.version, reason })
}
export function listOwnerContacts(id: string, status = 'ALL'): Promise<AccountSetContact[]> { return api(`${path(id)}/contacts?status=${encodeURIComponent(status)}`) }
export function saveOwnerContact(id: string, contact: AccountSetContact | null, form: Omit<AccountSetContact, 'id' | 'customerId'>): Promise<AccountSetContact> {
  const body = { ...form, ...(contact ? { expectedVersion: contact.version } : {}) }
  return contact ? writeApi(`${path(id)}/contacts/${encodeURIComponent(contact.id)}`, 'PUT', body) : writeApi(`${path(id)}/contacts`, 'POST', body)
}
export function deleteOwnerContact(contact: AccountSetContact, reason: string): Promise<unknown> { return writeApi(`${path(contact.customerId)}/contacts/${encodeURIComponent(contact.id)}/delete`, 'POST', { expectedVersion: contact.version, reason }) }
export function setOwnerContactStatus(contact: AccountSetContact, active: boolean): Promise<void> { return writeApi(`${path(contact.customerId)}/contacts/${encodeURIComponent(contact.id)}/status`, 'PUT', { expectedVersion: contact.version, active, reason: active ? '恢复公共联系人' : '停用公共联系人' }) }
export function getProjectOwner(projectId: string): Promise<ProjectOwnerView> { return api(`/foundation/projects/${encodeURIComponent(projectId)}/owner`) }
