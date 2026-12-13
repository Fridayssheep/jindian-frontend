import { statusLabel } from '../labels/statusCatalog'

export function normalizeBankAccountNumber(value: string): string {
  return value.replace(/\s+/g, '')
}

// 让 Element Plus 的显示值与表单模型都使用去空格后的账号。
export const bankAccountNumberInput = {
  formatter: normalizeBankAccountNumber,
  parser: normalizeBankAccountNumber,
}

export function ownerBankAccountFields({ accountName, bankName, maskedAccountNumber }: {
  accountName: string
  bankName: string
  maskedAccountNumber: string
}) {
  return { accountName, bankName, maskedAccountNumber }
}

export interface FinanceBankAccountClassification {
  accountName: string
  bankName: string
  maskedAccountNumber: string
  status?: string
  accountAttribute?: string | null
  accountHolder?: string | null
}

/** 接口返回脱敏账号；后端确认时重读完整账号及当前业务规则。 */
export function financeBankAccountIssue(account: FinanceBankAccountClassification | undefined): string {
  if (!account || account.status !== 'ACTIVE') return '账户已停用或当前单据不可用'
  if (!account.accountName?.trim() || !account.bankName?.trim() || !/^(?:\d{8,30}|\*{4}\d{4})$/.test(account.maskedAccountNumber)) return '账户资料待补齐'
  if (!['BASIC', 'GENERAL', 'PRIVATE_RESERVE'].includes(account.accountAttribute || '')) return '账户类型待补齐'
  if (account.accountAttribute === 'PRIVATE_RESERVE' && !account.accountHolder?.trim()) return '私人账户持有人待补齐'
  return ''
}

export function financeBankAccountTypeLabel(account: FinanceBankAccountClassification): string {
  const type = statusLabel('finance.bankAccountType', account.accountAttribute, '账户类型待补齐')
  return account.accountAttribute === 'PRIVATE_RESERVE' && account.accountHolder?.trim()
    ? `${type} · ${account.accountHolder.trim()}` : type
}

/** 分类只决定目录展示；候选与账户使用权限仍由所属受保护接口提供。 */
export function groupFinanceBankAccounts<T extends FinanceBankAccountClassification>(accounts: readonly T[]) {
  return ['BASIC', 'GENERAL', 'PRIVATE_RESERVE', ''].map(attribute => ({
    attribute,
    label: statusLabel('finance.bankAccountType', attribute, '账户类型待补齐'),
    accounts: accounts.filter(account => attribute
      ? account.accountAttribute === attribute
      : !['BASIC', 'GENERAL', 'PRIVATE_RESERVE'].includes(account.accountAttribute || '')),
  })).filter(group => group.accounts.length)
}
