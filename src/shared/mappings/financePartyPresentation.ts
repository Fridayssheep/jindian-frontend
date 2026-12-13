import { statusLabel } from '../labels/statusCatalog'
import type { FinancePartyDisplay, FinanceWorkflowPartyDisplay } from '../types/finance/FinancePartyDisplay'

export function financePartyName(party: FinancePartyDisplay | null | undefined): string {
  if (!party) return '对象展示资料未返回'
  return party.name?.trim() || statusLabel('finance.partyResolution', party.resolutionStatus, '对象资料不可用')
}

/** 姓名只负责展示；同名不同类型或编号的对象仍是不同责任方。 */
export function responsibilityParties(display: FinanceWorkflowPartyDisplay | null | undefined): FinancePartyDisplay[] {
  const result = new Map<string, FinancePartyDisplay>()
  for (const party of display?.responsibilityParties || []) {
    if (!party.kind || !party.id) continue
    result.set(JSON.stringify([party.kind, party.id]), party)
  }
  return [...result.values()]
}

export function financeResponsibilityName(display: FinanceWorkflowPartyDisplay | null | undefined): string {
  if (!display) return '责任对象展示资料未返回'
  const parties = responsibilityParties(display)
  if (display.responsibilityPartyMode === 'MULTIPLE' || parties.length > 1) return '多方往来'
  if (parties.length === 1) return financePartyName(parties[0])
  return display.responsibilityPartyMode === 'NONE' ? '无往来责任' : '责任对象资料不可用'
}

export function financeCashPartyName(display: FinanceWorkflowPartyDisplay | null | undefined): string {
  if (!display) return '实际收付对象展示资料未返回'
  if (display.cashPartyMode === 'NONE') return '不涉及本方现金收付'
  if (display.cashPartyMode === 'UNRESOLVED') return '实际收付对象待核实'
  const parties = display.cashParties
  if (display.cashPartyMode === 'MULTIPLE') return '多笔收付对象'
  if (!parties.length) return '实际收付对象资料不可用'
  const first = parties[0]!
  return `${financePartyName(first.party)}${first.stage === 'PLANNED' ? '（计划，尚未确认）' : ''}`
}

export function financeCashPartyNames(display: FinanceWorkflowPartyDisplay | null | undefined): string {
  return display?.cashParties.length
    ? display.cashParties.map((item, index) => `第${index + 1}笔：${financePartyName(item.party)}（${statusLabel('finance.cashPartyStage', item.stage)}）`).join('；')
    : financeCashPartyName(display)
}

export function financeResponsibilityNames(display: FinanceWorkflowPartyDisplay | null | undefined): string {
  const parties = responsibilityParties(display)
  return parties.length ? parties.map(party => `${financePartyName(party)}${parties.length > 1 ? `（${statusLabel('finance.partyKind', party.kind, '业务对象')}）` : ''}`).join('、') : financeResponsibilityName(display)
}
