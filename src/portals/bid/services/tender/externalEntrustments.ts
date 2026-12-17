import type { ExternalEntrustmentTemplate } from '../../../../shared/config/externalEntrustmentTemplate'

import { api, writeApi } from '../http/client'
import type { InternalTenderEntrustmentRow } from './entrustments'

export interface ExternalEntrustmentLinkRow { linkId: string; shortCode: string; expiresAt: string }
export interface ExternalEntrustmentLinkPage { departmentId: string; canIssue: boolean; links: ExternalEntrustmentLinkRow[] }
export interface ExternalEntrustmentSubmission {
  reporterName: string
  reporterPhone: string
  customerUnitName: string | null
  ownerUnitName: string | null
  declaredProjectName: string | null
  projectId: string | null
  projectNameSnapshot: string | null
  projectInputMode: string
  submittedAt: string
  projectLocation: string | null
  projectAmount: number | null
  registrationUrl: string | null
  registrationDeadline: string | null
  openingDeadline: string | null
  template?: ExternalEntrustmentTemplate | null
}

const links = '/tender/external-links'
export function listExternalEntrustmentLinks(departmentId: string, signal?: AbortSignal): Promise<ExternalEntrustmentLinkPage> {
  return api(`${links}?${new URLSearchParams({ departmentId })}`, { signal })
}
export function issueExternalEntrustmentLink(departmentId: string, expiresAt: string): Promise<ExternalEntrustmentLinkRow> {
  return writeApi(links, 'POST', { departmentId, expiresAt })
}
export function revokeExternalEntrustmentLink(departmentId: string, linkId: string): Promise<void> {
  return writeApi(`${links}/${encodeURIComponent(linkId)}/revoke`, 'POST', { departmentId })
}
export function getExternalEntrustmentSubmission(id: string, signal?: AbortSignal): Promise<ExternalEntrustmentSubmission> {
  return api(`/tender/entrustments/${encodeURIComponent(id)}/external-submission`, { signal })
}
export function resubmitExternalEntrustment(id: string, version: number, reason: string): Promise<InternalTenderEntrustmentRow> {
  const query = new URLSearchParams({ version: String(version) })
  return writeApi(`/tender/entrustments/${encodeURIComponent(id)}/external-resubmit?${query}`, 'POST', { reason })
}
