/** 监理本方账簿演练。仅内存合成数据；不导入 HTTP、不读取品牌账簿。金额为整数分。 */
import { advanceFinancePlan, createFinancePlan, financeDemoActor, projectFinancePlan, type FinancePlanAction, type FinancePlanRecord } from '../../../src/shared/services/finance/financePlanLifecycle'
import { operationsTaskOwnerActor } from './supervisionService'
export type Execution = 'OWN_CASH' | 'EXTERNAL_PAYMENT' | 'EXTERNAL_RECEIPT'
export type Purpose = 'NEW_RESPONSIBILITY' | 'CLEAR_EXISTING'
export type Direction = '应收' | '应付'
export type Action = 'SUBMIT' | 'MANAGER_APPROVE' | 'PAY' | 'EXTERNAL_CONFIRM' | 'RETURN'
export interface Obligation {
  id: string; party: string; direction: Direction; original: number; remaining: number; reserved: number; available: number; source: string
}
export interface Registration {
  id: string; execution: Execution; purpose: Purpose; amount: number; basis: number; note: string; state: string; plan: FinancePlanRecord
  initiator: string; account: string; actions: { code: Action; label: string; actor: string }[]; history: string[]; obligationIds: string[]
}
export interface OperationLine { obligationId: string; amount: number }
export interface Operation { id: string; kind: string; basis: string; note: string; lines: { obligationId: string; amount: number; before: number; after: number; reservedBefore: number; reservedAfter: number }[] }
export interface FinanceSnapshot {
  version: number; sourceLabel: string; registrations: Registration[]; obligations: Obligation[]
  bank: { id: string; registrationId: string; amount: number; account: string; evidence: string }[]
  operations: Operation[]; limits: { registration: number }; summary: { receivable: number; payable: number; reserved: number; cashExpense: number }
}
interface State extends Omit<FinanceSnapshot, 'summary'> { requests: Record<string, string> }
export interface CommandBase { taskId: string; version: number; requestKey: string }
export interface RegisterInput extends CommandBase { execution: Execution; purpose: Purpose; amount: number; note: string; account?: string; feeAmounts?: number[]; interestAmount?: number }
export interface AdvanceInput extends CommandBase { registrationId: string; action: Action; actor: string; evidence?: string }
export interface ProcessInput extends CommandBase { kind: 'NETTING' | 'DELEGATED' | 'RETAIN' | 'RELEASE' | 'CASH_CLEAR'; lines: OperationLine[]; basis?: string; note: string }
const states = new Map<string, State>()
const copy = <T>(value: T): T => structuredClone(value)
const fail = (message: string): never => { throw new Error(message) }
const positive = (value: number) => { if (!Number.isSafeInteger(value) || value <= 0) fail('金额须为大于零的整数分。') }
const text = (value: string) => { if (!value?.trim() || value.length > 300) fail('请填写办理说明，不超过 300 字。') }
function seed(): State {
  // 七步案例第5步后的本方原责任；与历史案例隔离，不代表真实账簿。
  const rows: [string, string, Direction, number][] = [['O02', '品牌公司', '应付', 2000000], ['O04', '挂靠公司', '应收', 5000000], ['O05', '品牌公司', '应付', 5000000], ['O06', '挂靠公司', '应收', 5000000], ['O07', '品牌公司', '应收', 45000000], ['O08', '商务部', '应付', 2500000], ['O09', '挂靠公司', '应付', 37500000]]
  return { version: 1, sourceLabel: '本地模拟 · 第五步后独立演练，刷新或重置恢复，不写入真实财务', registrations: [], bank: [], operations: [], requests: {}, limits: { registration: 50000000 }, obligations: rows.map(([id, party, direction, amount]) => ({ id, party, direction, original: amount, remaining: amount, available: amount, reserved: 0, source: '阶段案例初始责任' })) }
}
function get(taskId: string) {
  if (!taskId.trim()) fail('缺少监理任务。')
  if (!states.has(taskId)) states.set(taskId, seed())
  return states.get(taskId)!
}
const actors = () => [...(['STAFF', 'SUPERVISOR', 'FINANCE'] as const).map(role => financeDemoActor('运营中心', role)), operationsTaskOwnerActor()]
const planAction = (row: Registration, action: Action): FinancePlanAction => action === 'MANAGER_APPROVE' ? 'APPROVE' : action === 'PAY' ? 'CONFIRM_PAYMENT' : action === 'EXTERNAL_CONFIRM' ? row.execution === 'EXTERNAL_RECEIPT' ? 'BUSINESS_CONFIRM' : 'EXTERNAL_PAYMENT_COMPLETE' : action
function actions(row: Registration): Registration['actions'] {
  const labels: Record<Action, string> = { SUBMIT: '模拟提交', MANAGER_APPROVE: '模拟主管通过', PAY: '模拟财务确认实际付款', EXTERNAL_CONFIRM: row.execution === 'EXTERNAL_RECEIPT' ? '模拟原发起人确认外部收款' : '模拟当前任务负责人确认已代付', RETURN: '模拟退回' }
  return actors().flatMap(actor => (Object.keys(labels) as Action[]).filter(code => projectFinancePlan(row.plan, actor, operationsTaskOwnerActor()).allowedActions.includes(planAction(row, code))).map(code => ({ code, label: labels[code], actor: actor.id })))
}
function stateLabel(row: Registration): string {
  const labels: Record<FinancePlanRecord['status'], string> = { DRAFT: '草稿', RETURNED: '已退回', SUPERVISOR_REVIEW: '待主管审核', AWAITING_PAYMENT: row.execution === 'OWN_CASH' ? '待财务确认实际付款' : '待当前任务负责人确认', FINANCE_PENDING: '待财务确认', BUSINESS_PENDING: '待发起人确认', COMPLETED: '已完成' }
  return labels[row.plan.status]
}
function snapshot(state: State): FinanceSnapshot {
  const { requests: _, ...data } = copy(state)
  data.registrations.forEach(row => { row.actions = actions(row); row.state = stateLabel(row) })
  data.obligations.forEach(row => { row.available = row.remaining - row.reserved })
  return { ...data, summary: {
    receivable: data.obligations.filter(row => row.direction === '应收').reduce((sum, row) => sum + row.remaining, 0),
    payable: data.obligations.filter(row => row.direction === '应付').reduce((sum, row) => sum + row.remaining, 0),
    reserved: data.obligations.reduce((sum, row) => sum + row.reserved, 0), cashExpense: data.bank.reduce((sum, row) => sum + row.amount, 0),
  } }
}
/** 模拟原子写入：在副本上校验，全部成功才替换；版本/幂等由 adapter 裁定。 */
function mutate(input: CommandBase, command: string, fn: (draft: State) => void) {
  const state = get(input.taskId)
  if (!input.requestKey.trim()) fail('缺少请求标识。')
  const digest = JSON.stringify({ ...input, version: undefined, requestKey: undefined, command })
  if (state.requests[input.requestKey]) {
    if (state.requests[input.requestKey] !== digest) fail('重复请求标识的内容不一致。')
    return snapshot(state)
  }
  if (input.version !== state.version) fail('模拟版本冲突，请刷新后重新核对。')
  const draft = copy(state)
  fn(draft)
  draft.version++
  draft.requests[input.requestKey] = digest
  states.set(input.taskId, draft)
  return snapshot(draft)
}
export const supervisionFinanceKeys = { detail: (taskId: string) => ['operations', 'mock', 'supervision-finance', taskId] as const }
export const supervisionFinanceMockAdapter = {
  async read(taskId: string) { return snapshot(get(taskId)) },
  async reset(input: CommandBase) {
    return mutate(input, 'reset', draft => { const fresh = seed(); Object.assign(draft, fresh, { version: draft.version }) })
  },
  async register(input: RegisterInput) {
    return mutate(input, 'register', draft => {
      positive(input.amount); text(input.note)
      if (input.feeAmounts) {
        if (!input.feeAmounts.length) fail('请至少填写一条模拟款项明细。')
        input.feeAmounts.forEach(positive)
        if (input.feeAmounts.reduce((sum, amount) => sum + amount, 0) !== input.amount) fail('款项明细合计与登记金额不一致。')
      }
      if (input.execution === 'EXTERNAL_RECEIPT' && (input.interestAmount || 0) !== 0) fail('此模拟外部收款分账暂不支持利息，请填写零。')
      if (!['OWN_CASH', 'EXTERNAL_PAYMENT', 'EXTERNAL_RECEIPT'].includes(input.execution) || !['NEW_RESPONSIBILITY', 'CLEAR_EXISTING'].includes(input.purpose)) fail('模拟执行方式或责任用途无效。')
      if (input.amount > draft.limits.registration) fail('超过模拟允许登记额度。')
      if (input.execution === 'OWN_CASH' && !input.account?.trim()) fail('本方付款需填写模拟付款账户。')
      if (input.execution === 'EXTERNAL_RECEIPT' && input.purpose === 'CLEAR_EXISTING') fail('外部收款确认仅演练新增分账责任，已有责任处理请使用核销。')
      const id = `模拟登记${draft.registrations.length + 1}`
      const mode = input.execution === 'OWN_CASH' ? 'OWN_PAYMENT' : input.execution === 'EXTERNAL_PAYMENT' ? 'DELEGATED_PAYMENT' : 'EXTERNAL_RECEIPT'
      const plan = createFinancePlan(id, '运营中心', mode, input.amount, 1, input.purpose === 'CLEAR_EXISTING' ? 'CLEAR_EXISTING' : 'CREATE_OBLIGATIONS')
      draft.registrations.push({ id, execution: input.execution, purpose: input.purpose, amount: input.amount, basis: input.execution === 'EXTERNAL_RECEIPT' ? Math.round(input.amount / 0.9) : input.amount, note: input.note.trim(), state: '草稿', plan, initiator: plan.applicantId, account: input.execution === 'OWN_CASH' ? input.account!.trim() : '', actions: [], history: [`模拟保存：${input.note.trim()}`], obligationIds: [] })
    })
  },
  async advance(input: AdvanceInput) {
    const current = get(input.taskId).registrations.find(row => row.id === input.registrationId) || fail('模拟登记不存在。')
    // 完成重放也复核来源授权，不让过期负责人凭旧幂等键再次办理。
    const actor = actors().find(row => row.id === input.actor) || fail('当前节点不允许该动作或办理人不是当前任务负责人。')
    if (current.execution === 'EXTERNAL_PAYMENT' && input.action === 'EXTERNAL_CONFIRM' && actor.id !== operationsTaskOwnerActor().id) fail('当前节点不允许该动作或办理人不是当前任务负责人。')
    return mutate(input, 'advance', draft => {
      const row = draft.registrations.find(item => item.id === input.registrationId) || fail('模拟登记不存在。')
      if (!actions(row).some(action => action.code === input.action && action.actor === input.actor)) fail('当前节点不允许该动作或办理职责不符。')
      const result = advanceFinancePlan(row.plan, { actor, action: planAction(row, input.action), version: row.plan.version, note: input.evidence || '', completionKey: input.requestKey }, operationsTaskOwnerActor())
      row.plan = result.record
      row.state = stateLabel(row)
      if (result.completed) {
        if (input.action === 'PAY') {
          text(input.evidence || '')
          draft.bank.push({ id: `模拟银行交易${draft.bank.length + 1}`, registrationId: row.id, amount: row.amount, account: row.account, evidence: input.evidence!.trim() })
        }
        row.state = '已完成'
        if (row.purpose === 'NEW_RESPONSIBILITY') {
          const add = (party: string, direction: Direction, amount: number) => {
            const id = `${row.id}-责任${row.obligationIds.length + 1}`
            draft.obligations.push({ id, party, direction, original: amount, remaining: amount, reserved: 0, available: amount, source: row.id }); row.obligationIds.push(id)
          }
          if (row.execution === 'EXTERNAL_RECEIPT') {
            add('品牌公司', '应收', row.amount)
            add('商务部', '应付', Math.round(row.basis * 0.05))
            add('挂靠公司', '应付', Math.round(row.basis * 0.75))
          } else {
            if (row.execution === 'EXTERNAL_PAYMENT') add('品牌公司', '应付', row.amount)
            add('挂靠公司', '应收', row.amount)
          }
        }
      }
      const actorLabel = actor.id === operationsTaskOwnerActor().id ? '模拟当前任务负责人' : actor.role === 'SUPERVISOR' ? '模拟主管' : actor.role === 'FINANCE' ? '模拟财务' : '模拟原发起人'
      row.history.push(`${actorLabel}：${actionsLabel(input.action)}${input.evidence ? `；依据：${input.evidence}` : ''}`)
    })
  },
  async process(input: ProcessInput) {
    return mutate(input, 'process', draft => {
      text(input.note)
      if (!['NETTING', 'DELEGATED', 'RETAIN', 'RELEASE', 'CASH_CLEAR'].includes(input.kind)) fail('不支持的模拟核销动作。')
      if (!input.lines.length) fail('请选择原往来并填写本次处理金额。')
      if (new Set(input.lines.map(line => line.obligationId)).size !== input.lines.length) fail('不能重复选择同一原往来。')
      const selected = input.lines.map(line => {
        positive(line.amount)
        const row = draft.obligations.find(item => item.id === line.obligationId) || fail('原往来不存在或不属于本方任务。')
        if (line.amount > (input.kind === 'RELEASE' ? row.reserved : row.remaining - row.reserved)) fail('超过原往来可处理额度，留款须先释放。')
        if (['RETAIN', 'RELEASE', 'CASH_CLEAR'].includes(input.kind) && row.direction !== '应付') fail('该动作只能处理本方应付。')
        return { row, amount: line.amount }
      })
      const sum = (direction: Direction) => selected.filter(item => item.row.direction === direction).reduce((total, item) => total + item.amount, 0)
      if (input.kind === 'NETTING' && (new Set(selected.map(item => item.row.party)).size !== 1 || !sum('应收') || sum('应收') !== sum('应付'))) fail('普通对抵须为同对象、相反方向且双方处理额相等。')
      if (input.kind === 'DELEGATED' || input.kind === 'CASH_CLEAR') {
        const basis = draft.registrations.find(row => row.id === input.basis) || fail('请选择已完成的登记依据。')
        const mode = input.kind === 'DELEGATED' ? 'EXTERNAL_PAYMENT' : 'OWN_CASH'
        if (basis.state !== '已完成' || basis.execution !== mode || basis.purpose !== 'CLEAR_EXISTING') fail('请选择已完成且仅处理已有责任的对应登记依据。')
        for (const direction of ['应收', '应付'] as const) {
          const consumed = draft.operations.filter(operation => operation.basis === basis.id).reduce((total, operation) => total + operation.lines.filter(line => draft.obligations.find(row => row.id === line.obligationId)?.direction === direction).reduce((n, line) => n + line.amount, 0), 0)
          if (sum(direction) + consumed > basis.amount) fail('累计核销超过本次完成依据的允许额度。')
        }
      }
      const lines = selected.map(({ row, amount }) => {
        const before = row.remaining, reservedBefore = row.reserved
        if (input.kind === 'RETAIN') row.reserved += amount
        else if (input.kind === 'RELEASE') row.reserved -= amount
        else row.remaining -= amount
        row.available = row.remaining - row.reserved
        return { obligationId: row.id, amount, before, after: row.remaining, reservedBefore, reservedAfter: row.reserved }
      })
      draft.operations.push({ id: `模拟处理${draft.operations.length + 1}`, kind: processLabels[input.kind], basis: input.basis || '本方处理确认', note: input.note.trim(), lines })
    })
  },
}
const actionsLabel = (code: Action) => ({ SUBMIT: '提交', MANAGER_APPROVE: '主管通过', PAY: '财务确认实际付款', EXTERNAL_CONFIRM: '本方认可外部完成通知', RETURN: '退回' })[code]
export const executionLabels: Record<Execution, string> = { OWN_CASH: '本方付款', EXTERNAL_PAYMENT: '外部代付', EXTERNAL_RECEIPT: '外部收款确认' }
export const processLabels: Record<ProcessInput['kind'], string> = { NETTING: '同对象对抵', DELEGATED: '代付核销', RETAIN: '留款', RELEASE: '释放留款', CASH_CLEAR: '本方付款核销' }
