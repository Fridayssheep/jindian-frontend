import { brandRequest as requestInternal } from '../identityaccess/brandRequest'
import type { AccountSetContact, AccountSetDirectoryEntry } from '../../../../shared/types/finance/AccountSetManagementTypes'
import type { OwnerDirectoryPage, OwnerDirectorySearch, ProjectOwnerView } from '../../../../shared/types/OwnerDirectoryTypes'

const base = 'foundation/owner-units'
const path = (id: string) => `${base}/${encodeURIComponent(id)}`
export interface OwnerScope { departmentId?: string; taskId?: string }
export function listOwnerUnits(search: OwnerDirectorySearch, scope: OwnerScope = {}): Promise<OwnerDirectoryPage> {
  const query = new URLSearchParams({ ...scope, ...search, page: String(search.page), pageSize: String(search.pageSize) })
  return requestInternal(`${base}?${query}`)
}
export function getOwnerUnit(id: string): Promise<AccountSetDirectoryEntry> { return requestInternal(path(id)) }
export function rememberOwner(id: string, scope: OwnerScope = {}): Promise<AccountSetDirectoryEntry> { return requestInternal(`${path(id)}/common`, { method: 'POST', body: JSON.stringify(scope) }) }
export function saveOwnerUnit(scope: OwnerScope, name: string, entry: AccountSetDirectoryEntry | null): Promise<AccountSetDirectoryEntry> {
  const body = { ...scope, name, ...(entry ? { expectedVersion: entry.version } : {}) }
  return entry ? requestInternal(path(entry.id), { method: 'PUT', body: JSON.stringify(body) }) : requestInternal(base, { method: 'POST', body: JSON.stringify(body) })
}
export function changeOwnerUnit(entry: AccountSetDirectoryEntry, action: 'archive' | 'restore' | 'delete', reason: string): Promise<AccountSetDirectoryEntry> {
  return requestInternal(`${path(entry.id)}/${action}`, { method: 'POST', body: JSON.stringify({ expectedVersion: entry.version, reason }) })
}
export function listOwnerContacts(id: string, status = 'ALL'): Promise<AccountSetContact[]> { return requestInternal(`${path(id)}/contacts?status=${encodeURIComponent(status)}`) }
export function saveOwnerContact(id: string, contact: AccountSetContact | null, form: Omit<AccountSetContact, 'id' | 'customerId'>): Promise<AccountSetContact> {
  const body = { ...form, ...(contact ? { expectedVersion: contact.version } : {}) }
  return contact ? requestInternal(`${path(id)}/contacts/${encodeURIComponent(contact.id)}`, { method: 'PUT', body: JSON.stringify(body) }) : requestInternal(`${path(id)}/contacts`, { method: 'POST', body: JSON.stringify(body) })
}
export function deleteOwnerContact(contact: AccountSetContact, reason: string): Promise<unknown> { return requestInternal(`${path(contact.customerId)}/contacts/${encodeURIComponent(contact.id)}/delete`, { method: 'POST', body: JSON.stringify({ expectedVersion: contact.version, reason }) }) }
export function setOwnerContactStatus(contact: AccountSetContact, active: boolean): Promise<void> { return requestInternal(`${path(contact.customerId)}/contacts/${encodeURIComponent(contact.id)}/status`, { method: 'PUT', body: JSON.stringify({ expectedVersion: contact.version, active, reason: active ? '恢复公共联系人' : '停用公共联系人' }) }) }
export function getProjectOwner(projectId: string): Promise<ProjectOwnerView> { return requestInternal(`foundation/projects/${encodeURIComponent(projectId)}/owner`) }
