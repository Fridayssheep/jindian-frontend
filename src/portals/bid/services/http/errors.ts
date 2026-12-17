import { sameInternalQueryIdentity, shouldInvalidateInternalSession } from '../internalQueryCache'
import { internalIdentity, invalidateInternalSession } from '../identityaccess/sessionScope'
import type { InternalIdentity } from '../identityaccess/sessionScope'
import { FINANCE_ACCOUNT_SHARE_REVOKED_MESSAGE, isFinanceAccountShareRevokedError } from '../../../../shared/services/finance/accountShareError'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export function networkError(cause: unknown): Error {
  if (cause instanceof Error && cause.name === 'AbortError') return cause
  return new ApiError('无法连接内部业务服务，请检查网络或联系管理员后重试。', 0)
}

export async function responseError(response: Response, path: string, requestIdentity: InternalIdentity | null, signal?: AbortSignal | null): Promise<Error> {
  const body = await response.json().catch(() => undefined) as { message?: string; error?: string; detail?: string; requestId?: string } | undefined
  signal?.throwIfAborted()
  const rawMessage = body?.message || body?.detail || body?.error
  const message = rawMessage && /[\u4e00-\u9fff]/.test(rawMessage) ? rawMessage : `请求失败（${response.status}）`
  const pathWithoutQuery = path.split('?')[0]
  const isSettlementPath = pathWithoutQuery === '/finance/settlement-previews' || pathWithoutQuery.startsWith('/finance/settlement-previews/') || pathWithoutQuery === '/finance/settlement-snapshots' || pathWithoutQuery.startsWith('/finance/settlement-snapshots/')
  if (response.status === 404 && isSettlementPath) return new ApiError('结算计算快照接口尚未接入当前服务。', response.status)
  if (response.status === 400 && (pathWithoutQuery === '/tender/projects' || pathWithoutQuery === '/tender/projects/candidates')) return new ApiError(body?.message || '查询条件不完整，请补充项目名称或查询范围。', response.status)
  if (response.status >= 500) {
    // 5xx 保留服务端给出的中文原因与错误编号，便于经办人对照后端堆栈；编号只展示一次。
    const raw = message === `请求失败（${response.status}）` ? '服务暂时不可用，请稍后重试。' : message
    const reason = body?.requestId
      ? raw.replace(new RegExp(`[；;，,]?\\s*错误编号[：:]\\s*${body.requestId}`), '')
      : raw
    return new ApiError(body?.requestId ? `${reason}（错误编号：${body.requestId}）` : reason, response.status)
  }
  if ((response.status === 401 || response.status === 403) && pathWithoutQuery === '/auth/me' && requestIdentity === null) {
    return new ApiError('当前尚未登录。', response.status)
  }
  if ((response.status === 401 || response.status === 403) && pathWithoutQuery === '/auth/login') {
    return new ApiError('账号或密码错误。', response.status)
  }
  if (shouldInvalidateInternalSession(response.status)) {
    if (sameInternalQueryIdentity(requestIdentity, internalIdentity.value)) await invalidateInternalSession(requestIdentity)
    return new ApiError('登录状态已失效，请重新登录。', response.status)
  }
  if (response.status === 403 && (pathWithoutQuery === '/auth/me' || pathWithoutQuery === '/auth/me/password')) return new ApiError(message, response.status)
  // 账户共享撤销是后端明确的账户范围事实，必须保留原始提示供办理人重新选卡；
  // 其他财务 403 仍走各自的权限文案，不能混为一谈。
  if (isFinanceAccountShareRevokedError({ status: response.status, message: rawMessage })) {
    return new ApiError(rawMessage || FINANCE_ACCOUNT_SHARE_REVOKED_MESSAGE, response.status)
  }
  if (response.status === 403 && path.startsWith('/tender/entrustments/') && path.endsWith('/details')) return new ApiError('当前账号没有权限读取该委托草稿。', response.status)
  if (response.status === 403 && path.startsWith('/tender/entrustments/')) return new ApiError('当前账号没有权限访问该委托。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/tender/external-links' || pathWithoutQuery.startsWith('/tender/external-links/'))) {
    return new ApiError(message === '请求失败（403）' ? '当前账号无权管理该部门的客户链接。' : message, response.status)
  }
  if (response.status === 403 && (pathWithoutQuery === '/tender/projects' || pathWithoutQuery === '/tender/projects/candidates')) return new ApiError('当前账号没有权限查看项目库数据。', response.status)
  if (response.status === 403 && /^\/tender\/cases\/[^/]+\/rename$/.test(pathWithoutQuery)) return new ApiError(message === `请求失败（${response.status}）` ? '当前账号无权修改此投标任务名称。' : message, response.status)
  if (response.status === 403 && /^\/tender\/cases\/[^/]+\/working-details$/.test(pathWithoutQuery)) return new ApiError('当前账号无权修改此投标任务资料。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/tender/cases' || pathWithoutQuery.startsWith('/tender/cases/'))) return new ApiError('当前账号没有权限读取该一级任务。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/tender/tasks' || pathWithoutQuery.startsWith('/tender/tasks/'))) return new ApiError('当前账号没有权限读取该投标任务。', response.status)
  if (response.status === 403 && pathWithoutQuery === '/tender/task-scheduling-requests') return new ApiError(message === '请求失败（403）' ? '当前账号没有权限调整该投标任务的分配。' : message, response.status)
  if (response.status === 403 && (pathWithoutQuery === '/tender/filing-tasks' || pathWithoutQuery.startsWith('/tender/filing-tasks/'))) return new ApiError('当前账号没有权限读取该项目建档待办。', response.status)
  if (response.status === 403 && pathWithoutQuery === '/finance/subjects') return new ApiError('当前账号未配置可用的财务主体范围，请联系管理员配置主体和部门授权。', response.status)
  if (response.status === 403 && pathWithoutQuery.startsWith('/finance/payee-persons')) return new ApiError(body?.message || body?.detail || '个人收款档案维护权限已变化，请联系本部门财务维护。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/finance/payment-requests' || pathWithoutQuery.startsWith('/finance/payment-requests/'))) return new ApiError(body?.message || body?.detail || '当前账号没有办理此请款的权限。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/finance/income-records' || pathWithoutQuery.startsWith('/finance/income-records/'))) return new ApiError(body?.message || body?.detail || '当前账号没有办理此收款的权限。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/finance/system-ledger' || pathWithoutQuery.startsWith('/finance/system-ledger-'))) return new ApiError('当前账号没有系统流水台账权限，请联系管理员确认财务数据范围。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/finance/events' || pathWithoutQuery.startsWith('/finance/events/'))) return new ApiError('当前账号没有财务事件台账权限，请联系管理员配置财务事件查看范围。', response.status)
  if (response.status === 403 && pathWithoutQuery.startsWith('/finance/obligations')) return new ApiError('当前账号没有主体账户往来台账权限，请联系管理员确认财务数据范围。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/finance/settlement-previews' || pathWithoutQuery.startsWith('/finance/settlement-previews/'))) return new ApiError('当前账号没有结算预览权限，或来源数据不在授权主体、部门范围内。', response.status)
  if (response.status === 403 && (pathWithoutQuery === '/finance/settlement-snapshots' || pathWithoutQuery.startsWith('/finance/settlement-snapshots/'))) return new ApiError('当前账号没有结算快照权限，或快照数据不在授权主体、部门范围内。', response.status)
  if (response.status === 409 && isSettlementPath) return new ApiError('结算快照版本已变化，请刷新后重试。', response.status)
  // 文件柜授权由服务端逐对象判定；保留服务端中文原因，不用项目库兜底文案覆盖。
  if (response.status === 403 && (pathWithoutQuery.startsWith('/documents') || pathWithoutQuery.startsWith('/document-versions'))) {
    return new ApiError(message === `请求失败（${response.status}）` ? '当前账号没有办理该文件柜操作的权限。' : message, response.status)
  }
  if (response.status === 403) return new ApiError('当前账号没有权限查询内部项目。', response.status)
  if (response.status === 409 && path.startsWith('/tender/entrustments/')) return new ApiError(body?.message || body?.detail || '委托状态或版本已变化，请刷新后重试。', response.status)
  return new ApiError(message, response.status)
}

export function isInternalTenderVersionConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409
}
