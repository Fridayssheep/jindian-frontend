import { postMultipart, type DocumentUploadProgressHandler } from '../../../../shared/services/documents/multipartTransport'
import { observeServerTime } from '../../../../shared/services/serverClock'
import { networkError, responseError } from './errors'
import { enabled, internalApiDisabledMessage, internalIdentity, selectedBusinessDepartment } from '../identityaccess/sessionScope'
import { BUSINESS_DEPARTMENT_HEADER, withBusinessDepartmentHeader } from '../../../../shared/types/identityaccess/businessContext'

export { selectedBusinessDepartment }

/** 财务和目录请求按当前选中的投标部门标记资源；后端每请求重验授权。 */
function requiresBusinessDepartment(path: string): boolean {
  const [value = ''] = path.split('?', 2)
  const normalized = value.startsWith('/') ? value : `/${value}`
  return /^\/tender\/tasks\/[^/]+$/.test(normalized)
    || normalized === '/documents'
    || normalized.startsWith('/documents/')
    || normalized === '/finance'
    || normalized.startsWith('/finance/')
    || normalized === '/foundation'
    || normalized.startsWith('/foundation/')
    || normalized === '/foundation-data'
    || normalized.startsWith('/foundation-data/')
    || normalized === '/subjects'
    || normalized.startsWith('/subjects/')
}

function withSelectedBusinessDepartment(path: string, init?: RequestInit): RequestInit | undefined {
  if (!requiresBusinessDepartment(path)) return init
  // 工作流写入会在 await CSRF 前把发起时的目标显式放入 header；这里不能再用当前 store 覆盖。
  if (init?.headers && new Headers(init.headers).has(BUSINESS_DEPARTMENT_HEADER)) return init
  const departmentId = selectedBusinessDepartment()
  return departmentId ? withBusinessDepartmentHeader(init, departmentId) : init
}

export async function api<T>(path: string, init?: RequestInit, responseType: 'json' | 'void' = 'json'): Promise<T> {
  if (!enabled) throw new Error(internalApiDisabledMessage)
  const requestIdentity = internalIdentity.value
  const requestInit = withSelectedBusinessDepartment(path, init)
  const requestedAt = performance.now()
  const response = await fetch(`/api/internal${path}`, { ...requestInit, credentials: 'same-origin' }).catch(cause => { throw networkError(cause) })
  if (!response.ok) throw await responseError(response, path, requestIdentity, requestInit?.signal)
  observeServerTime(response.headers, requestedAt)
  if (response.status === 204) return undefined as T
  const content = await response.text()
  if (responseType === 'void' && !content.trim()) return undefined as T
  if (!content.trim()) throw new Error('服务端返回了空响应，请刷新后重试。')
  try { return JSON.parse(content) as T } catch { throw new Error('服务端响应格式无效，请刷新后重试。') }
}

export async function binaryApi(path: string): Promise<Blob> {
  if (!enabled) throw new Error(internalApiDisabledMessage)
  const requestIdentity = internalIdentity.value
  const response = await fetch(`/api/internal${path}`, { ...withSelectedBusinessDepartment(path), credentials: 'same-origin' }).catch(cause => { throw networkError(cause) })
  if (!response.ok) throw await responseError(response, path, requestIdentity)
  return response.blob()
}

export async function writeApi<T>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown, departmentId?: string): Promise<T> {
  const headers = await csrfHeaders()
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (departmentId) headers[BUSINESS_DEPARTMENT_HEADER] = departmentId
  return api<T>(path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
}

export async function requestInternalR4<T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' = 'GET', body?: unknown,
                                           idempotencyKey?: string, responseType: 'json' | 'void' = 'json'): Promise<T> {
  if (method === 'GET') return api<T>(path)
  const headers: Record<string, string> = { ...await csrfHeaders(), 'Content-Type': 'application/json' }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  return api<T>(path, { method, headers, body: JSON.stringify(body) }, responseType)
}

function cookieValue(name: string): string | undefined {
  const prefix = `${name}=`
  const cookie = document.cookie.split('; ').find(part => part.startsWith(prefix))
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : undefined
}

export async function csrfHeaders(): Promise<Record<string, string>> {
  const csrf = await api<{ headerName: string; cookieName: string }>('/auth/csrf')
  const token = cookieValue(csrf.cookieName)
  if (!token) throw new Error('未能读取安全校验信息，请刷新页面后重试。')
  return { [csrf.headerName]: token }
}

/** multipart 由浏览器生成 Content-Type 和 boundary。 */
export async function documentMultipartApi<T>(path: string, body: FormData, signal?: AbortSignal, onProgress?: DocumentUploadProgressHandler): Promise<T> {
  signal?.throwIfAborted()
  // 业务附件会进入财务授权；在等待 CSRF 前固定顶部已选的办理部门。
  const departmentId = selectedBusinessDepartment()
  const headers = await csrfHeaders()
  // CSRF 等待期间可能已切换身份/办理部门；发出 multipart 前再次复核上传意图。
  signal?.throwIfAborted()
  if (departmentId) headers[BUSINESS_DEPARTMENT_HEADER] = departmentId
  const requestIdentity = internalIdentity.value
  const response = await postMultipart(`/api/internal${path}`, body, headers, signal, onProgress).catch(cause => { throw networkError(cause) })
  if (!response.ok) throw await responseError(response, path, requestIdentity)
  return response.json().catch(() => { throw new Error('服务端响应格式无效，请刷新后重试。') }) as Promise<T>
}
