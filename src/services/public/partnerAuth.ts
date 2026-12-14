const issuer = (import.meta.env.VITE_PUBLIC_OIDC_ISSUER ?? 'https://catalog-auth-test.zheyi.in:31627/realms/jindian-partners').replace(/\/$/, '')
const clientId = import.meta.env.VITE_PUBLIC_OIDC_CLIENT_ID ?? 'jindian-partner-portal'
export const requireMfa = import.meta.env.VITE_PUBLIC_REQUIRE_MFA !== 'false'
const apiBase = (import.meta.env.VITE_PUBLIC_API_BASE_URL ?? (import.meta.env.DEV ? '' : 'https://catalog-api-test.zheyi.in:31627')).replace(/\/$/, '')

// The same page is built for the standalone site and the /public/ workspace.
export function publicPath(relative: string): string {
  return `${document.body.dataset.publicBase}${relative}`
}

function redirectUri(): string {
  return import.meta.env.VITE_PUBLIC_OIDC_REDIRECT_URI ?? `${location.origin}${publicPath('login.html')}`
}

const tokenKey = 'jindian.public.access_token'
const verifierKey = 'jindian.public.pkce_verifier'
const stateKey = 'jindian.public.oauth_state'

export interface PartnerSession {
  organizationCode: string
  organizationName: string
  displayName: string
  capabilities: string[]
}

export interface PublicProject {
  publicId: string
  projectCode: string
  name: string
  location: string
  type: string
  publishedUpdatedAt: string
}

function base64Url(bytes: Uint8Array): string {
  let value = ''
  for (const byte of bytes) value += String.fromCharCode(byte)
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

function randomValue(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)))
}

export function accessToken(): string | null {
  return sessionStorage.getItem(tokenKey)
}

export function clearPartnerSession(): void {
  sessionStorage.removeItem(tokenKey)
  sessionStorage.removeItem(verifierKey)
  sessionStorage.removeItem(stateKey)
}

export function logout(): void {
  clearPartnerSession()
  window.location.replace(publicPath('login.html'))
}

function loginFailureMessage(error: string | null, description?: string): string {
  if (error === 'access_denied') return '合作方登录已取消。'
  if (description?.toLowerCase().includes('redirect_uri')) return '登录回调地址未被允许，请联系管理员检查 Keycloak 配置。'
  if (error === 'invalid_grant') return '登录授权已失效，请重新登录。'
  return '合作方登录未完成，请检查账号、密码和动态验证码后重试。'
}

export async function startLogin(): Promise<void> {
  const verifier = randomValue()
  const state = randomValue()
  sessionStorage.setItem(verifierKey, verifier)
  sessionStorage.setItem(stateKey, state)

  const url = new URL(`${issuer}/protocol/openid-connect/auth`)
  const params: Record<string, string> = {
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: 'openid profile roles',
    state,
    code_challenge: await challenge(verifier),
    code_challenge_method: 'S256',
  }
  if (requireMfa) params.acr_values = '2'
  url.search = new URLSearchParams(params).toString()
  window.location.assign(url.toString())
}

export async function completeLogin(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search)
  const oauthError = params.get('error')
  if (oauthError) {
    const description = params.get('error_description')
    clearPartnerSession()
    throw new Error(loginFailureMessage(oauthError, description ?? undefined))
  }

  const code = params.get('code')
  if (!code) return Boolean(accessToken())

  const callbackState = params.get('state')
  const expectedState = sessionStorage.getItem(stateKey)
  if (!callbackState?.trim() || !expectedState?.trim() || callbackState !== expectedState) {
    clearPartnerSession()
    throw new Error('登录状态校验失败，请重新登录。')
  }

  const verifier = sessionStorage.getItem(verifierKey)
  if (!verifier?.trim()) {
    clearPartnerSession()
    throw new Error('登录校验信息已过期，请重新登录。')
  }

  let response: Response
  try {
    response = await fetch(`${issuer}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        code,
        redirect_uri: redirectUri(),
        code_verifier: verifier,
      }),
    })
  } catch {
    clearPartnerSession()
    throw new Error('登录服务暂时无法连接，请检查网络后重试。')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => undefined) as { error?: string; error_description?: string } | undefined
    clearPartnerSession()
    throw new Error(loginFailureMessage(body?.error ?? (body?.error_description ? 'invalid_grant' : null), body?.error_description))
  }

  let body: { access_token?: unknown } | null
  try {
    body = await response.json()
  } catch {
    clearPartnerSession()
    throw new Error('登录响应无法读取，请重新登录。')
  }
  if (typeof body?.access_token !== 'string' || !body.access_token.trim()) {
    clearPartnerSession()
    throw new Error('登录响应缺少访问令牌。')
  }

  sessionStorage.setItem(tokenKey, body.access_token)
  sessionStorage.removeItem(verifierKey)
  sessionStorage.removeItem(stateKey)
  window.history.replaceState({}, document.title, window.location.pathname)
  return true
}

interface PublicResponse<T> {
  success: boolean
  data: T
  message?: string
}

async function api<T>(path: string, init: RequestInit = {}): Promise<PublicResponse<T>> {
  const token = accessToken()
  if (!token) throw new Error('请先登录合作方账号。')

  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  })

  if (response.status === 401) {
    logout()
    throw new Error('合作方会话已失效，请重新登录。')
  }
  const body = await response.json().catch(() => undefined) as PublicResponse<T> | undefined
  if (!response.ok || body?.success !== true) {
    const fallback = response.ok ? '请求响应无法读取，请重试。' : `请求失败（${response.status}）。`
    throw new Error(typeof body?.message === 'string' && body.message ? body.message : fallback)
  }
  return body
}

export function getPartnerSession() {
  return api<PartnerSession>('/api/public/v1/session')
}

export function searchProjects(name: string, location: string, signal?: AbortSignal) {
  return api<{ items: PublicProject[] }>('/api/public/v1/projects/search', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: name || undefined,
      location: location || undefined,
      page: 1,
    }),
  })
}
