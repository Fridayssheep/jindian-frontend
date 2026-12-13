/**
 * 后端统一返回的账户共享撤销提示。只按 403 + 两个关键短语识别，
 * 不能把任意 403（例如无单据权限）当成账户撤权并清空经办人的选卡。
 */
export const FINANCE_ACCOUNT_SHARE_REVOKED_MESSAGE = '账户共享已撤销或范围已变化，请刷新账户列表并重新选择银行卡'

function normalizedMessages(error: unknown): string[] {
  if (!error || typeof error !== 'object') return []
  const source = error as { message?: unknown; detail?: unknown; error?: unknown }
  return [source.message, source.detail, source.error]
    .filter((value): value is string => typeof value === 'string')
    .map(value => value.replace(/\s+/g, ''))
}

export function isFinanceAccountShareRevokedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  if (Number((error as { status?: unknown }).status) !== 403) return false
  return normalizedMessages(error).some(message =>
    message.includes('账户共享已撤销或范围已变化') && message.includes('重新选择银行卡'))
}
