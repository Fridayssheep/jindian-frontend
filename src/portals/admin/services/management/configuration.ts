import { redirectToLogin } from '../../../../shared/bootstrap/loginUrl'
import { InternalAuthError, requestInternal } from '../../../../shared/services/internalSession'

export interface Identity { accountId: string; displayName: string; grants: { roleCode: string; dataScope: string }[] }
export interface DictionaryType { code: string; name: string; group: string; manageable: boolean }
export interface Item { id: string; type: string; code: string; name: string; status: string; sortOrder: number; version: number; baseline: boolean; source: string; referenceRows: number; recommendationStatus: 'RECOMMENDED' | 'HISTORICAL' | 'CUSTOM'; recommendationVersion: string }
export interface Reference { table: string; field: string; stage: string; rows: number }
export interface Audit { id: string; itemId: string; event: string; occurredAt: string; actorId: string; requestId: string; detail: string }
export interface Project { id: string; projectCode: string; standardName: string; projectLocation: string; projectType: string; status: string; archived: boolean; version: number }
export interface Customer { id: string; code: string; name: string; status: string; version: number }
export interface CustomerContact { id: string; customerId: string; name: string; position: string | null; phone: string | null; email: string | null; status: string; version: number }
export interface OrganizationDepartment { departmentId: string; departmentCode: string; departmentName: string; departmentType: string | null; financeSubjectId: string | null; version: number }
export interface OrganizationPerson { personId: string; personCode: string; displayName: string; status: string; departmentType: string | null; departmentId: string | null; positionName: string | null; userType: string | null; accountId: string | null; username: string | null; maskedPhone: string | null; version: number }
export interface OrganizationPersonPage { results: { items: OrganizationPerson[]; page: number; pageSize: number; total: number }; activeCount: number; inactiveCount: number }
// Protocol adapter for the migrated maintenance services; all HTTP uses the portal client.
export async function request<T>(path: string, method = 'GET', body?: unknown, responseBody: 'json' | 'void' = 'json', signal?: AbortSignal): Promise<T> {
  try { return await requestInternal<T>(path.replace(/^\/api\/internal\//, ''), {
    method, body: body === undefined ? undefined : JSON.stringify(body), signal,
  }, responseBody) } catch (error) {
    if (error instanceof InternalAuthError && error.status === 401) redirectToLogin()
    throw error
  }
}
/** 无响应内容的命令只核验HTTP成功状态，不吞掉JSON解析或业务异常。 */
export async function requestVoid(path: string, method = 'POST', body?: unknown): Promise<void> {
  await request<void>(path, method, body, 'void')
}

const base = '/api/internal/configuration'
export const api = {
  types: () => request<DictionaryType[]>(base + '/dictionary-types'),
  items: (type: string) => request<Item[]>(base + '/dictionary-items?type=' + encodeURIComponent(type)),
  references: (id: string) => request<Reference[]>(base + '/dictionary-items/' + encodeURIComponent(id) + '/references'),
  audit: (type: string) => request<Audit[]>(base + '/dictionary-audit?type=' + encodeURIComponent(type)),
  create: (body: { type: string; code: string; name: string; sortOrder: number; reason: string }) => request<Item>(base + '/dictionary-items', 'POST', body),
  update: (id: string, body: { expectedVersion: number; name: string; sortOrder: number; status: string; reason: string }) => request<Item>(base + '/dictionary-items/' + encodeURIComponent(id), 'PATCH', body),
  departments: (departmentType = '') => request<OrganizationDepartment[]>('/api/internal/admin/departments?departmentType=' + encodeURIComponent(departmentType)),
  persons: (departmentId: string, name = '') => request<OrganizationPersonPage>('/api/internal/admin/departments/' + encodeURIComponent(departmentId) + '/persons?name=' + encodeURIComponent(name) + '&page=1&pageSize=100'),
}
