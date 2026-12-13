import { computed, type Ref } from 'vue'
import type { IncomeRegistrationFormFields, IncomeRegistrationFieldPatch } from '../../types/finance/IncomeRegistrationFormTypes'

/** 共用收款填写核心：父级仍拥有草稿，不解析来源任务或往来分配。 */
export function useIncomeRegistrationForm(fields: Readonly<Ref<IncomeRegistrationFormFields>>, change: (patch: IncomeRegistrationFieldPatch) => void) {
  const principal = computed(() => incomePrincipal(fields.value))
  const validAmount = computed(() => incomeAmountValid(fields.value))
  function updateField<Key extends keyof IncomeRegistrationFieldPatch>(key: Key, value: IncomeRegistrationFieldPatch[Key]) { change({ [key]: value }) }
  return { principal, validAmount, updateField }
}
export function incomePrincipal(fields: Pick<IncomeRegistrationFormFields, 'amount' | 'interestAmount'>) {
  return (Math.round(Number(fields.amount || 0) * 100) - Math.round(Number(fields.interestAmount || 0) * 100)) / 100
}
export function incomeAmountValid(fields: Pick<IncomeRegistrationFormFields, 'amount' | 'interestAmount'>) {
  const amount = Number(fields.amount), interest = Number(fields.interestAmount || 0)
  return Number.isFinite(amount) && amount > 0 && Number.isFinite(interest) && interest >= 0 && interest <= amount
}
export function readIncomeRegistrationFields(details: Record<string, unknown> = {}, amount: number | null = null): IncomeRegistrationFormFields {
  return { remitterName: String(details.remitterName || ''), amount, interestAmount: Number(details.interestAmount || 0), remark: String(details.remark || '') }
}
