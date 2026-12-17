import { withBusinessDepartmentHeader } from '../../../../shared/types/identityaccess/businessContext'
import { directoryPath } from '../finance/directory'
import { api, writeApi } from '../http/client'

export interface InternalDepartmentCustomer { id: string; code: string; name: string; status: string; version: number; departmentId: string | null; departmentName: string | null; directoryKind?: string }

export function listInternalDepartmentCustomers(departmentId: string): Promise<InternalDepartmentCustomer[]> {
  return api(`/foundation-data/customers?departmentId=${encodeURIComponent(departmentId)}&status=ACTIVE`)
}

export interface InternalCustomerContact { id: string; customerId: string; name: string; position?: string | null; phone: string | null; email: string | null; status: string; version: number }

export function listInternalCustomerContacts(customerId: string, departmentId: string): Promise<InternalCustomerContact[]> {
  return api(`/foundation-data/customers/${encodeURIComponent(customerId)}/contacts?departmentId=${encodeURIComponent(departmentId)}&status=ACTIVE`)
}

export function listInternalPartyDirectory(kind: 'OWNER', departmentId: string): Promise<InternalDepartmentCustomer[]> {
  return api(`/foundation-data/party-directories/${kind}?departmentId=${encodeURIComponent(departmentId)}&status=ACTIVE`)
}

export function listInternalPartyContacts(kind: 'OWNER', unitId: string, departmentId: string): Promise<InternalCustomerContact[]> {
  return api(`/foundation-data/party-directories/${kind}/${encodeURIComponent(unitId)}/contacts?departmentId=${encodeURIComponent(departmentId)}`)
}

export type InternalDirectoryKind = 'CUSTOMER' | 'OWNER'

export function listDepartmentDirectoryEntries(kind: InternalDirectoryKind, departmentId: string, status: string, keyword: string): Promise<InternalDepartmentCustomer[]> {
  const base = directoryPath(kind)
  const query = new URLSearchParams({ departmentId, status, keyword })
  return api(`${base}?${query.toString()}`, withBusinessDepartmentHeader(undefined, departmentId))
}

export function saveDepartmentDirectoryEntry(kind: InternalDirectoryKind, departmentId: string, name: string, entry: InternalDepartmentCustomer | null): Promise<InternalDepartmentCustomer> {
  const base = directoryPath(kind)
  return writeApi(`${base}${entry ? `/${encodeURIComponent(entry.id)}` : ''}`, entry ? 'PUT' : 'POST', {
    departmentId, name, ...(entry ? { expectedVersion: entry.version } : {}),
  }, departmentId)
}

export function archiveDepartmentDirectoryEntry(kind: InternalDirectoryKind, departmentId: string, entry: InternalDepartmentCustomer, reason: string): Promise<InternalDepartmentCustomer> {
  return writeApi(`${directoryPath(kind)}/${encodeURIComponent(entry.id)}/archive`, 'POST', { departmentId, expectedVersion: entry.version, reason }, departmentId)
}

export function deleteDepartmentDirectoryEntry(kind: InternalDirectoryKind, departmentId: string, entry: InternalDepartmentCustomer, reason: string): Promise<InternalDepartmentCustomer> {
  return writeApi(`${directoryPath(kind)}/${encodeURIComponent(entry.id)}/delete`, 'POST', { departmentId, expectedVersion: entry.version, reason }, departmentId)
}

export function listDepartmentDirectoryContacts(kind: InternalDirectoryKind, departmentId: string, entryId: string): Promise<InternalCustomerContact[]> {
  const base = `${directoryPath(kind)}/${encodeURIComponent(entryId)}/contacts`
  return api(`${base}?departmentId=${encodeURIComponent(departmentId)}`, withBusinessDepartmentHeader(undefined, departmentId))
}

export function saveDepartmentDirectoryContact(kind: InternalDirectoryKind, departmentId: string, entryId: string, contact: InternalCustomerContact | null, input: { name: string; position: string; phone: string; email: string }): Promise<InternalCustomerContact> {
  const base = directoryPath(kind)
  const path = contact
    ? kind === 'CUSTOMER' ? `/foundation-data/contacts/${encodeURIComponent(contact.id)}` : `${base}/contacts/${encodeURIComponent(contact.id)}`
    : `${base}/${encodeURIComponent(entryId)}/contacts`
  return writeApi(path, contact ? 'PUT' : 'POST', { departmentId, ...input, ...(contact ? { expectedVersion: contact.version } : {}) }, departmentId)
}

export function deleteDepartmentDirectoryContact(kind: InternalDirectoryKind, departmentId: string, contact: InternalCustomerContact, reason: string): Promise<InternalCustomerContact> {
  const path = kind === 'CUSTOMER'
    ? `/foundation-data/contacts/${encodeURIComponent(contact.id)}/delete`
    : `${directoryPath(kind)}/contacts/${encodeURIComponent(contact.id)}/delete`
  return writeApi(path, 'POST', { departmentId, expectedVersion: contact.version, reason }, departmentId)
}
