import { normalizeBankAccountNumber } from './financeBankAccount'
import type {
  FinancePayeeBankAccount,
  FinancePayeeSelectionFields,
  FinancePayeeType,
  FinancePersonalPayee,
  FinanceUnitCategory,
  FinanceUnitDirectoryAccountCategory,
  FinanceUnitPayeeOption,
} from '../types/finance/FinancePayee'

export const FINANCE_PAYEE_TYPES: Array<{ value: FinancePayeeType; label: string }> = [
  { value: 'APPLICANT', label: '报销人员本人' },
  { value: 'PERSON', label: '其他个人' },
  { value: 'UNIT', label: '单位' },
]

export const FINANCE_UNIT_CATEGORIES: Array<{ value: FinanceUnitCategory; label: string }> = [
  { value: 'AGENT', label: '承揽方／品牌公司' },
  { value: 'CUSTOMER', label: '客户' },
  { value: 'OWNER', label: '业主单位' },
  { value: 'DEPARTMENT', label: '内部部门' },
]

export function emptyFinancePayeeSelection(): FinancePayeeSelectionFields {
  return {
    payeeType: '', payeeName: '', payeePersonId: '', personalPayeeId: '',
    payeeAccountReferenceId: '', payeeAccountVersion: '',
    payeeCounterpartyCategory: '', payeeCounterpartyObjectId: '', payeeCounterpartySubjectId: '',
    payeeAccountName: '', payeeBankCard: '', payeeBankName: '', payeeAccountAttribute: '', payeeAccountHolder: '',
  }
}

export function maskFinanceAccountNumber(value: unknown): string {
  const text = normalizeBankAccountNumber(String(value ?? ''))
  return /^\d{8,30}$/.test(text) ? `****${text.slice(-4)}` : text
}

export function financePayeeType(value: unknown): FinancePayeeType | '' {
  return FINANCE_PAYEE_TYPES.some(item => item.value === value) ? value as FinancePayeeType : ''
}

export function financeUnitCategory(value: unknown): FinanceUnitCategory | '' {
  return FINANCE_UNIT_CATEGORIES.some(item => item.value === value) ? value as FinanceUnitCategory : ''
}

export function readFinancePayeeSelection(details: Record<string, unknown> = {}, savedRecord = false): FinancePayeeSelectionFields {
  const type = financePayeeType(details.payeeType)
  const legacyCategory = financeUnitCategory(details.counterpartyCategory)
  const legacyObjectId = String(details.counterpartyObjectId || '')
  const accountReferenceId = String(details.payeeAccountReferenceId || '')
  const storedAccountNumber = String(details.payeeBankCard || details.payeeMaskedAccountNumber || '')
  const manualAccount = (type === 'UNIT' || type === 'PERSON') && !accountReferenceId.trim()
  const category = financeUnitCategory(details.payeeCounterpartyCategory ?? (type === 'UNIT' && !manualAccount ? legacyCategory : ''))
  const maskedSnapshot = savedRecord && manualAccount ? maskFinanceAccountNumber(storedAccountNumber) : ''
  return {
    payeeType: type,
    payeeName: String(details.payeeName || ''),
    payeePersonId: String(details.payeePersonId || ''),
    personalPayeeId: String(details.personalPayeeId || ''),
    payeeAccountReferenceId: accountReferenceId,
    payeeAccountVersion: readVersion(details.payeeAccountVersion),
    payeeCounterpartyCategory: category,
    payeeCounterpartyObjectId: String(details.payeeCounterpartyObjectId ?? (type === 'UNIT' && !manualAccount ? legacyObjectId : '')),
    payeeCounterpartySubjectId: String(details.payeeCounterpartySubjectId || ''),
    payeeAccountName: String(details.payeeAccountName || ''),
    payeeBankCard: manualAccount && !savedRecord ? normalizeBankAccountNumber(storedAccountNumber) : maskFinanceAccountNumber(storedAccountNumber),
    storedPayeeBankCard: /^\*{4}\d{4}$/.test(maskedSnapshot) ? maskedSnapshot : '',
    payeeBankName: String(details.payeeBankName || ''),
    payeeAccountAttribute: category === 'OWNER' ? '' : String(details.payeeAccountAttribute || ''),
    payeeAccountHolder: category === 'OWNER' ? '' : String(details.payeeAccountHolder || ''),
  }
}

function readVersion(value: unknown): number | '' {
  if (value === null || value === undefined || value === '') return ''
  const version = Number(value)
  return Number.isInteger(version) && version >= 0 ? version : ''
}

export function isPersonalFinancePayee(type: FinancePayeeType | ''): type is 'APPLICANT' | 'PERSON' {
  return type === 'APPLICANT' || type === 'PERSON'
}

export function financePayeeAccountVersion(fields: FinancePayeeSelectionFields): number | null {
  return typeof fields.payeeAccountVersion === 'number' && Number.isInteger(fields.payeeAccountVersion)
    && fields.payeeAccountVersion >= 0 ? fields.payeeAccountVersion : null
}

export function financePayeeSelectionComplete(fields: FinancePayeeSelectionFields): boolean {
  return Object.keys(financePayeeFieldErrors(fields)).length === 0
}

export function manualFinancePayeeAccount(fields: FinancePayeeSelectionFields): boolean {
  return (fields.payeeType === 'PERSON' || fields.payeeType === 'UNIT') && !fields.payeeAccountReferenceId?.trim()
}

export function financePayeeDisplayName(fields: FinancePayeeSelectionFields): string {
  if (manualFinancePayeeAccount(fields) && !fields.personalPayeeId?.trim() && !fields.payeeCounterpartyObjectId?.trim())
    return fields.payeeAccountName?.trim() || ''
  return fields.payeeName?.trim() || ''
}

export function financeUnitDirectoryAccountCategory(category: FinanceUnitCategory | ''): category is FinanceUnitDirectoryAccountCategory {
  return category === 'AGENT' || category === 'CUSTOMER' || category === 'OWNER'
}

export function financePayeeAccountSaveLabel(fields: FinancePayeeSelectionFields, canMaintainPersonal: boolean | undefined, canMaintainUnit: boolean | undefined): string {
  if (!manualFinancePayeeAccount(fields)) return ''
  if (canMaintainPersonal && fields.payeeType === 'PERSON' && fields.personalPayeeId) return '保存为个人银行卡'
  if (canMaintainUnit && fields.payeeType === 'UNIT' && fields.payeeCounterpartyObjectId && financeUnitDirectoryAccountCategory(fields.payeeCounterpartyCategory)) return '保存为单位收款账户'
  return ''
}

/** 目录卡校验引用版本，手填账户校验完整账号或已保存单据中的原尾号。 */
export function financePayeeFieldErrors(fields: FinancePayeeSelectionFields): Record<string, string> {
  const errors: Record<string, string> = {}
  const hasAccount = Boolean(fields.payeeAccountReferenceId?.trim())
  if (!financePayeeType(fields.payeeType)) errors.payeeType = '请选择收款对象类型'
  else if (isPersonalFinancePayee(fields.payeeType)) {
    if ((fields.payeeType === 'APPLICANT' || hasAccount || fields.personalPayeeId?.trim() || fields.payeePersonId?.trim())
      && (!fields.personalPayeeId?.trim() || !fields.payeePersonId?.trim() || !fields.payeeName?.trim()))
      errors.personalPayeeId = '请选择资料完整的个人收款档案'
  } else {
    if ((hasAccount || fields.payeeCounterpartyCategory || fields.payeeCounterpartyObjectId?.trim())
      && (!financeUnitCategory(fields.payeeCounterpartyCategory)
        || !fields.payeeCounterpartyObjectId?.trim() || !fields.payeeName?.trim())) errors.payeeCounterpartyObjectId = '请选择有效的收款单位'
  }
  if (manualFinancePayeeAccount(fields)) {
    if (!fields.payeeAccountName?.trim()) errors.payeeAccountName = '请填写收款账户户名'
    const bankCard = normalizeBankAccountNumber(fields.payeeBankCard || '')
    if (!bankCard || (!/^\d{8,30}$/.test(bankCard) && bankCard !== fields.storedPayeeBankCard)) errors.payeeBankCard = '请输入完整的8至30位数字账号'
    if (!fields.payeeBankName?.trim()) errors.payeeBankName = '请填写开户银行'
  } else if (!fields.payeeAccountReferenceId?.trim()) errors.payeeAccountReferenceId = '请选择有效的收款银行卡'
  else {
    if (financePayeeAccountVersion(fields) === null) errors.payeeAccountReferenceId = '银行卡资料已失效，请重新选择'
    if (!fields.payeeAccountName?.trim()) errors.payeeAccountName = '所选银行卡缺少户名，请重新选择或维护'
    if (!fields.payeeBankCard?.trim()) errors.payeeBankCard = '所选银行卡缺少账号，请重新选择或维护'
    if (!fields.payeeBankName?.trim()) errors.payeeBankName = '所选银行卡缺少开户银行，请重新选择或维护'
    if (errors.payeeAccountName || errors.payeeBankCard || errors.payeeBankName)
      errors.payeeAccountReferenceId = '所选银行卡资料不完整，请重新选择或维护'
  }
  return errors
}

/** 旧调用方的未完成项展示；新表单采用 financePayeeFieldErrors 就地校验。 */
export function financePayeeMissingItems(fields: FinancePayeeSelectionFields): string[] {
  return [...new Set(Object.values(financePayeeFieldErrors(fields)))]
}

const PAYEE_DETAIL_KEYS = [
  'payeeType', 'payeeName', 'payeePersonId', 'personalPayeeId',
  'payeeAccountReferenceId', 'payeeAccountVersion',
  'payeeCounterpartyCategory', 'payeeCounterpartyObjectId', 'payeeCounterpartySubjectId',
  'payeeAccountName', 'payeeBankCard', 'payeeBankName', 'payeeAccountAttribute', 'payeeAccountHolder',
] as const

/** 生成当前对象类型的稳定引用；切换类型后不得把上一类型的档案或单位引用带入。 */
export function financePayeeDetails(fields: FinancePayeeSelectionFields): Record<string, unknown> {
  const payeeName = financePayeeDisplayName(fields)
  const accountName = String(fields.payeeAccountName || '').trim()
  const bankCard = normalizeBankAccountNumber(fields.payeeBankCard || '')
  const bankName = String(fields.payeeBankName || '').trim()
  const details: Record<string, unknown> = {
    payeeType: fields.payeeType,
    payeeName,
    payeeAccountReferenceId: String(fields.payeeAccountReferenceId || '').trim(),
    payeeAccountName: accountName,
    payeeBankCard: manualFinancePayeeAccount(fields) ? bankCard : maskFinanceAccountNumber(bankCard),
    payeeBankName: bankName,
    ...(fields.payeeCounterpartyCategory === 'OWNER' ? {} : {
      payeeAccountAttribute: fields.payeeAccountAttribute || '',
      payeeAccountHolder: String(fields.payeeAccountHolder || '').trim(),
    }),
  }
  const version = financePayeeAccountVersion(fields)
  if (version !== null) details.payeeAccountVersion = version
  if (isPersonalFinancePayee(fields.payeeType)) {
    details.personalPayeeId = String(fields.personalPayeeId || '').trim()
    details.payeePersonId = String(fields.payeePersonId || '').trim()
  }
  else if (fields.payeeType === 'UNIT') {
    details.payeeCounterpartyCategory = fields.payeeCounterpartyCategory
    details.payeeCounterpartyObjectId = String(fields.payeeCounterpartyObjectId || '').trim()
    if (String(fields.payeeCounterpartySubjectId || '').trim()) details.payeeCounterpartySubjectId = String(fields.payeeCounterpartySubjectId || '').trim()
  }
  return details
}

export function applyFinancePayeeDetails(target: Record<string, unknown>, fields: FinancePayeeSelectionFields): Record<string, unknown> {
  PAYEE_DETAIL_KEYS.forEach(key => { delete target[key] })
  return Object.assign(target, financePayeeDetails(fields))
}

export function clearFinancePayeeAccount(fields: FinancePayeeSelectionFields): void {
  fields.payeeAccountReferenceId = ''
  fields.payeeAccountVersion = ''
  fields.payeeAccountName = ''
  fields.payeeBankCard = ''
  fields.payeeBankName = ''
  fields.payeeAccountAttribute = ''
  fields.payeeAccountHolder = ''
  fields.storedPayeeBankCard = ''
}

export function clearFinancePersonalSelection(fields: FinancePayeeSelectionFields): void {
  fields.payeePersonId = ''
  fields.personalPayeeId = ''
}

export function clearFinancePayeeObject(fields: FinancePayeeSelectionFields): void {
  clearAccountForPayeeChange(fields)
  clearFinancePersonalSelection(fields)
  clearFinanceUnitSelection(fields)
  fields.payeeName = ''
}

function clearAccountForPayeeChange(fields: FinancePayeeSelectionFields): void {
  if (!manualFinancePayeeAccount(fields)) clearFinancePayeeAccount(fields)
  else if (fields.storedPayeeBankCard) {
    if (fields.payeeBankCard === fields.storedPayeeBankCard) fields.payeeBankCard = ''
    fields.storedPayeeBankCard = ''
  }
}

export function clearFinanceUnitSelection(fields: FinancePayeeSelectionFields): void {
  fields.payeeCounterpartyCategory = ''
  fields.payeeCounterpartyObjectId = ''
  fields.payeeCounterpartySubjectId = ''
}

export function changeFinancePayeeType(fields: FinancePayeeSelectionFields, type: FinancePayeeType | ''): void {
  fields.payeeType = type
  fields.payeeName = ''
  clearFinancePersonalSelection(fields)
  clearFinanceUnitSelection(fields)
  clearFinancePayeeAccount(fields)
}

/** APPLICANT 的档案查询以原申请人 personId 为准；姓名只用于展示。 */
export function applicantFinancePayee(payees: readonly FinancePersonalPayee[], personId: string): FinancePersonalPayee | undefined {
  const expected = personId.trim()
  if (!expected) return undefined
  return payees.find(payee => payee.personId === expected && (!payee.status || payee.status === 'ACTIVE'))
}

export function applyApplicantIdentity(fields: FinancePayeeSelectionFields, personId: string, displayName: string): void {
  fields.payeePersonId = personId.trim()
  fields.payeeName = displayName.trim()
}

export function selectFinancePersonalPayee(fields: FinancePayeeSelectionFields, payee: FinancePersonalPayee): void {
  clearFinanceUnitSelection(fields)
  if (fields.personalPayeeId !== payee.payeeId) clearAccountForPayeeChange(fields)
  fields.payeeName = payee.displayName
  fields.payeePersonId = payee.personId
  fields.personalPayeeId = payee.payeeId
}

export function selectFinanceUnitCategory(fields: FinancePayeeSelectionFields, category: FinanceUnitCategory | ''): void {
  clearFinancePersonalSelection(fields)
  clearFinanceUnitSelection(fields)
  clearFinancePayeeAccount(fields)
  fields.payeeCounterpartyCategory = category
  fields.payeeName = ''
}

export function selectFinanceUnitObject(fields: FinancePayeeSelectionFields, option: FinanceUnitPayeeOption): void {
  clearFinancePersonalSelection(fields)
  if (fields.payeeCounterpartyCategory !== option.category || fields.payeeCounterpartyObjectId !== option.objectId) clearAccountForPayeeChange(fields)
  fields.payeeCounterpartyCategory = option.category
  fields.payeeCounterpartyObjectId = option.objectId
  fields.payeeCounterpartySubjectId = option.mapped === false ? '' : option.subjectId || ''
  fields.payeeName = option.name
}

export function selectFinancePayeeAccount(fields: FinancePayeeSelectionFields, account: FinancePayeeBankAccount): void {
  fields.storedPayeeBankCard = ''
  fields.payeeAccountReferenceId = account.accountReferenceId
  fields.payeeAccountVersion = account.version
  fields.payeeAccountName = account.accountName
  fields.payeeBankCard = maskFinanceAccountNumber(account.maskedAccountNumber)
  fields.payeeBankName = account.bankName
  fields.payeeAccountAttribute = fields.payeeCounterpartyCategory === 'OWNER' ? '' : account.accountAttribute || ''
  fields.payeeAccountHolder = fields.payeeCounterpartyCategory === 'OWNER' ? '' : account.accountHolder || ''
}
