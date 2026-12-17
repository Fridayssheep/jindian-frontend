import type { InternalFinanceSubject, InternalSettlementWorkflowPreview, InternalTaskFinanceRelationshipContext } from '../../services/finance/types'

type Identity = Pick<InternalSettlementWorkflowPreview, 'counterpartyKind' | 'counterpartyId' | 'counterpartySubjectId'>

function frozenIdentity(preview: InternalSettlementWorkflowPreview): Identity | undefined {
  if (preview.counterpartyKind || preview.counterpartyId || preview.counterpartySubjectId) return preview
  const lines = preview.obligationLines || []
  const first = lines[0]
  if (first && lines.every(row => row.counterpartyKind === first.counterpartyKind
    && row.counterpartyId === first.counterpartyId && row.counterpartySubjectId === first.counterpartySubjectId)
    && (preview.sourceLines || []).every(row => !row.counterpartySubjectId || row.counterpartySubjectId === first.counterpartySubjectId)) return first
}

export function resolveSettlementCounterparty(preview: InternalSettlementWorkflowPreview | undefined,
  participants: InternalTaskFinanceRelationshipContext['participants'], subjects: InternalFinanceSubject[] | undefined) {
  const identity = preview && frozenIdentity(preview)
  if (!identity) return
  const { counterpartyKind, counterpartyId, counterpartySubjectId: financeSubjectId } = identity
  if (!financeSubjectId || !counterpartyId || (counterpartyKind !== 'CUSTOMER'
    && !(counterpartyKind === 'SUBJECT' && counterpartyId === financeSubjectId))) return
  const participant = participants.find(row => row.resolutionStatus === 'RESOLVED' && row.financeSubjectId === financeSubjectId
    && row.counterpartyKind === counterpartyKind && row.counterpartyId === counterpartyId)
  const directoryName = subjects?.find(row => row.subjectId === financeSubjectId)?.subjectName
  const nameSnapshot = [participant?.nameSnapshot?.trim(), directoryName?.trim()]
    .find(name => name && name !== counterpartyId && name !== financeSubjectId) || ''
  return { role: 'SETTLEMENT_SOURCE_COUNTERPARTY' as const, counterpartyKind, counterpartyId, financeSubjectId, nameSnapshot,
    party: { id: financeSubjectId, name: nameSnapshot } }
}
