import type { FinancePlanRecord } from '../../../shared/services/finance/financePlanLifecycle'
/** 品牌监理协作合成案例，金额用整数元；不读取投标或运营门户业务状态。 */
export interface BrandSupervisionAllocation { sourceId: string; direction: 'receivable' | 'payable'; amount: number }
export interface BrandSupervisionLedger {
  id: string; sourceStep: number; actionIndex: number; receivable: number; payable: number
  allocations: BrandSupervisionAllocation[]; note: string; counterpartReferences: string[]
}
export interface BrandSupervisionCash { id: string; actionIndex: number; sourceStep: number; income: number; expense: number; note: string }
export interface BrandSupervisionTask {
  id: string; name: string; project: string; operations: string; affiliate: string; owner: string
  completedActions: number; version: number; vouchers: Record<number, string>; financePending?: FinancePlanRecord; financeHistory?: FinancePlanRecord[]
}
export interface BrandSupervisionSnapshot { task: BrandSupervisionTask; ledger: BrandSupervisionLedger[]; cash: BrandSupervisionCash[] }
export const brandSupervisionActions = [
  { sourceStep: 2, title: '代运营交保证金', description: '品牌向业主支付 2 万元，形成应收运营中心 2 万元。', voucherLabel: '保证金付款回单编号', counterpart: '运营 O02 应付品牌 2；O03 与 O01 经确认抵账。' },
  { sourceStep: 4, title: '代运营垫付第二笔成本', description: '品牌支付成本 5 万元，形成应收运营中心 5 万元。', voucherLabel: '成本付款回单编号', counterpart: '运营 O05 应付品牌 5；O06 应收挂靠 5。' },
  { sourceStep: 5, title: '确认业主回款与分账', description: '品牌收款 50 万元，保留本次分成 5 万元，确认应付运营中心 45 万元。', voucherLabel: '业主回款回单编号', counterpart: '运营 O07 应收品牌 45；其他分配由运营中心核算。' },
  { sourceStep: 6, title: '确认垫款抵账', description: 'B01 应收 2＋B02 应收 5 抵 B03 应付 7；本次无银行收付。', voucherLabel: '双方抵账确认编号', counterpart: '对应运营 X02：O07 抵 O02＋O05 共 7。' },
  { sourceStep: 7, title: '代运营支付挂靠结算款', description: '品牌实付挂靠 17.5 万元，核销 B03 应付 17.5 万元；只记一笔银行支出。', voucherLabel: '代付结算银行回单编号', counterpart: '同一付款对应运营 X04 核销 O07、X05 核销 O09；品牌核销 Y02。' },
] as const
export const brandSupervisionLedger: BrandSupervisionLedger[] = [
  { id: 'B01', sourceStep: 2, actionIndex: 0, receivable: 20000, payable: 0, allocations: [], note: '代运营交保证金，应收运营中心 2。', counterpartReferences: ['O02'] },
  { id: 'B02', sourceStep: 4, actionIndex: 1, receivable: 50000, payable: 0, allocations: [], note: '代运营垫第二笔成本，应收运营中心 5。', counterpartReferences: ['O05'] },
  { id: 'B03', sourceStep: 5, actionIndex: 2, receivable: 0, payable: 450000, allocations: [], note: '收到业主回款 50，保留品牌分成 5，余额应付运营中心 45。', counterpartReferences: ['O07'] },
  { id: 'Y01', sourceStep: 6, actionIndex: 3, receivable: 0, payable: 0, allocations: [{ sourceId: 'B01', direction: 'receivable', amount: 20000 }, { sourceId: 'B02', direction: 'receivable', amount: 50000 }, { sourceId: 'B03', direction: 'payable', amount: 70000 }], note: '经双方确认，垫款应收 7 抵回款应付 7，垫款清零。', counterpartReferences: ['X02'] },
  { id: 'Y02', sourceStep: 7, actionIndex: 4, receivable: 0, payable: 0, allocations: [{ sourceId: 'B03', direction: 'payable', amount: 175000 }], note: '代运营付挂靠 17.5，核销 B03 应付 17.5，与运营两条核销为同一笔银行付款。', counterpartReferences: ['X04', 'X05'] },
]
export const brandSupervisionCash: BrandSupervisionCash[] = [
  { id: 'BC02', sourceStep: 2, actionIndex: 0, income: 0, expense: 20000, note: '品牌代运营向业主交保证金' },
  { id: 'BC04', sourceStep: 4, actionIndex: 1, income: 0, expense: 50000, note: '品牌代运营垫第二笔成本' },
  { id: 'BC05', sourceStep: 5, actionIndex: 2, income: 500000, expense: 0, note: '品牌收到业主回款' },
  { id: 'BC07', sourceStep: 7, actionIndex: 4, income: 0, expense: 175000, note: '品牌代运营向挂靠支付结算款（唯一付款）' },
]
export function supervisionMoney(amount: number) { return (amount / 10000).toLocaleString('zh-CN', { maximumFractionDigits: 4 }) }
export function brandWrittenOff(row: BrandSupervisionLedger, direction: 'receivable' | 'payable') { return row.allocations.filter(item => item.direction === direction).reduce((sum, item) => sum + item.amount, 0) }
export function brandSupervisionTotals(snapshot: BrandSupervisionSnapshot) {
  return {
    bank: snapshot.cash.reduce((sum, row) => sum + row.income - row.expense, 0),
    income: snapshot.cash.reduce((sum, row) => sum + row.income, 0),
    expense: snapshot.cash.reduce((sum, row) => sum + row.expense, 0),
    receivable: snapshot.ledger.reduce((sum, row) => sum + row.receivable - brandWrittenOff(row, 'receivable'), 0),
    payable: snapshot.ledger.reduce((sum, row) => sum + row.payable - brandWrittenOff(row, 'payable'), 0),
    share: snapshot.task.completedActions >= 3 ? 50000 : 0,
  }
}
export function brandBankRows(snapshot: BrandSupervisionSnapshot) {
  let balance = 0
  return brandSupervisionActions.slice(0, snapshot.task.completedActions).map((action, actionIndex) => {
    const cash = snapshot.cash.filter(row => row.actionIndex === actionIndex)
    const income = cash.reduce((sum, row) => sum + row.income, 0), expense = cash.reduce((sum, row) => sum + row.expense, 0)
    balance += income - expense
    return { sourceStep: action.sourceStep, title: action.title, income, expense, balance, reference: cash.map(row => row.id).join('、') || '无银行收付' }
  })
}
export function validateBrandSupervisionLedger(rows: BrandSupervisionLedger[]) {
  const confirmed = new Map<string, BrandSupervisionLedger>(), used = new Map<string, number>()
  for (const row of rows) {
    if (confirmed.has(row.id)) throw new Error('往来流水重复，不能重复记账。')
    for (const allocation of row.allocations) {
      const source = confirmed.get(allocation.sourceId)
      if (!source || !Number.isSafeInteger(allocation.amount) || allocation.amount <= 0) throw new Error('核销必须关联已确认原流水和有效金额。')
      const key = `${allocation.sourceId}:${allocation.direction}`, amount = (used.get(key) || 0) + allocation.amount
      if (amount > source[allocation.direction]) throw new Error('累计核销超过原流水可核销余额。')
      used.set(key, amount)
    }
    confirmed.set(row.id, row)
  }
}
