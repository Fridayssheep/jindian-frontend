/**
 * 财务登记级“是否委托”的统一显示和输入语义。
 *
 * 保证金一级任务扩展使用 ENTRUSTED/NOT_ENTRUSTED/UNRECORDED/CONFLICT，
 * 流水登记快照使用 details.entrusted 的 true/false/null。保证金状态取扩展字段；
 * 委托金状态由收取二级任务路线读取。未确认或历史冲突统一保留为“待定”。
 */
export type EntrustmentChoice = boolean | null

export type BondEntrustmentStatus =
  | 'ENTRUSTED'
  | 'NOT_ENTRUSTED'
  | 'UNRECORDED'
  | 'CONFLICT'
  | string
  | null
  | undefined

export function entrustmentChoiceFromStatus(value: BondEntrustmentStatus | boolean | unknown): EntrustmentChoice {
  if (value === true || value === 'ENTRUSTED') return true
  if (value === false || value === 'NOT_ENTRUSTED') return false
  return null
}

export function entrustmentChoiceFromRoute(value: string | null | undefined): EntrustmentChoice {
  if (value === 'AGENT_COLLECTS' || value === 'BRAND_COLLECTS' || value === 'AGENT_PAYS' || value === 'BRAND_PAYS') return true
  if (value === 'CUSTOMER_DIRECT' || value === 'DEPARTMENT_PAYS') return false
  return null
}

export function entrustmentStatusLabel(value: BondEntrustmentStatus | boolean | unknown): string {
  const choice = entrustmentChoiceFromStatus(value)
  return choice === true ? '是' : choice === false ? '否' : '待定'
}
