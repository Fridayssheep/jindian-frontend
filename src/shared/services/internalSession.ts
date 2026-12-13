import { postMultipart, type DocumentUploadProgressHandler } from './documents/multipartTransport'
import { observeServerTime } from './serverClock'

export interface InternalIdentity {
  accountId: string
  personId?: string
  displayName: string
  roles?: string[]
  grants?: Array<{ departmentId: string | null; roleCode: string; dataScope: string; departmentType?: string | null }>
}

export function isAdministrator(identity: InternalIdentity | null | undefined): boolean {
  return Boolean(identity?.grants?.some(grant => grant.roleCode === 'SYSTEM_ADMIN' && grant.dataScope === 'ALL'))
}

export class InternalAuthError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'InternalAuthError'
  }
}

export interface WorkspaceCapabilities {
  allowedActions: string[]
  defaultWorkspace: string | null
}

export const internalIdentityQueryKey = ['internal', 'session'] as const
export const workspaceCapabilitiesQueryKey = ['internal', 'workspace-capabilities'] as const

export async function requestInternal<T>(path: string, init?: RequestInit, responseBody: 'json' | 'void' = 'json', onUploadProgress?: DocumentUploadProgressHandler): Promise<T> {
  let response: Response
  const method = (init?.method || 'GET').toUpperCase()
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (typeof init?.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !headers.has('X-XSRF-TOKEN')) {
    const token = cookieValue('XSRF-TOKEN')
    if (token) headers.set('X-XSRF-TOKEN', token)
  }
  const requestedAt = performance.now()
  try {
    response = init?.body instanceof FormData && method === 'POST'
      ? await postMultipart(`/api/internal/${path}`, init.body, headers, init.signal, onUploadProgress)
      : await fetch(`/api/internal/${path}`, {
          ...init,
          credentials: 'same-origin',
          headers,
        })
  } catch (cause) {
    if (init?.signal?.aborted) throw cause
    throw new Error('内部认证服务暂不可用，请检查认证服务后重试。')
  }

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('auth/')) window.dispatchEvent(new Event('jindian:internal-session-invalidated'))
    const body = await response.json().catch(() => undefined) as { message?: string; error?: string; code?: string } | undefined
    throw new InternalAuthError(body?.message || body?.error || `内部请求失败（${response.status}）。`, response.status, body?.code)
  }
  observeServerTime(response.headers, requestedAt)
  if (response.status === 204 || responseBody === 'void') return undefined as T
  return await response.json() as T
}

export async function requestInternalBlob(path: string, init?: RequestInit): Promise<Blob> {
  let response: Response
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/octet-stream')
  try {
    response = await fetch(`/api/internal/${path}`, {
      ...init,
      credentials: 'same-origin',
      headers,
    })
  } catch {
    throw new Error('内部认证服务暂不可用，请检查认证服务后重试。')
  }

  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('jindian:internal-session-invalidated'))
    const body = await response.json().catch(() => undefined) as { message?: string; error?: string; code?: string } | undefined
    throw new InternalAuthError(body?.message || body?.error || `内部请求失败（${response.status}）。`, response.status, body?.code)
  }
  return response.blob()
}

export function getInternalIdentity(): Promise<InternalIdentity> {
  return requestInternal<InternalIdentity>('auth/me')
}

export function getWorkspaceCapabilities(): Promise<WorkspaceCapabilities> {
  return requestInternal<WorkspaceCapabilities>('auth/me/workspace-capabilities')
}

export async function loginInternalAccount(username: string, password: string): Promise<InternalIdentity> {
  const csrf = await requestInternal<{ headerName: string; cookieName: string }>('auth/csrf')
  const token = cookieValue(csrf.cookieName)
  if (!token) throw new Error('无法取得安全校验信息，请刷新页面后重试。')
  try {
    await requestInternal('auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [csrf.headerName]: token },
      body: JSON.stringify({ username, password }),
    })
  } catch (error) {
    if (error instanceof InternalAuthError && [401, 403].includes(error.status) && !error.code?.startsWith('PORTAL_')) {
      throw new Error('账号或密码错误。')
    }
    throw error
  }
  return getInternalIdentity()
}

function cookieValue(name: string): string | undefined {
  const prefix = `${name}=`
  const part = document.cookie.split('; ').find(value => value.startsWith(prefix))
  return part ? decodeURIComponent(part.slice(prefix.length)) : undefined
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export async function changeInternalAccountPassword(payload: ChangePasswordPayload): Promise<void> {
  const csrf = await requestInternal<{ headerName: string; cookieName: string }>('auth/csrf')
  const token = cookieValue(csrf.cookieName)
  if (!token) throw new Error('无法取得安全校验信息，请刷新页面后重试。')
  await requestInternal('auth/me/password', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', [csrf.headerName]: token },
    body: JSON.stringify(payload),
  }, 'void')
}

export async function logoutInternalAccount(): Promise<void> {
  const csrf = await requestInternal<{ headerName: string; cookieName: string }>('auth/csrf')
  const token = cookieValue(csrf.cookieName)
  if (!token) throw new Error('无法取得安全校验信息，请刷新页面后重试。')
  await requestInternal('auth/logout', { method: 'POST', headers: { [csrf.headerName]: token } })
}

export function isUnauthenticated(error: unknown): boolean {
  return error instanceof InternalAuthError && [401, 403].includes(error.status)
}
