import type { FinanceSubjectDictionaryItem } from '../types/finance/FinanceSubjects'

export function financeSubjectLabel(details: Record<string, unknown> | undefined, level: 'PRIMARY' | 'SECONDARY', dictionaries: readonly FinanceSubjectDictionaryItem[] = []): string {
  const prefix = level === 'PRIMARY' ? 'financeCategory' : 'financeSubcategory'
  const value = String(details?.[prefix + 'Code'] || details?.[prefix] || '')
  const snapshot = String(details?.[prefix + 'Name'] || details?.[prefix + 'Label'] || details?.[prefix] || '')
  const type = level === 'PRIMARY' ? 'FIN_PAYMENT_CATEGORY' : 'FIN_PAYMENT_SUBCATEGORY'
  if (/[\u3400-\u9fff]/.test(snapshot)) return snapshot
  return dictionaries.find(item => item.type === type && (item.code === value || item.legacyValue === value || item.name === value))?.name
    || (/[\u3400-\u9fff]/.test(snapshot) ? snapshot : '未记录')
}


/** 旧科目仅在可编辑表单中转换；历史展示继续使用单据原快照。 */
const legacyAccountingPairs: Readonly<Record<string, readonly [string, string]>> = {
  'PREPAID_EXPENSE/PREPAID_EXPENSE_01': ['PREPAID_EXPENSE', ''],
  'BID_BOND/BID_BOND_OUTFLOW': ['CURRENT_ACCOUNT', 'CURRENT_ACCOUNT_01'],
  'BID_COLLABORATION/BID_COLLABORATION_OUTFLOW': ['CURRENT_ACCOUNT', 'CURRENT_ACCOUNT_02'],
  'BID_COST/BID_GUARANTEE_FEE': ['MAIN_COST', 'MAIN_COST_11'],
  'BID_COST/BID_REGISTRATION_FEE': ['MAIN_COST', 'MAIN_COST_19'],
  'BID_COST/BID_CA_FEE': ['MAIN_COST', 'MAIN_COST_20'],
  'BID_COST/BID_AGENCY_FEE': ['MAIN_COST', 'MAIN_COST_21'],
  'BID_COST/BID_TRANSACTION_FEE': ['MAIN_COST', 'MAIN_COST_22'],
  'BID_COST/BID_PRINTING_FEE': ['MAIN_COST', 'MAIN_COST_23'],
  'BID_COST/BID_OTHER_FEE': ['MAIN_COST', 'MAIN_COST_24'],
  'BID_COST/BID_SUPPORT_FEE': ['MAIN_COST', 'MAIN_COST_25'],
  'COMMISSION_SETTLEMENT/COMMISSION_SETTLEMENT_01': ['MAIN_COST', 'MAIN_COST_05'],
  'ADMIN_SALES_EXPENSE/ADMIN_SALES_EXPENSE_01': ['ADMIN_EXPENSE', 'ADMIN_EXPENSE_01'],
  'ADMIN_EXPENSE/ADMIN_EXPENSE_16': ['ADMIN_EXPENSE', 'ADMIN_EXPENSE_21'],
  'ADMIN_EXPENSE/ADMIN_EXPENSE_17': ['ADMIN_EXPENSE', 'ADMIN_EXPENSE_21'],
  'ADMIN_EXPENSE/ADMIN_EXPENSE_18': ['MAIN_COST', 'MAIN_COST_11'],
}
export function canonicalFinanceSubject(primary = '', secondary = ''): { primary: string; secondary: string } {
  const pair = legacyAccountingPairs[`${primary}/${secondary}`]
  const parent = ({ BID_COST: 'MAIN_COST', BID_BOND: 'CURRENT_ACCOUNT', BID_COLLABORATION: 'CURRENT_ACCOUNT', COMMISSION_SETTLEMENT: 'MAIN_COST' } as Record<string, string>)[primary]
  return pair ? { primary: pair[0], secondary: pair[1] } : { primary: parent || primary, secondary }
}
export function financeSubjectIsLeaf(primary: string): boolean { return primary === 'PREPAID_EXPENSE' }
export function financeSubjectPairMatches(expectedPrimary: string | undefined, expectedSecondary: string | undefined, primary: string | undefined, secondary: string | undefined): boolean {
  if (!expectedPrimary) return true
  const expected = canonicalFinanceSubject(expectedPrimary, expectedSecondary)
  const actual = canonicalFinanceSubject(primary, secondary)
  return (expected.primary === 'BID_COST' ? 'MAIN_COST' : expected.primary) === actual.primary
    && (!expectedSecondary || expectedSecondary === '*' || expected.secondary === actual.secondary)
}

export function financeSubjectDirectionAllowed(primary: string, secondary: string, kind?: 'PAYMENT' | 'RECEIPT' | 'INCOME'): boolean {
  if (!kind) return true
  const income = kind !== 'PAYMENT'
  if (primary === 'MAIN_REVENUE' && !income) return false
  if (['SALES_EXPENSE', 'ADMIN_EXPENSE', 'PREPAID_EXPENSE'].includes(primary) && income) return false
  if (primary === 'MAIN_COST' && secondary === 'MAIN_COST_26' && !income) return false
  if (primary === 'BID_COMMISSION' && secondary === 'BID_COMMISSION_INCOME' && !income) return false
  if (primary === 'FINANCE_EXPENSE' && secondary === 'FINANCE_EXPENSE_01' && income) return false
  return true
}
