import { selectedBusinessDepartment } from '../http/client'
import { documentVersionContentUrl } from '../../../../shared/services/documents/documentUpload'
import type { InternalFinanceWorkflow } from './types'
import { api, writeApi } from '../http/client'
import { financeWorkflowWriteApi } from '../http/financeWorkflow'
import { financeAttachmentDisplayMetadata, readFinanceDocumentEvidence } from '../../../../shared/mappings/financeDocumentEvidence'
import type { FinanceAttachmentDisplayMetadata, FinanceDocumentEvidence } from '../../../../shared/types/finance/FinanceDocumentEvidence'

export function listInternalFinanceDocumentEvidence(kind: 'INCOME' | 'PAYMENT', id: string): Promise<FinanceDocumentEvidence[]> {
  return api<unknown>(`/finance/${kind === 'INCOME' ? 'income-records' : 'payment-requests'}/${encodeURIComponent(id)}/document-evidence`)
    .then(value => readFinanceDocumentEvidence(value, kind))
}

export function listInternalFinancePayments(signal?: AbortSignal): Promise<InternalFinanceWorkflow[]> {
  return api('/finance/payment-requests', { signal })
}

export function listInternalFinanceIncome(signal?: AbortSignal): Promise<InternalFinanceWorkflow[]> {
  return api('/finance/income-records', { signal })
}

export async function listInternalTenderSettlementRegistrations(
  kind: 'INCOME' | 'PAYMENT',
  taskId: string,
  departmentId: string,
): Promise<InternalFinanceWorkflow[]> {
  const records = await (kind === 'PAYMENT' ? listInternalFinancePayments() : listInternalFinanceIncome())
  return records.filter(row => row.taskId === taskId && row.departmentId === departmentId
    && !['CANCELLED', 'DELETED'].includes(row.status)
    && (kind === 'INCOME' ? row.typeCode === 'TENDER_SETTLEMENT_RECEIPT'
      : row.details?.relationshipMappingCode === 'COMMISSION_SETTLEMENT.COMMISSION_SETTLEMENT_01.TENDER_SETTLEMENT'))
}

export function listTaskFinanceBindingCandidates(kind: 'INCOME' | 'PAYMENT', taskId: string): Promise<InternalFinanceWorkflow[]> {
  return api(`/finance/task-bindings/${kind}/candidates?${new URLSearchParams({ taskId })}`)
}

export function bindTaskFinanceRegistration(kind: 'INCOME' | 'PAYMENT', recordId: string, taskId: string, version: number): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/task-bindings/${kind}/${encodeURIComponent(recordId)}`, 'POST', { taskId, version })
}

export interface InternalFinanceApplicantRepairCandidate {
  accountId: string
  displayName: string | null
  username: string
}

export function listInternalFinanceApplicantRepairCandidates(kind: 'INCOME' | 'PAYMENT', id: string): Promise<InternalFinanceApplicantRepairCandidate[]> {
  const query = new URLSearchParams({ kind, recordId: id })
  return api(`/finance/applicant-repair-candidates?${query}`)
}

export function repairInternalFinanceApplicant(kind: 'INCOME' | 'PAYMENT', id: string, input: {
  version: number
  applicantAccountId: string
  reason: string
}): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi('/finance/applicant-ownership-repairs', 'POST', { kind, recordId: id, ...input })
}

export function getInternalFinanceRecord(kind: 'INCOME' | 'PAYMENT', id: string, signal?: AbortSignal): Promise<InternalFinanceWorkflow> {
  return api(`/finance/${kind === 'INCOME' ? 'income-records' : 'payment-requests'}/${encodeURIComponent(id)}`, { signal })
}

export function updateInternalFinanceRecord(kind: 'INCOME' | 'PAYMENT', id: string, version: number, record: Parameters<typeof createInternalFinanceIncome>[0]): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/${kind === 'INCOME' ? 'income-records' : 'payment-requests'}/${encodeURIComponent(id)}`, 'PATCH', { version, record })
}

export function createInternalFinanceIncome(input: {
  subjectId: string
  subjectName: string
  departmentId: string
  typeCode: string
  invoiceMode?: string | null
  sourceType?: string | null
  sourceId?: string | null
  projectId?: string | null
  caseId?: string | null
  taskId?: string | null
  counterpartyName: string
  amount: number
  pendingClaim?: boolean
  details?: Record<string, unknown>
  counterpartySubjectId?: string | null
  entrusted?: boolean | null
  registrationRelationships?: FinanceRegistrationRelationshipInput[] | null
}): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi('/finance/income-records', 'POST', input)
}

export function submitInternalFinanceIncome(id: string, version: number): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/income-records/${encodeURIComponent(id)}/submit`, 'POST', { version })
}

export function deleteInternalFinanceIncome(id: string, version: number): Promise<void> {
  return financeWorkflowWriteApi(`/finance/income-records/${encodeURIComponent(id)}`, 'DELETE', { version })
}

export interface IncomeReceiptAttachment extends FinanceAttachmentDisplayMetadata {
  attachmentId: string
  originalFilename: string
  /** 文件柜固定版本与后端签名下载地址；不再回退旧附件 content 接口。 */
  documentVersionId: string
  contentUrl: string
}

/** 生产读取统一走文件柜版本证据接口；旧 list/contents 端点由 WP-D 移除，前端不再调用。 */
export function listIncomeReceiptAttachments(id: string): Promise<IncomeReceiptAttachment[]> {
  return listInternalFinanceDocumentEvidence('INCOME', id)
    .then(rows => rows.map(row => ({
      ...financeAttachmentDisplayMetadata(row),
      attachmentId: row.attachmentId,
      originalFilename: row.originalFilename,
      documentVersionId: row.documentVersionId,
      contentUrl: row.contentUrl,
    })))
}

export function removeFinanceDocumentEvidence(kind: 'INCOME' | 'PAYMENT', id: string, attachmentId: string, version: number, signal?: AbortSignal): Promise<InternalFinanceWorkflow> {
  const collection = kind === 'INCOME' ? 'income-records' : 'payment-requests'
  return financeWorkflowWriteApi(`/finance/${collection}/${encodeURIComponent(id)}/document-evidence/${encodeURIComponent(attachmentId)}`, 'DELETE', { expectedVersion: version }, signal)
}

/** 只用后端下发的固定版本地址；缺失即为契约错误，不能拼接旧附件 URL 兜底。 */
export function incomeRecordAttachmentDownloadUrl(_recordId: string, attachment: IncomeReceiptAttachment): string {
  if (!attachment.contentUrl) throw new Error('文件柜凭证缺少固定版本下载地址，请刷新后重试。')
  return documentVersionContentUrl(attachment.documentVersionId, selectedBusinessDepartment())
}

export function reviewInternalFinanceIncome(id: string, version: number, approved: boolean, reason?: string): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/income-records/${encodeURIComponent(id)}/department-review`, 'POST', { version, approved, reason })
}

export function returnInternalFinanceIncome(id: string, version: number, reason: string): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/income-records/${encodeURIComponent(id)}/return`, 'POST', { version, reason })
}

export function returnInternalFinancePayment(id: string, version: number, reason: string): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}/return`, 'POST', { version, reason })
}

export function confirmInternalFinanceIncome(id: string, input: { version: number; amount: number; accountReferenceId: string | null; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; idempotencyKey: string; evidenceAttachmentIds: string[]; accountSource?: 'OWN'|'OTHER'; otherAccountReason?: string; bankTransactions?: Array<{ amount: number; accountReferenceId: string | null; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; bankTransactionReference?: string; counterpartyName?: string; counterpartyMaskedAccountNumber?: string; evidenceAttachmentIds: string[]; accountSource: 'OWN'|'OTHER'; otherAccountReason?: string }> }): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/income-records/${encodeURIComponent(id)}/confirm`, 'POST', input)
}

export interface FinanceRegistrationRelationshipInput {
  responsibilityCode: string
  principalReferenceId: string | null
  trustorRole: 'CUSTOMER' | 'DEPARTMENT' | 'AGENT' | null
  trustorSubjectId: string | null
  trusteeRole: 'CUSTOMER' | 'DEPARTMENT' | 'AGENT' | null
  trusteeSubjectId: string | null
  recipientRole: 'CUSTOMER' | 'DEPARTMENT' | 'AGENT' | 'OWNER' | 'SETTLEMENT_SOURCE_COUNTERPARTY'
  recipientId: string
  responsibilitySubjectId: string
  participantRole: 'CUSTOMER' | 'DEPARTMENT' | 'AGENT' | 'OWNER' | 'SETTLEMENT_SOURCE_COUNTERPARTY'
  counterpartyKind: 'CUSTOMER' | 'SUBJECT'
  counterpartyId: string
  counterpartySubjectId: string
  direction: 'INCOME' | 'OUTFLOW'
  amount: number
  cashSubjectId: string | null
  cashBearing: boolean
}

export function createInternalFinancePayment(input: {
  subjectId: string
  subjectName: string
  departmentId: string
  typeCode: string
  invoiceMode?: string | null
  sourceType?: string | null
  sourceId?: string | null
  projectId?: string | null
  caseId?: string | null
  taskId?: string | null
  counterpartyName: string
  amount: number
  pendingClaim?: boolean
  details?: Record<string, unknown>
  counterpartySubjectId?: string | null
  entrusted?: boolean | null
  registrationRelationships?: FinanceRegistrationRelationshipInput[] | null
}): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi('/finance/payment-requests', 'POST', input)
}

export function submitInternalFinancePayment(id: string, version: number): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}/submit`, 'POST', { version })
}

export function deleteInternalFinancePayment(id: string, version: number): Promise<void> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}`, 'DELETE', { version })
}

export function submitInternalFinanceRelationships(kind: 'INCOME' | 'PAYMENT', id: string, input: {
  version: number
  /** 请款的会计分类；收款登记不把到账类型伪装成会计分类。 */
  financeCategoryCode?: string
  financeSubcategoryCode?: string
  taskFinanceTypeCode: string
  taskFinanceSecondaryTypeCode: 'REQUEST' | 'COLLECTION'
  secondaryTaskType: string
  entrusted: boolean
  amount: number
  mappingCode: string
  materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION' | 'AFTER_SUPERVISOR_APPROVAL' | 'AFTER_PAYMENT_CONFIRMATION' | 'AFTER_RECEIPT_CONFIRMATION' | 'AFTER_REIMBURSEMENT_APPROVAL'
  cashEventCreation: 'ACTUAL_CASH_CONFIRMATION_ONLY' | 'EXTERNAL_LEDGER_ONLY'
  taskCompletionGate?: 'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION'
  requestKey: string
  relationships: Array<Record<string, unknown>>
}): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/registrations/${kind}/${encodeURIComponent(id)}/relationship-plan`, 'PUT', input)
}

export interface PaymentReceiptAttachment extends FinanceAttachmentDisplayMetadata {
  attachmentId: string
  filename: string
  attachmentType: 'INVOICE' | 'PAYMENT_PROOF'
  documentVersionId: string
  contentUrl: string
}

/** 生产读取统一走文件柜版本证据接口，按真实用途返回票据或付款凭证。 */
export function listPaymentReceiptAttachments(id: string): Promise<PaymentReceiptAttachment[]> {
  return listInternalFinanceDocumentEvidence('PAYMENT', id)
    .then(rows => rows.map(row => ({
      ...financeAttachmentDisplayMetadata(row),
      attachmentId: row.attachmentId,
      filename: row.originalFilename,
      attachmentType: row.attachmentType === 'INVOICE' ? 'INVOICE' as const : 'PAYMENT_PROOF' as const,
      documentVersionId: row.documentVersionId,
      contentUrl: row.contentUrl,
    })))
}

/** 只用后端下发的固定版本地址；缺失即为契约错误，不能拼接旧附件 URL 兜底。 */
export function paymentReceiptAttachmentUrl(_recordId: string, attachment: PaymentReceiptAttachment): string {
  if (!attachment.contentUrl) throw new Error('文件柜凭证缺少固定版本下载地址，请刷新后重试。')
  return documentVersionContentUrl(attachment.documentVersionId, selectedBusinessDepartment())
}

export function approveInternalFinancePayment(id: string, version: number, approved: boolean, reason = ''): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}/approve`, 'POST', { version, approved, reason })
}

export function reviewInternalFinancePaymentInvoice(id: string, version: number, approved: boolean, reason = ''): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}/invoice-review`, 'POST', { version, approved, reason })
}

export function completeInternalDelegatedPayment(id: string, input: { version: number; completionKey: string; onBehalfOfAccountId?: string }): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}/external-complete`, 'POST', input)
}

export function completeInternalDelegatedIncome(id: string, input: { version: number }): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/income-records/${encodeURIComponent(id)}/external-complete`, 'POST', input)
}

export function confirmInternalFinancePayment(id: string, input: { version: number; amount: number; accountReferenceId: string | null; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; idempotencyKey: string; evidenceAttachmentIds: string[]; accountSource?: 'OWN'|'OTHER'; otherAccountReason?: string; bankTransactions?: Array<{ amount: number; accountReferenceId: string | null; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; bankTransactionReference?: string; counterpartyName?: string; counterpartyMaskedAccountNumber?: string; evidenceAttachmentIds: string[]; accountSource: 'OWN'|'OTHER'; otherAccountReason?: string }> }): Promise<InternalFinanceWorkflow> {
  return financeWorkflowWriteApi(`/finance/payment-requests/${encodeURIComponent(id)}/confirm`, 'POST', input)
}
