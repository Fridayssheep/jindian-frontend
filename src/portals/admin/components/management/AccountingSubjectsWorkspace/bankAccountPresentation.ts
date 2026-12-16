/** 管理端银行卡只展示 **** 加末四位，任何来源字段都不直接渲染原文。 */
export function maskBankAccount(value: string | null | undefined) {
  const digits = String(value || '').replace(/\D/g, '')
  return `****${digits.slice(-4)}`
}

export function bankAccountTypeName(value: string | null | undefined) {
  return statusLabel('finance.bankAccountType', value, '类型待补齐')
}

export function bankShareStatusLabel(value: string) {
  return statusLabel('finance.accountDirectory', value)
}
import { statusLabel } from '../../../../../shared/labels/statusCatalog'
