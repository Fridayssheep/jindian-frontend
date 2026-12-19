import { brandRequest } from './identityaccess/brandRequest'

export interface BrandDepartmentPerson {
  personId: string
  personCode: string
  displayName: string
  departmentId: string
  status: string
  positionName: string | null
  userType: string | null
  username: string | null
  maskedPhone: string | null
}
export interface BrandDepartmentPeoplePage {
  results: { items: BrandDepartmentPerson[]; total: number; page: number; pageSize: number }
  activeCount: number
  inactiveCount: number
}

export function listBrandDepartmentPeople(filters: { name: string; position: string; status: string; page: number }) {
  const query = new URLSearchParams({ name: filters.name, position: filters.position, status: filters.status, page: String(filters.page), pageSize: '20' })
  return brandRequest<BrandDepartmentPeoplePage>(`organization/department-persons?${query}`)
}
