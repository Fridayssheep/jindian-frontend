export interface InternalIdentity {
  accountId: string
  personId?: string
  displayName: string
  roles?: string[]
  grants?: Array<{ departmentId: string | null; roleCode: string; dataScope: string; departmentType?: string | null }>
}

export class InternalAuthError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'InternalAuthError'
  }
}

function cookieValue(name: string): string | undefined {
  const prefix = `${name}=`
  const part = document.cookie.split('; ').find((value) => value.startsWith(prefix))
  return part ? decodeURIComponent(part.slice(prefix.length)) : undefined
}

export async function requestInternal<T>(path: string, init: RequestInit = {}, responseBody: 'json' | 'void' = 'json'): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (typeof init.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes((init.method || 'GET').toUpperCase()) && !headers.has('X-XSRF-TOKEN')) {
    const token = cookieValue('XSRF-TOKEN')
    if (token) headers.set('X-XSRF-TOKEN', token)
  }
  let response: Response
  try {
    response = await fetch(`/api/internal/${path}`, { ...init, credentials: 'same-origin', headers })
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new Error('内部认证服务暂不可用，请检查认证服务后重试。')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => undefined) as { message?: string; error?: string; code?: string } | undefined
    throw new InternalAuthError(body?.message || body?.error || `内部请求失败（${response.status}）。`, response.status, body?.code)
  }
  if (response.status === 204 || responseBody === 'void') return undefined as T
  return response.json() as Promise<T>
}

export function getInternalIdentity() {
  return requestInternal<InternalIdentity>('auth/me')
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
    if (error instanceof InternalAuthError && [401, 403].includes(error.status) && !error.code?.startsWith('PORTAL_')) throw new Error('账号或密码错误。')
    throw error
  }
  return getInternalIdentity()
}
