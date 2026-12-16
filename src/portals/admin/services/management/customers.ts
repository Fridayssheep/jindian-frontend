import { request, type CustomerContact, type OrganizationDepartment } from './configuration'
export interface DepartmentCustomer { id: string; code: string; name: string; status: string; version: number; departmentId: string | null; departmentName: string | null }
const base = '/api/internal/foundation-data'
const scoped = (departmentId: string) => {
  if (!departmentId) throw new Error('请先选择明确的部门')
  return 'departmentId=' + encodeURIComponent(departmentId)
}
const id = encodeURIComponent
export const customersApi = {
  departments: () => request<OrganizationDepartment[]>('/api/internal/admin/departments'),
  list: (departmentId: string, keyword: string, status: string) => request<DepartmentCustomer[]>(`${base}/customers?${scoped(departmentId)}&keyword=${id(keyword)}&status=${id(status)}`),
  save: (departmentId: string, name: string, customer: DepartmentCustomer | null) => request<DepartmentCustomer>(`${base}/customers${customer ? '/' + id(customer.id) : ''}`, customer ? 'PUT' : 'POST', { departmentId, name, ...(customer ? { expectedVersion: customer.version } : {}) }),
  archive: (departmentId: string, customer: DepartmentCustomer) => request<DepartmentCustomer>(`${base}/customers/${id(customer.id)}/archive`, 'POST', { departmentId, expectedVersion: customer.version, reason: '客户目录管理归档' }),
  contacts: (departmentId: string, customerId: string) => request<CustomerContact[]>(`${base}/customers/${id(customerId)}/contacts?${scoped(departmentId)}`),
  saveContact: (departmentId: string, customerId: string, contact: CustomerContact | null, form: { name: string; position: string; phone: string; email: string }) => request<CustomerContact>(contact ? `${base}/contacts/${id(contact.id)}` : `${base}/customers/${id(customerId)}/contacts`, contact ? 'PUT' : 'POST', { departmentId, ...form, ...(contact ? { expectedVersion: contact.version } : {}) }),
  deleteContact: (departmentId: string, contact: CustomerContact) => request<CustomerContact>(`${base}/contacts/${id(contact.id)}/delete`, 'POST', { departmentId, expectedVersion: contact.version, reason: '客户目录管理删除联系人' }),
  directory: (_kind: 'OWNER') => ({
    list: (departmentId: string, keyword: string, status: string) => request<DepartmentCustomer[]>(`/api/internal/admin/owner-units?${scoped(departmentId)}&keyword=${id(keyword)}&status=${id(status)}`),
    save: (departmentId: string, name: string, customer: DepartmentCustomer | null) => request<DepartmentCustomer>(`/api/internal/admin/owner-units${customer ? '/' + id(customer.id) : ''}`, customer ? 'PUT' : 'POST', { departmentId, name, ...(customer ? { expectedVersion: customer.version } : {}) }),
    archive: (departmentId: string, customer: DepartmentCustomer) => request<DepartmentCustomer>(`/api/internal/admin/owner-units/${id(customer.id)}/archive`, 'POST', { departmentId, expectedVersion: customer.version, reason: '单位目录管理归档' }),
    contacts: (departmentId: string, customerId: string) => request<CustomerContact[]>(`/api/internal/admin/owner-units/${id(customerId)}/contacts?${scoped(departmentId)}`),
    saveContact: (departmentId: string, customerId: string, contact: CustomerContact | null, form: { name: string; position: string; phone: string; email: string }) => request<CustomerContact>(contact ? `/api/internal/admin/owner-units/${id(customerId)}/contacts/${id(contact.id)}` : `/api/internal/admin/owner-units/${id(customerId)}/contacts`, contact ? 'PUT' : 'POST', { departmentId, ...form, ...(contact ? { expectedVersion: contact.version } : {}) }),
    deleteContact: (departmentId: string, contact: CustomerContact) => request<CustomerContact>(`/api/internal/admin/owner-units/${id(contact.customerId)}/contacts/${id(contact.id)}/delete`, 'POST', { departmentId, expectedVersion: contact.version, reason: '单位目录管理删除联系人' }),
  }),
}
