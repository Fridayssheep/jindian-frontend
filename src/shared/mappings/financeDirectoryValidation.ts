/** 目录维护及内联补建共用的输入规则；不决定目录范围或财务权限。 */
export function financeDirectoryNameErrors(name: string, label: string): Record<string, string> {
  return name.trim() ? {} : { name: `请填写${label}` }
}

export function financeDirectoryBankErrors(
  form: { accountName: string; bankName: string; accountNumber: string; accountAttribute?: string | null; accountHolder?: string | null },
  options: { editing?: boolean; classification?: boolean; numberKey?: string } = {},
): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!form.accountName.trim()) errors.accountName = '请填写账户名称'
  if (!form.bankName.trim()) errors.bankName = '请填写开户银行'
  if (form.accountNumber ? !/^\d{8,30}$/.test(form.accountNumber) : !options.editing)
    errors[options.numberKey || 'accountNumber'] = '请填写 8–30 位数字的完整银行账号'
  if (options.classification) {
    if (!['BASIC', 'GENERAL', 'PRIVATE_RESERVE'].includes(form.accountAttribute || '')) errors.accountAttribute = '请选择账户类型'
    if (form.accountAttribute === 'PRIVATE_RESERVE' && !form.accountHolder?.trim()) errors.accountHolder = '请填写私人账户持有人'
  }
  return errors
}
