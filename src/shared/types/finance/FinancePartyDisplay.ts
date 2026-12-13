/** 已授权财务事实的只读对象展示，不作为登记命令或主体选择来源。 */
export interface FinancePartyDisplay {
  kind: string | null
  id: string | null
  name: string | null
  type: string | null
  nameSource: 'MASTER' | 'RESPONSIBILITY_SNAPSHOT' | 'FROZEN_CASH_INTENT' | 'CONFIRMED_EVENT' | 'NONE'
  resolutionStatus: 'RESOLVED' | 'HISTORICAL_SNAPSHOT' | 'MISSING_ID' | 'MISSING_NAME' | 'SNAPSHOT_CONFLICT' | 'NOT_APPLICABLE'
}

export type FinancePartyMode = 'SINGLE' | 'MULTIPLE' | 'NONE' | 'UNRESOLVED'

export interface FinanceWorkflowPartyDisplay {
  responsibilityParties: FinancePartyDisplay[]
  responsibilityPartyMode: FinancePartyMode
  cashParties: Array<{ eventId: string | null; stage: 'ACTUAL' | 'PLANNED'; party: FinancePartyDisplay }>
  cashPartyMode: FinancePartyMode
}

export interface FinanceObligationDisplay {
  obligationNo: string | null
  subjectDisplay: FinancePartyDisplay
  counterpartyDisplay: FinancePartyDisplay
  successorObligationNo: string | null
}
