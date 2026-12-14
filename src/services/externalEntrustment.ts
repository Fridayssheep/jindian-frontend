import type { ExternalEntrustmentTemplate } from '../shared/config/externalEntrustmentTemplate'

export interface EntrustmentInviteContext {
  departmentName: string
  expiresAt: string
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

export function readEntrustmentInvite({ pathname, search }: Pick<Location, 'pathname' | 'search'>): string | null {
  // 短链接保持原地址，查询参数不得将真实报备切换到演示流程。
  const shortCode = /^\/e\/([A-Za-z0-9_-]{8,10}|preview)\/?$/.exec(pathname)?.[1]
  if (shortCode) return shortCode
  if (!/^\/external[/-]entrustment\/?$/.test(pathname)) return null
  const query = new URLSearchParams(search)
  const invite = query.get('invite')
  if (invite) return /^(?:[A-Za-z0-9_-]{8,10}|preview)$/.test(invite) ? invite : null
  return query.get('mode') === 'demo' ? 'preview' : null
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

export function formatExternalTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value))
}

const prefix = '/api/public/tender'
const invalidResponse = () => new ExternalEntrustmentError(0, '暂时无法读取服务响应，请重试。')

async function request(path: string, shortCode: string, init: RequestInit): Promise<Record<string, unknown>> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  headers.set('X-Entrustment-Invite', shortCode)
  const response = await fetch(`${prefix}${path}`, {
    ...init,
    headers,
    mode: 'same-origin',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    redirect: 'error',
  }).catch((error: unknown) => {
    if (init.signal?.aborted) throw error
    throw new ExternalEntrustmentError(0, '暂时无法连接，请检查网络后重试。')
  })
  if (response.ok) {
    const result: unknown = await response.json().catch(() => { throw invalidResponse() })
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw invalidResponse()
    return result as Record<string, unknown>
  }
  const messages: Record<number, string> = {
    400: '请核对填写内容后重试。',
    401: '委托链接不可用，请联系发给您链接的工作人员。',
    403: '委托链接不可用，请联系发给您链接的工作人员。',
    404: '委托链接不可用，请联系发给您链接的工作人员。',
    409: '暂时无法确认提交结果，请先联系工作人员核实是否收到，再决定是否重新提交。',
    410: '委托链接已失效，请联系工作人员获取新链接。',
    413: '提交内容超过大小限制，请精简填写内容后重试。',
    429: '操作过于频繁，请稍等后重试。',
  }
  throw new ExternalEntrustmentError(response.status, messages[response.status] ?? '服务暂不可用，请稍后重试。')
}

export async function getEntrustmentContext(shortCode: string, signal: AbortSignal): Promise<EntrustmentInviteContext> {
  const { departmentName, expiresAt } = await request('/context', shortCode, { signal })
  if (typeof departmentName !== 'string' || !departmentName.trim() || !isTimestamp(expiresAt)) throw invalidResponse()
  return { departmentName, expiresAt }
}

export async function submitExternalEntrustment(shortCode: string, input: ExternalEntrustmentInput, signal: AbortSignal): Promise<ExternalEntrustmentReceipt> {
  const { receiptId, submittedAt } = await request('/entrustments', shortCode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })
  if (typeof receiptId !== 'string' || !receiptId.trim() || !isTimestamp(submittedAt)) throw invalidResponse()
  return { receiptId, submittedAt }
}
