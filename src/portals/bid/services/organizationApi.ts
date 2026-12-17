import { requestInternalR4 } from './http/client'

export interface OrganizationDepartment { departmentId: string; departmentCode: string; departmentName: string; departmentType: string | null; financeSubjectId: string | null; version: number }
export interface OrganizationPerson {
  personId: string; personCode: string; displayName: string; status: string; departmentType: string | null; departmentId: string
  positionName: string | null; userType: string | null; accountId: string | null; username: string | null
  maskedPhone: string | null; version: number
}
export interface OrganizationAppointment { appointmentId: string; departmentType: string | null; departmentId: string; departmentCode: string | null; departmentName: string | null; positionName: string | null; userType: string | null; startedAt: string; endedAt: string | null }
export interface OrganizationDepartmentScope {
  departmentId: string; departmentCode: string; departmentName: string; departmentType: string | null; allowedActions: string[]
}
export interface PeopleDirectoryContext { departmentScopes: OrganizationDepartmentScope[] }
export interface OrganizationPersonDetail { person: OrganizationPerson; contactPhone: string | null; appointments: OrganizationAppointment[]; allowedActions?: string[] }
export interface OrganizationPersonPage { results: { items: OrganizationPerson[]; page: number; pageSize: number; total: number }; activeCount: number; inactiveCount: number }

export const getPeopleDirectoryContext = () => requestInternalR4<PeopleDirectoryContext>('/organization/people-context')

export function listOrganizationDepartments(departmentType = '', name = '') {
  const params = new URLSearchParams()
  if (departmentType) params.set('departmentType', departmentType)
  if (name.trim()) params.set('name', name.trim())
  return requestInternalR4<OrganizationDepartment[]>(`/organization/departments?${params}`)
}
export function listOrganizationPersons(departmentId: string, name = '', page = 1, pageSize = 20) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (name.trim()) params.set('name', name.trim())
  return requestInternalR4<OrganizationPersonPage>(`/organization/departments/${encodeURIComponent(departmentId)}/persons?${params}`)
}
export function listVisibleOrganizationPersons(filters: { departmentId?: string; name?: string; position?: string; status?: string; page: number }) {
  const params = new URLSearchParams({ page: String(filters.page), pageSize: '20' })
  for (const key of ['departmentId', 'name', 'position', 'status'] as const) {
    const value = filters[key]?.trim()
    if (value) params.set(key, value)
  }
  return requestInternalR4<OrganizationPersonPage>(`/organization/persons?${params}`)
}
export const getOrganizationPerson = (personId: string) => requestInternalR4<OrganizationPersonDetail>(`/organization/persons/${encodeURIComponent(personId)}`)
export const reviseOrganizationPerson = (personId: string, version: number, displayName: string, contactPhone: string | null) =>
  requestInternalR4<OrganizationPersonDetail>(`/organization/persons/${encodeURIComponent(personId)}/profile`, 'PATCH', { version, displayName, contactPhone })
export const transferOrganizationPerson = (personId: string, appointmentId: string, departmentId: string, positionName: string | null, userType: string | null) =>
  requestInternalR4<OrganizationPersonDetail>(`/organization/persons/${encodeURIComponent(personId)}/appointments`, 'POST', { appointmentId, departmentId, positionName, userType })
