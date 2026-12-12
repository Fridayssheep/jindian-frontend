export interface EntrustmentInviteContext {
  departmentName: string
  expiresAt: string
}

export interface ExternalEntrustmentTemplate {
  fields: Record<string, string>
  qualifications: Array<{ name?: string; level?: string }>
  costEstimates: Array<{ scope?: string; definition?: string; amount?: string }>
}

export interface ExternalEntrustmentInput {
  reporterName: string
  reporterPhone: string
  ownerUnitName?: string
  projectInputMode: 'DECLARED_NEW'
  declaredProjectName: string
  projectLocation?: string
  projectAmount?: string
  registrationUrl?: string
  registrationDeadline?: string
  openingDeadline?: string
  template?: ExternalEntrustmentTemplate
}

export interface ExternalEntrustmentReceipt {
  receiptId: string
  submittedAt: string
}

export class ExternalEntrustmentError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export function readEntrustmentInvite(pathname: string): string | null {
  return /^\/e\/([A-Za-z0-9_-]{8,10}|preview)\/?$/.exec(pathname)?.[1] ?? null
}

export function formatExternalTime(value?: string): string {
  if (!value || Number.isNaN(new Date(value).getTime())) return ''
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value))
}

const prefix = import.meta.env.PUBLIC_API_BASE_URL ? `${import.meta.env.PUBLIC_API_BASE_URL}/api/public/tender` : '/api/public/tender'

async function request<T>(path: string, shortCode: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  headers.set('X-Entrustment-Invite', shortCode)
  const response = await fetch(`${prefix}${path}`, {
    ...init,
    headers,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    redirect: 'error',
  }).catch((error: unknown) => {
    if (init.signal?.aborted) throw error
    throw new ExternalEntrustmentError(0, '暂时无法连接，请检查网络后重试。')
  })
  if (response.ok) {
    return response.json().catch(() => {
      throw new ExternalEntrustmentError(0, '暂时无法读取服务响应，请重试。')
    }) as Promise<T>
  }
  const messages: Record<number, string> = {
    400: '请核对填写内容后重试。',
    401: '委托链接不可用，请联系发给您链接的工作人员。',
    403: '委托链接不可用，请联系发给您链接的工作人员。',
    404: '委托链接不可用，请联系发给您链接的工作人员。',
    409: '暂时无法确认提交结果，请先联系工作人员核实是否收到，再决定是否重新提交。',
    410: '委托链接已失效，请联系工作人员获取新链接。',
    429: '操作过于频繁，请稍等后重试。',
  }
  throw new ExternalEntrustmentError(response.status, messages[response.status] ?? '服务暂不可用，请稍后重试。')
}

export function getEntrustmentContext(shortCode: string, signal: AbortSignal) {
  return request<EntrustmentInviteContext>('/context', shortCode, { signal })
}

export function submitExternalEntrustment(shortCode: string, input: ExternalEntrustmentInput, signal: AbortSignal) {
  return request<ExternalEntrustmentReceipt>('/entrustments', shortCode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })
}
