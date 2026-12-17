import { api, writeApi } from '../http/client'
import type { InternalTenderCaseRow } from '../task/tenderTaskTypes'

export interface InternalTenderEntrustmentRow {
  id: string
  code: string
  projectNameSnapshot: string
  declaredProjectName: string
  manualEntrustmentName?: boolean | null
  projectInputMode: 'EXISTING_PROJECT' | 'NEW_PROJECT_DECLARATION' | string
  projectId: string | null
  linkedCaseId?: string | null
  linkedCaseName?: string | null
  status: string
  version: number
  createdAt: string
  updatedAt: string
  createdByAccountId: string
  departmentId: string | null
  allowedActions?: string[] | null
  submissionSource?: 'INTERNAL' | 'EXTERNAL'
}

export interface InternalTenderDictionaryItem {
  dictionaryType: string
  itemCode: string
  itemName: string
  status: string
}

export interface TenderBondAccount {
  partyKind?: 'OWNER' | 'CUSTOMER' | 'AGENT' | null
  partyId?: string | null
  accountReferenceId?: string | null
  accountName: string | null
  city: string | null
  bankName: string | null
  accountNumber: string | null
  receiptRemark: string | null
}

export interface InternalTenderEntrustmentDetails {
  bondAccount?: TenderBondAccount | null
  departmentId: string
  reportingCustomerName: string | null
  reportingCustomerContact: string | null
  businessContact: string | null
  businessCategoryCode: string | null
  projectLocation: string | null
  registrationUrl: string | null
  registrationDeadline: string | null
  questionDeadline: string | null
  bondDeadline: string | null
  openingDeadline: string | null
  engineeringTypeCode: string | null
  projectAmount: number | null
  bondTypeCode: string | null
  bondAmount: number | null
  registrationFeeRequired: boolean | null
  registrationFee: number | null
  supervisorNoActiveProjectRequired: boolean | null
  paymentMethodCode: string | null
  counterparties: Array<{ role: string; partyName: string; contactName: string | null; contactDetail: string | null; customerId?: string | null; contactId?: string | null; financeSubjectId?: string | null }>
  qualifications: Array<{ qualificationCode: string | null; qualificationName: string | null; qualificationLevelCode: string | null }>
  costEstimates: Array<{ engineeringScopeCode: string | null; costDefinitionCode: string | null; amount: number | null; amountUnit: 'CNY_WAN' }>
}

export interface InternalTenderEntrustmentPage {
  items: InternalTenderEntrustmentRow[]
  page: number
  pageSize: number
  total: number
}

export interface InternalTenderEntrustmentDetail {
  entrustment: InternalTenderEntrustmentRow
  latestSubmission: null | {
    submission: { submissionId: string; entrustmentId: string; submissionVersion: number; submittedByAccountId: string; submittedAt: string; requestId: string }
    projectNameSnapshot: string
    declaredProjectName: string
    departmentId: string
    snapshotSource: string
    snapshotSchemaVersion: string
    details: InternalTenderEntrustmentDetails
  }
  filingTask: null | { id: string; code: string; entrustmentId: string; candidateProjectId: string | null; finalProjectId: string | null; status: string; supplementReason: string | null; handlerId: string | null; version: number; createdAt: string; updatedAt: string; allowedActions?: string[] }
  latestReview: null | { outcome: string; reason: string; reviewerId: string; occurredAt: string }
  acceptedOpeningDeadline?: string | null
  allowedActions?: string[]
  tenderCase?: InternalTenderCaseRow | null
}

export interface InternalTenderEntrustmentSubmissionRow {
  submissionId: string
  entrustmentId: string
  submissionVersion: number
  submittedByAccountId: string
  submittedAt: string
  requestId: string
}

export interface InternalTenderEntrustmentSubmissionDetail {
  submission: InternalTenderEntrustmentSubmissionRow
  projectNameSnapshot: string
  declaredProjectName: string
  departmentId: string
  snapshotSource: string
  snapshotSchemaVersion: string
  details: InternalTenderEntrustmentDetails
}

export interface InternalTenderEntrustmentDraft {
  status: string
  version: number
  details: InternalTenderEntrustmentDetails
}

export function internalTenderEntrustmentDraftQueryKey(id: string) {
  return ['internal', 'tender', 'entrustment-draft', id] as const
}

export interface InternalTenderEntrustmentListParams {
  keyword?: string
  status?: string
  excludeDraftAndRejected?: boolean
  createdFrom?: string
  createdTo?: string
  updatedFrom?: string
  updatedTo?: string
  projectLinked?: boolean
  page: number
  pageSize: number
}

export async function listInternalTenderEntrustments(params: InternalTenderEntrustmentListParams, signal?: AbortSignal): Promise<InternalTenderEntrustmentPage> {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) })
  if (params.keyword?.trim()) query.set('keyword', params.keyword.trim())
  if (params.status) query.set('status', params.status)
  if (params.excludeDraftAndRejected) query.set('excludeDraftAndRejected', 'true')
  if (params.createdFrom) query.set('createdFrom', params.createdFrom)
  if (params.createdTo) query.set('createdTo', params.createdTo)
  if (params.updatedFrom) query.set('updatedFrom', params.updatedFrom)
  if (params.updatedTo) query.set('updatedTo', params.updatedTo)
  if (params.projectLinked !== undefined) query.set('projectLinked', String(params.projectLinked))
  return api<InternalTenderEntrustmentPage>(`/tender/entrustments?${query}`, { signal })
}

export async function listInternalTenderCaseCreationCandidates(params: { entrustmentId?: string; page: number; pageSize: number }): Promise<InternalTenderEntrustmentPage> {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) })
  if (params.entrustmentId?.trim()) query.set('entrustmentId', params.entrustmentId.trim())
  return api<InternalTenderEntrustmentPage>(`/tender/entrustments/case-candidates?${query}`)
}

export async function getInternalTenderEntrustmentDetail(id: string): Promise<InternalTenderEntrustmentDetail> {
  return api<InternalTenderEntrustmentDetail>(`/tender/entrustments/${encodeURIComponent(id)}/detail`)
}

export async function listInternalTenderEntrustmentSubmissions(id: string): Promise<InternalTenderEntrustmentSubmissionRow[]> {
  return api<InternalTenderEntrustmentSubmissionRow[]>(`/tender/entrustments/${encodeURIComponent(id)}/submissions`)
}

export async function getInternalTenderEntrustmentSubmission(id: string, version: number): Promise<InternalTenderEntrustmentSubmissionDetail> {
  return api<InternalTenderEntrustmentSubmissionDetail>(`/tender/entrustments/${encodeURIComponent(id)}/submissions/${version}`)
}

export async function getInternalTenderEntrustmentDraft(id: string): Promise<InternalTenderEntrustmentDraft> {
  return api<InternalTenderEntrustmentDraft>(`/tender/entrustments/${encodeURIComponent(id)}/details`)
}

export async function getInternalTenderEntrustment(id: string): Promise<InternalTenderEntrustmentRow> {
  return api<InternalTenderEntrustmentRow>(`/tender/entrustments/${encodeURIComponent(id)}`)
}

export async function getInternalTenderDictionaries(type: string): Promise<InternalTenderDictionaryItem[]> {
  return api<InternalTenderDictionaryItem[]>(`/tender/dictionaries/${encodeURIComponent(type)}`)
}

export async function createInternalTenderEntrustment(input: { departmentId?: string; projectInputMode: string; selectedProjectId: string | null; projectName?: string; declaredProjectName?: string }): Promise<InternalTenderEntrustmentRow> {
  return writeApi('/tender/entrustments', 'POST', input)
}

export async function renameInternalTenderEntrustment(id: string, version: number, input: { projectInputMode?: string; selectedProjectId?: string | null; projectName?: string; taskName?: string }): Promise<InternalTenderEntrustmentRow> {
  const query = new URLSearchParams({ version: String(version) })
  return writeApi(`/tender/entrustments/${encodeURIComponent(id)}/rename?${query}`, 'POST', input)
}

export async function saveInternalTenderEntrustmentDetails(id: string, version: number, details: InternalTenderEntrustmentDetails): Promise<void> {
  const query = new URLSearchParams({ version: String(version) })
  await writeApi(`/tender/entrustments/${encodeURIComponent(id)}/details?${query}`, 'PUT', details)
}

export async function submitInternalTenderEntrustment(id: string, version: number): Promise<InternalTenderEntrustmentRow> {
  const query = new URLSearchParams({ version: String(version) })
  return writeApi(`/tender/entrustments/${encodeURIComponent(id)}/submit?${query}`, 'POST')
}

export async function reviewInternalTenderEntrustment(id: string, version: number, action: 'return' | 'reject', reason: string): Promise<InternalTenderEntrustmentRow> {
  const query = new URLSearchParams({ version: String(version) })
  return writeApi(`/tender/entrustments/${encodeURIComponent(id)}/${action}?${query}`, 'POST', { reason })
}

export interface InternalTenderEntrustmentAcceptance {
  mode: string
  projectId: string | null
  openingDeadline: string | null
  externalDetails?: InternalTenderEntrustmentDetails
  projectName?: string
  declaredProjectName?: string
}

export async function acceptInternalTenderEntrustment(id: string, version: number, input: InternalTenderEntrustmentAcceptance): Promise<unknown> {
  const { mode, projectId, openingDeadline, externalDetails, projectName, declaredProjectName } = input
  const query = new URLSearchParams({ version: String(version) })
  const body = {
    openingDeadline,
    ...(externalDetails ? { externalDetails } : {}),
    ...(declaredProjectName ? { declaredProjectName } : {}),
  }
  if (mode === 'EXISTING_PROJECT') {
    return writeApi(`/tender/entrustments/${encodeURIComponent(id)}/accept-existing-project?${query}`, 'POST', { ...body, projectId })
  }
  return writeApi(`/tender/entrustments/${encodeURIComponent(id)}/accept-filing?${query}`, 'POST', { ...body, ...(projectName ? { projectName } : {}) })
}
