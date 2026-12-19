import type { FinancePlanRecord } from '../../../src/shared/services/finance/financePlanLifecycle'
/** 金额统一用整数元计算，页面以万元展示。 */
export type Book = '运营中心' | '品牌公司'
export type Party = Book | '挂靠公司' | '商务部'
export interface Allocation { sourceId: string; direction: 'receivable' | 'payable'; amount: number }
export interface LedgerEntry {
  id: string; step: number; book: Book; party: Party
  receivable: number; payable: number; allocations: Allocation[]; note: string
}
export interface CashEntry { id: string; step: number; book: Book; income: number; expense: number; note: string }
export interface SupervisionTask {
  id: string; name: string; project: string; owner: string; affiliate: string; brand: string
  contract: number; completedStep: number; version: number; receipts: Record<number, string>; financePending?: FinancePlanRecord; financeHistory?: FinancePlanRecord[]
}
export interface TaskSnapshot { task: SupervisionTask; ledger: LedgerEntry[]; cash: CashEntry[] }
export interface Balance { book: Book; party: Party; receivable: number; payable: number }
export const steps = [
  { title: '挂靠交保证金', description: '运营账户收款 2，确认应付挂靠 2。', responsibility: '运营直接办理', action: '登记运营收款', evidence: '运营中心实际收款回单', confirmation: '运营收款已发生，按收款回单记录本次保证金与应付挂靠。' },
  { title: '品牌代交保证金', description: '品牌付业主 2；当前任务负责人确认后建立本方两笔往来；抵账单独办理。', responsibility: '品牌协作核验', action: '核验品牌代交', evidence: '外部通知与本方履行确认', confirmation: '当前任务负责人根据外部通知核实委托履行，再确认运营两笔往来；X01 抵账另行办理，本方无银行支出。' },
  { title: '运营支付第一笔成本', description: '运营实付 5，确认应收挂靠 5。', responsibility: '运营直接办理', action: '登记运营付款', evidence: '运营中心实际付款回单', confirmation: '运营付款已发生，按付款回单记录第一笔成本与应收挂靠。' },
  { title: '品牌支付第二笔成本', description: '品牌实付 5，确认运营应付品牌、应收挂靠各 5。', responsibility: '品牌协作核验', action: '核验品牌垫款', evidence: '外部通知与本方履行确认', confirmation: '核验品牌已垫付的第二笔成本；运营只确认对应往来，不再次支付该笔成本。' },
  { title: '品牌收到业主回款', description: '品牌收款 50，按约定分账；运营应收品牌 45。', responsibility: '品牌协作核验', action: '核验回款分账', evidence: '外部到账通知与分账确认', confirmation: '核验品牌收到业主回款 50 及分账结果；应收品牌 45 不代表运营银行已到账。' },
  { title: '往来抵账', description: '保证金 2、品牌垫款 7、挂靠成本 10 分别确认抵账，无银行收付。', responsibility: '双方抵账确认', action: '确认双方抵账', evidence: '双方抵账确认凭证', confirmation: '确认原流水、往来主体和核销金额；此步只抵账，不生成任何银行收付。' },
  { title: '品牌代付挂靠结算款', description: '当前任务负责人确认品牌代付 17.5 后核销本方原往来；保留挂靠留款 10。', responsibility: '品牌协作核验', action: '核验品牌代付', evidence: '外部通知与本方原往来处理依据', confirmation: '依据外部通知确认同一笔 17.5 代付，运营只核销 X04、X05；品牌银行与 Y02 仅为案例参考。' },
] as const

const entry = (id: string, step: number, book: Book, party: Party, receivable: number, payable: number, note: string, allocations: Allocation[] = []): LedgerEntry => ({ id, step, book, party, receivable, payable, note, allocations })
const allocation = (sourceId: string, direction: Allocation['direction'], amount: number): Allocation => ({ sourceId, direction, amount })
/** 用户 2026-10-22 提供的阶段结算案例；分成以本次回款 50 万为基数。 */
export const scenarioLedger: LedgerEntry[] = [
  entry('O01', 1, '运营中心', '挂靠公司', 0, 20000, '收到保证金，原应付 2。'),
  entry('O02', 2, '运营中心', '品牌公司', 0, 20000, '品牌代交保证金，原应付 2。'),
  entry('O03', 2, '运营中心', '挂靠公司', 20000, 0, '确认保证金代交，形成应收 2。'),
  entry('X01', 6, '运营中心', '挂靠公司', 0, 0, 'O03 应收抵 O01 应付，两笔清零。', [allocation('O03', 'receivable', 20000), allocation('O01', 'payable', 20000)]),
  entry('O04', 3, '运营中心', '挂靠公司', 50000, 0, '运营实际垫付第一笔成本，应收挂靠 5。'),
  entry('O05', 4, '运营中心', '品牌公司', 0, 50000, '品牌垫付第二笔成本，应付品牌 5。'),
  entry('O06', 4, '运营中心', '挂靠公司', 50000, 0, '第二笔成本归挂靠承担，应收挂靠 5。'),
  entry('O07', 5, '运营中心', '品牌公司', 450000, 0, '回款分账，品牌保留分成 5，余款应收品牌 45。'),
  entry('O08', 5, '运营中心', '商务部', 0, 25000, '商务分成 2.5 已确认，尚未支付。'),
  entry('O09', 5, '运营中心', '挂靠公司', 0, 375000, '挂靠回款分配份额，应付 37.5。'),
  entry('X02', 6, '运营中心', '品牌公司', 0, 0, 'O07 抵品牌垫款 O02、O05 共 7。', [allocation('O07', 'receivable', 70000), allocation('O02', 'payable', 20000), allocation('O05', 'payable', 50000)]),
  entry('X03', 6, '运营中心', '挂靠公司', 0, 0, 'O04、O06 成本应收抵 O09 应付共 10。', [allocation('O04', 'receivable', 50000), allocation('O06', 'receivable', 50000), allocation('O09', 'payable', 100000)]),
  entry('X04', 7, '运营中心', '品牌公司', 0, 0, '与 X05 为同一笔品牌代付，核销 O07 应收 17.5。', [allocation('O07', 'receivable', 175000)]),
  entry('X05', 7, '运营中心', '挂靠公司', 0, 0, '挂靠收到代付款，核销 O09 应付 17.5。', [allocation('O09', 'payable', 175000)]),
  entry('B01', 2, '品牌公司', '运营中心', 20000, 0, '代运营交保证金，形成应收 2。'),
  entry('B02', 4, '品牌公司', '运营中心', 50000, 0, '代运营垫第二笔成本，形成应收 5。'),
  entry('B03', 5, '品牌公司', '运营中心', 0, 450000, '收到业主回款，保留品牌分成，余额应付运营。'),
  entry('Y01', 6, '品牌公司', '运营中心', 0, 0, '对应 X02，B01、B02 抵 B03 共 7。', [allocation('B01', 'receivable', 20000), allocation('B02', 'receivable', 50000), allocation('B03', 'payable', 70000)]),
  entry('Y02', 7, '品牌公司', '运营中心', 0, 0, '对应 X04、X05，同笔代付核销 B03 应付 17.5。', [allocation('B03', 'payable', 175000)]),
]
export const scenarioCash: CashEntry[] = [
  { id: 'C01', step: 1, book: '运营中心', income: 20000, expense: 0, note: '挂靠交保证金' },
  { id: 'C02', step: 2, book: '品牌公司', income: 0, expense: 20000, note: '品牌代交保证金' },
  { id: 'C03', step: 3, book: '运营中心', income: 0, expense: 50000, note: '运营支付第一笔成本' },
  { id: 'C04', step: 4, book: '品牌公司', income: 0, expense: 50000, note: '品牌支付第二笔成本' },
  { id: 'C05', step: 5, book: '品牌公司', income: 500000, expense: 0, note: '品牌收到业主回款' },
  { id: 'C07', step: 7, book: '品牌公司', income: 0, expense: 175000, note: '品牌代运营付挂靠结算款（同一付款）' },
]
export const money = (yuan: number) => (yuan / 10000).toLocaleString('zh-CN', { maximumFractionDigits: 4 })
export const writtenOff = (row: LedgerEntry, direction: Allocation['direction']) => row.allocations.filter(item => item.direction === direction).reduce((sum, item) => sum + item.amount, 0)

/** 原流水余额单独按关联累计算，不以主体净额代替可核销金额。 */
export function sourceBalance(source: LedgerEntry, ledger: LedgerEntry[], direction: Allocation['direction']) {
  const consumed = ledger.reduce((sum, row) => sum + row.allocations.filter(item => item.sourceId === source.id && item.direction === direction).reduce((subtotal, item) => subtotal + item.amount, 0), 0)
  return source[direction] - consumed
}

export function balances(ledger: LedgerEntry[]): Balance[] {
  const result = new Map<string, Balance>()
  for (const row of ledger) {
    const key = `${row.book}:${row.party}`
    const balance = result.get(key) || { book: row.book, party: row.party, receivable: 0, payable: 0 }
    balance.receivable += row.receivable - writtenOff(row, 'receivable')
    balance.payable += row.payable - writtenOff(row, 'payable')
    result.set(key, balance)
  }
  return [...result.values()]
}

export function bankRows(cash: CashEntry[], completedStep: number) {
  let operationsBalance = 0, brandBalance = 0
  return steps.slice(0, completedStep).map((step, index) => {
    const rows = cash.filter(row => row.step === index + 1)
    const sum = (book: Book, field: 'income' | 'expense') => rows.filter(row => row.book === book).reduce((total, row) => total + row[field], 0)
    const operationsIncome = sum('运营中心', 'income'), operationsExpense = sum('运营中心', 'expense')
    const brandIncome = sum('品牌公司', 'income'), brandExpense = sum('品牌公司', 'expense')
    operationsBalance += operationsIncome - operationsExpense
    brandBalance += brandIncome - brandExpense
    return { step: index + 1, title: step.title, operationsIncome, operationsExpense, operationsBalance, brandIncome, brandExpense, brandBalance }
  })
}

/** 确认前验证核销关联、同主体同方向原流水、累计金额上限。 */
export function validateLedger(ledger: LedgerEntry[]) {
  const ids = new Set<string>(), used = new Map<string, number>()
  for (const row of [...ledger].sort((a, b) => a.step - b.step)) {
    if (ids.has(row.id)) throw new Error('流水编号重复，无法确认。')
    ids.add(row.id)
    for (const item of row.allocations) {
      const source = ledger.find(candidate => candidate.id === item.sourceId)
      if (!source || !ids.has(source.id) || source === row || source.book !== row.book || source.party !== row.party || !Number.isSafeInteger(item.amount) || item.amount <= 0) throw new Error('核销必须关联本主体、本往来方已确认的原流水。')
      const key = `${source.id}:${item.direction}`
      const amount = (used.get(key) || 0) + item.amount
      if (amount > source[item.direction]) throw new Error('核销金额超过原流水可核销余额。')
      used.set(key, amount)
    }
  }
}
