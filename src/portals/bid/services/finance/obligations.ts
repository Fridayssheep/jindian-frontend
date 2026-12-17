import { api } from '../http/client'
import type { FinanceObligationDisplay } from '../../../../shared/types/finance/FinancePartyDisplay'

export interface InternalFinanceObligation {
  id: string; subjectId: string; departmentId: string; counterpartyKind: string; counterpartyId: string;
  direction: 'INCOME'|'OUTFLOW'; amount: number; remainingAmount: number; state: string;
  writeOffReason?: string | null; successorId?: string | null; version: number; createdBy: string; createdAt: string
}

export interface InternalFinanceObligationDetail extends FinanceObligationDisplay {
  obligation: InternalFinanceObligation; taskIds: string[];
  history: Array<{ id:string; action:string; actorId:string; requestKey:string; payload:string; resultId:string; reason:string; occurredAt:string }>;
  dispositions: Array<{ id:string; taskId:string; code:string; reason:string; decidedBy:string; confirmedBy:string; state:string; targetId?:string|null; version:number }>;
  requests: Array<{ id:string; requestedAmount:number; linkedAmount:number; status:string; occurredAt?:string|null; version:number }>
}

export function getInternalFinanceObligation(id: string): Promise<InternalFinanceObligationDetail> { return api(`/finance/obligations/${encodeURIComponent(id)}`) }
