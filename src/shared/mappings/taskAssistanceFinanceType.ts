import type { FinanceKind } from '../types/finance/FinanceModels'
export function taskAssistanceFinanceType(type: string, route?: string | null): { kind: FinanceKind; typeCode: string; action: string } | null {
  if (['GENERAL', 'EXPENSE_REIMBURSEMENT'].includes(type) && route === 'PROJECT_COST_BRAND_PAYS') return { kind: 'PAYMENT', typeCode: 'PAYMENT_REQUEST', action: 'CREATE_PAYMENT' }
  if (type === 'SUPERVISION_PERFORMANCE_BOND_PAYMENT') return { kind: 'PAYMENT', typeCode: 'PAYMENT_REQUEST', action: 'CREATE_PAYMENT' }
  if (type === 'BOND_PAYMENT') return { kind: 'PAYMENT', typeCode: 'BID_BOND', action: 'CREATE_PAYMENT' }
  if (type === 'BOND_REFUND') return { kind: 'INCOME', typeCode: 'BID_BOND_RETURN', action: 'CREATE_RECEIPT' }
  if (type === 'COMMISSION_COLLECTION') return { kind: 'INCOME', typeCode: 'BID_COMMISSION_INCOME', action: 'CREATE_RECEIPT' }
  return null
}
