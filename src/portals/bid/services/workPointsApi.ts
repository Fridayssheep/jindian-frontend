import { createUuid } from '../../../shared/createUuid'
import { requestInternalR4 } from './http/client'
import { getTenderTaskDetail, requireTenderSection } from './task/tenderTasks'

export interface WorkPointAdjustment { adjustmentId: string; awardId: string; type: 'ADJUSTMENT' | 'REVERSAL'; deltaPoints: number; reason: string; actorAccountId: string; occurredAt: string }
export interface WorkPointAward {
  awardId: string; taskId: string; caseId: string; approvedDeliverableId: string; taskVersion: number
  personId: string; displayName: string; subjectId: string | null; departmentId: string; points: number
  netPoints: number; version: number; awardedByAccountId: string; awardedAt: string; adjustments: WorkPointAdjustment[]
}
export interface WorkPointParticipant { personId: string; displayName: string; approvedDeliverableId: string }
export interface WorkPointPage { items: WorkPointAward[]; page: number; pageSize: number; total: number }
export interface WorkPointSummary { awardCount: number; initialPoints: number; adjustmentPoints: number; periodTotal: number }
export interface WorkPointView { page: WorkPointPage; summary: WorkPointSummary | null }
export interface WorkPointFilter { personId?: string; departmentId?: string; caseId?: string; taskId?: string; from?: string; to?: string; page: number; pageSize: number }

export function readWorkPointsView(filter: WorkPointFilter) {
  const params = new URLSearchParams({ page: String(filter.page), pageSize: String(filter.pageSize), includeSummary: 'true' })
  for (const key of ['personId', 'departmentId', 'caseId', 'taskId', 'from', 'to'] as const) {
    if (filter[key]) params.set(key, filter[key])
  }
  return requestInternalR4<WorkPointView>(`/tender/work-points?${params}`)
}
export const listWorkPoints = (filter: WorkPointFilter) => readWorkPointsView(filter).then(view => view.page)
export const summarizeWorkPoints = (filter: WorkPointFilter) => readWorkPointsView(filter).then(view => requireTenderSection(view.summary))
export const listWorkPointParticipants = (taskId: string): Promise<WorkPointParticipant[]> => getTenderTaskDetail(taskId, ['legacyWorkPointParticipants']).then(view => requireTenderSection(view.legacyWorkPointParticipants))
export const adjustWorkPoints = (awardId: string, deltaPoints: number, reason: string, expectedVersion: number) =>
  requestInternalR4<WorkPointAdjustment>(`/tender/work-points/${encodeURIComponent(awardId)}/adjustments`, 'POST',
    { type: 'ADJUSTMENT', deltaPoints, reason, expectedVersion }, createUuid())
export const reverseWorkPoints = (awardId: string, reason: string, expectedVersion: number) =>
  requestInternalR4<WorkPointAdjustment>(`/tender/work-points/${encodeURIComponent(awardId)}/adjustments`, 'POST',
    { type: 'REVERSAL', reason, expectedVersion }, createUuid())
