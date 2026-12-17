import { requestInternalR4 } from './http/client'
import { getTenderCaseDetail, requireTenderSection } from './task/tenderTasks'

export interface CaseParticipant { personId: string; displayName: string }
export interface CaseScore { personId: string; points: number | null }
export interface CaseEvaluationRevision {
  revisionId: string; action: string; reason: string | null; actorAccountId: string; occurredAt: string
  participants: CaseParticipant[]; scores: CaseScore[]
}
export interface CaseEvaluation {
  caseId: string; version: number; status: string; submissionId: string | null; outcome: string | null
  participants: CaseParticipant[]; draftScores: CaseScore[]; revisions: CaseEvaluationRevision[]
  manager: boolean; supervisor: boolean
}
export interface CaseEvaluationCommand {
  expectedVersion: number; outcome?: string; reason?: string; personIds?: string[]
  scores?: CaseScore[]; responsibleAccountId?: string
}
export type CaseEvaluationAction = 'completion-submissions' | 'completion-withdrawal' | 'evaluation-return'
  | 'evaluation-draft' | 'evaluation-approval' | 'evaluation-corrections' | 'responsibility-transfer'
export const readCaseEvaluation = (id: string) => getTenderCaseDetail(id, ['evaluation']).then(detail => requireTenderSection(detail.evaluation))
export function changeCaseEvaluation(id: string, action: CaseEvaluationAction, command: CaseEvaluationCommand, key: string): Promise<void> {
  const root = `/tender/cases/${encodeURIComponent(id)}`
  const expectedVersion = command.expectedVersion
  if (action === 'evaluation-draft') return requestInternalR4(`${root}/completion-evaluation/draft`, 'PUT', { expectedVersion, scores: command.scores }, key)
  if (action === 'responsibility-transfer') return requestInternalR4(`${root}/responsibility-transfers`, 'POST', { expectedVersion, responsibleAccountId: command.responsibleAccountId, reason: command.reason }, key)
  const target = `${root}/completion-evaluation/commands`
  if (action === 'completion-submissions') return requestInternalR4(target, 'POST', { type: 'SUBMIT', expectedVersion, outcome: command.outcome, reason: command.reason, personIds: command.personIds }, key)
  if (action === 'completion-withdrawal') return requestInternalR4(target, 'POST', { type: 'WITHDRAW', expectedVersion, reason: command.reason }, key)
  if (action === 'evaluation-return') return requestInternalR4(target, 'POST', { type: 'RETURN', expectedVersion, reason: command.reason }, key)
  if (action === 'evaluation-approval') return requestInternalR4(target, 'POST', { type: 'APPROVE', expectedVersion, reason: command.reason, scores: command.scores }, key)
  return requestInternalR4(target, 'POST', { type: 'CORRECT', expectedVersion, reason: command.reason, personIds: command.personIds, scores: command.scores }, key)
}
