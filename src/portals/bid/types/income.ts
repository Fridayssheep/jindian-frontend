export type IncomeStatus = 'draft' | 'returned' | 'departmentPending' | 'financePending' | 'coordinationPending' | 'completed'
export type IncomeKind = 'commission' | 'bond' | 'costReturn'
export interface IncomeAllocation { id: string; taskId: string; amount: number | null }
export interface IncomeEvidence { id: string; name: string; mime: string; size: number; data: string }
export interface IncomeResult { bankCents: number; direction: 'receivable' | 'payable' | 'none'; counterpartyId: string; cents: number; business: string; clientPayableCents: number }
export interface Income {
  id: string; version: number; entityId: string; applicantId: string; applicant: string; department: string; date: string
  kind: IncomeKind; linked: boolean; split: boolean; taskId: string; sourceTaskId: string; allocations: IncomeAllocation[]; bondPaymentIds: string[]
  entrusted: boolean; principalId: string; agentId: string; remitter: string; accountId: string; amount: number | null; interest: number | null; note: string
  evidence: IncomeEvidence[]; status: IncomeStatus; handlerId: string; supervisorId: string
  confirmation: { amount: number; date: string; actor: string; time: string } | null
  result: IncomeResult | null
  history: { time: string; actor: string; action: string; note: string }[]
}
