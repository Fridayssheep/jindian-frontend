import { request, requestVoid, api, type OrganizationPerson } from './configuration'
export interface Appointment {
  appointmentId: string
  departmentType: string | null
  departmentId: string
  departmentCode: string
  departmentName: string
  positionName: string | null
  userType: string | null
  startedAt: string
  endedAt: string | null
  version: number
}
export interface PersonDetail { person: OrganizationPerson; contactPhone: string | null; appointments: Appointment[] }
export interface DepartmentCreated { departmentId: string; departmentCode: string; departmentName: string; departmentType: string; version: number; financeSubjectId: string }
export interface BrandAccountingPreview {
  departmentId: string
  currentSubjectId: string
  targetSubjectId: string
  departmentVersion: number
  linkVersion: number
  targetSubjectVersion: number
  blockingReferences: Record<string, number>
  sourceFingerprint: string
}
export interface BrandAccountingRequest {
  targetSubjectId: string
  expectedDepartmentVersion: number
  expectedLinkVersion: number
  expectedSubjectVersion: number
  sourceFingerprint: string
  reason: string
}
export interface CreateDepartmentInput {
  name: string
  departmentType: string
  financeSubjectId?: string
  requestKey: string
}
const base = '/api/internal/admin/departments'
const brandAccounting = (departmentId: string) => base + '/' + encodeURIComponent(departmentId) + '/brand-accounting'
export const organizationApi = {
  ...api,
  createDepartment: (input: CreateDepartmentInput) => request<DepartmentCreated>(base, 'POST', {
    name: input.name,
    departmentType: input.departmentType,
    ...(input.financeSubjectId ? { financeSubjectId: input.financeSubjectId } : {}),
    requestKey: input.requestKey,
  }),
  reviseDepartment: (departmentId: string, name: string, departmentType: string, expectedVersion: number) => request<DepartmentCreated>(base + '/' + encodeURIComponent(departmentId), 'PATCH', { name, departmentType, expectedVersion }),
  addAppointment: (personId: string, departmentId: string, positionName: string) => requestVoid('/api/internal/admin/person-appointments', 'POST', { personId, departmentId, positionName, userType: 'INTERNAL' }),
  endAppointment: (personId: string, appointmentId: string, expectedVersion: number) => requestVoid('/api/internal/admin/persons/' + encodeURIComponent(personId) + '/appointments/' + encodeURIComponent(appointmentId) + '/end', 'POST', { expectedVersion }),
  person: (id: string) => request<PersonDetail>('/api/internal/admin/persons/' + encodeURIComponent(id)),
  brandAccountingPreview: (departmentId: string, targetSubjectId: string) => request<BrandAccountingPreview>(brandAccounting(departmentId) + '/preview?targetSubjectId=' + encodeURIComponent(targetSubjectId)),
  applyBrandAccounting: (departmentId: string, input: BrandAccountingRequest) => request<BrandAccountingPreview>(brandAccounting(departmentId) + '/apply', 'POST', input),
}
