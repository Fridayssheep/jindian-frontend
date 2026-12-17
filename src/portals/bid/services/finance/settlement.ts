import type { InternalSettlementCandidateBasis, InternalSettlementSelection, InternalSettlementWorkflowPreview, InternalSettlementWorkflowSnapshot } from './types'
import { api } from '../http/client'
import { financeWorkflowWriteApi } from '../http/financeWorkflow'

export function getInternalSettlementCandidates(taskId: string): Promise<InternalSettlementCandidateBasis> {
  return api(`/finance/settlement-tasks/${encodeURIComponent(taskId)}/basis`)
}

export function getInternalCurrentSettlementSnapshot(taskId: string): Promise<InternalSettlementWorkflowSnapshot | null> {
  return api(`/finance/settlement-tasks/${encodeURIComponent(taskId)}/snapshot`)
}

export function previewInternalSelectedSettlement(input: InternalSettlementSelection): Promise<InternalSettlementWorkflowPreview> {
  return financeWorkflowWriteApi('/finance/settlement-previews/selected', 'POST', input)
}

export type InternalSettlementDraftInput = InternalSettlementSelection & {
  remark?: string | null
  version: number; idempotencyKey: string; requestId: string
}

export function createInternalSettlementDraft(input: InternalSettlementDraftInput): Promise<InternalSettlementWorkflowSnapshot> {
  return financeWorkflowWriteApi('/finance/settlement-snapshots/drafts', 'POST', input)
}

export function saveInternalSettlementDraft(id: string, input: InternalSettlementDraftInput): Promise<InternalSettlementWorkflowSnapshot> {
  return financeWorkflowWriteApi(`/finance/settlement-snapshots/${encodeURIComponent(id)}/draft`, 'PUT', input)
}

export function generateInternalSettlementSnapshot(id: string, input: { version: number; idempotencyKey: string; requestId: string }): Promise<InternalSettlementWorkflowSnapshot> {
  return financeWorkflowWriteApi(`/finance/settlement-snapshots/${encodeURIComponent(id)}/generate`, 'POST', input)
}

export function reopenInternalSettlementSnapshot(id: string, input: { version: number; idempotencyKey: string; requestId: string }): Promise<InternalSettlementWorkflowSnapshot> {
  return financeWorkflowWriteApi(`/finance/settlement-snapshots/${encodeURIComponent(id)}/reopen`, 'POST', input)
}

export function confirmZeroInternalSettlementSnapshot(id: string, input: { version: number; idempotencyKey: string; requestId: string }): Promise<InternalSettlementWorkflowSnapshot> {
  return financeWorkflowWriteApi(`/finance/settlement-snapshots/${encodeURIComponent(id)}/zero-confirm`, 'POST', input)
}

export function getInternalSettlementWorkflowSnapshot(id: string): Promise<InternalSettlementWorkflowSnapshot> {
  return api(`/finance/settlement-snapshots/${encodeURIComponent(id)}`)
}

export function listInternalSettlementWorkflowHistory(id: string): Promise<InternalSettlementWorkflowSnapshot[]> {
  return api(`/finance/settlement-snapshots/${encodeURIComponent(id)}/history`)
}
