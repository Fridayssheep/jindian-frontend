import type { FinancePayeeSelectionFields, FinanceUnitPayeeOption } from '../../types/finance/FinancePayee'

type RegistrationRelationshipLike = {
  trustorRole: string | null
  trustorSubjectId: string | null
  trusteeRole: string | null
  trusteeSubjectId: string | null
  recipientRole: string
  recipientId: string
  participantRole: string
  counterpartyKind: string
  counterpartyId: string
  counterpartySubjectId: string
}

/** Apply the validated per-registration AGENT choice to every responsibility leg that names that role. */
export function applySelectedRegistrationBrand<T extends RegistrationRelationshipLike>(
  relationships: readonly T[],
  selection: Pick<FinancePayeeSelectionFields, 'payeeType' | 'payeeCounterpartyCategory' | 'payeeCounterpartyObjectId' | 'payeeCounterpartySubjectId'>,
  options: readonly FinanceUnitPayeeOption[],
): T[] {
  if (selection.payeeType !== 'UNIT' || selection.payeeCounterpartyCategory !== 'AGENT') {
    return relationships.map(row => row)
  }

  const selected = options.find(option => option.category === 'AGENT'
    && option.objectId === selection.payeeCounterpartyObjectId
    && option.subjectId === selection.payeeCounterpartySubjectId)
  if (!selected?.mapped || !selected.subjectId || selected.objectId !== selected.subjectId) {
    throw new Error('所选品牌尚未通过有效目录映射校验，不能建立本笔责任。')
  }
  if (!relationships.some(row => row.participantRole === 'AGENT')) {
    throw new Error('当前财务规则没有品牌责任，不能把品牌收款选择写成本笔责任。')
  }

  return relationships.map(row => ({
    ...row,
    trustorSubjectId: row.trustorRole === 'AGENT' ? selected.subjectId! : row.trustorSubjectId,
    trusteeSubjectId: row.trusteeRole === 'AGENT' ? selected.subjectId! : row.trusteeSubjectId,
    recipientId: row.recipientRole === 'AGENT' ? selected.objectId : row.recipientId,
    counterpartyKind: row.participantRole === 'AGENT' ? 'SUBJECT' : row.counterpartyKind,
    counterpartyId: row.participantRole === 'AGENT' ? selected.objectId : row.counterpartyId,
    counterpartySubjectId: row.participantRole === 'AGENT' ? selected.subjectId! : row.counterpartySubjectId,
  }) as T)
}
