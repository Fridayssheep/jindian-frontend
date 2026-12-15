import { requestInternal } from '../../../../shared/services/internalSession'
import type { AccountSetContact, AccountSetFinanceSubject } from '../../../../shared/types/finance/AccountSetManagementTypes'

const base = 'finance'
const brands = `${base}/subjects/brand-companies`
const contacts = (subjectId: string) => `${brands}/${encodeURIComponent(subjectId)}/contacts`
interface ContactDto { contactId: string; subjectId: string; name: string; position: string | null; phone: string | null; email: string | null; status: string; version: number }
const contactView = (row: ContactDto): AccountSetContact => ({ id: row.contactId, customerId: row.subjectId, name: row.name, position: row.position || '', phone: row.phone || '', email: row.email || '', status: row.status, version: row.version })
export function listInternalBrandCompanies(_scope = '', status = 'ACTIVE'): Promise<AccountSetFinanceSubject[]> { return requestInternal(`${brands}?status=${encodeURIComponent(status)}`) }
export async function listInternalBrandCompanyContacts(subjectId: string, _scope = '', status = 'ALL'): Promise<AccountSetContact[]> {
  const rows: ContactDto[] = await requestInternal(`${contacts(subjectId)}?status=${encodeURIComponent(status)}`)
  return rows.map(contactView)
}
export async function saveInternalBrandCompanyContact(subjectId: string, _scope: string, contact: AccountSetContact | null, form: Omit<AccountSetContact, 'id' | 'customerId'>): Promise<AccountSetContact> {
  const body = { ...form, ...(contact ? { subjectId, expectedVersion: contact.version } : {}) }
  const row: ContactDto = await (contact ? requestInternal(`${contacts(subjectId)}/${encodeURIComponent(contact.id)}`, { method: 'PUT', body: JSON.stringify(body) }) : requestInternal(contacts(subjectId), { method: 'POST', body: JSON.stringify(body) }))
  return contactView(row)
}
export function deleteInternalBrandCompanyContact(contact: AccountSetContact, _scope: string, reason: string): Promise<void> { return requestInternal(`${base}/subjects/brand-company-contacts/${encodeURIComponent(contact.id)}`, { method: 'DELETE', body: JSON.stringify({ expectedVersion: contact.version, reason }) }) }
export function setInternalBrandCompanyContactStatus(contact: AccountSetContact, active: boolean): Promise<void> { return requestInternal(`${contacts(contact.customerId)}/${encodeURIComponent(contact.id)}/status`, { method: 'PUT', body: JSON.stringify({ expectedVersion: contact.version, active, reason: active ? '恢复公共联系人' : '停用公共联系人' }) }) }
