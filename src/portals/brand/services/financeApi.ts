import { documentVersionContentUrl } from '../../../shared/services/documents/documentUpload'
import type { BusinessAttachmentFile } from '../../../shared/services/documents/businessFileSelection'
import { readBrandFinanceAudit } from './finance/audit'
import { brandRequest as requestInternal } from './identityaccess/brandRequest'
import type { InternalAuthError } from '../../../shared/services/internalSession'
import type { FinanceKind, FinanceRecordViewModel } from '../../../shared/types/finance/FinanceModels'
import type { FinanceUnitCategory } from '../../../shared/types/finance/FinancePayee'
import type { AccountSetBankAccountContext } from '../../../shared/types/finance/AccountSetManagementTypes'
import { financeAttachmentDisplayMetadata, readFinanceDocumentEvidence } from '../../../shared/mappings/financeDocumentEvidence'
import type { FinanceAttachmentDisplayMetadata, FinanceDocumentEvidence } from '../../../shared/types/finance/FinanceDocumentEvidence'
import type { FinanceApplicantRepairCandidate } from '../../../shared/types/finance/FinanceApplicantRepair'
import type { FinanceObligationDisplay } from '../../../shared/types/finance/FinancePartyDisplay'
import { financePartyName } from '../../../shared/mappings/financePartyPresentation'
import { uploadFinanceDocumentAttachment } from '../../../shared/services/documents/financeDocumentAttachment'
import { useBrandBusinessContextStore } from '../stores/businessContext'

export function deleteBrandFinance(kind: FinanceKind, id: string, version: number): Promise<void> {
  return requestInternal(`finance/${kind === 'INCOME' ? 'income-records' : 'payment-requests'}/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify({ version }) })
}
export function listBrandApplicantRepairCandidates(kind: FinanceKind, id: string): Promise<FinanceApplicantRepairCandidate[]> {
  return requestInternal(`finance/applicant-repair-candidates?${new URLSearchParams({ kind, recordId: id })}`)
}
export async function repairBrandFinanceApplicant(kind: FinanceKind, id: string, input: { version: number; applicantAccountId: string; reason: string }): Promise<BrandFinanceRecord> {
  return mapRecord(await requestInternal<FinanceRecordDto>('finance/applicant-ownership-repairs', { method: 'POST', body: JSON.stringify({ kind, recordId: id, ...input }) }))
}

interface FinanceRecordDto { projectId?: string | null; partyDisplay?: FinanceRecordViewModel['partyDisplay']; relationshipResponsibilities?: Record<string, unknown>[] | null; taskId?: string | null; sourceType?: string | null; executionRole?: FinanceRecordViewModel['executionRole']; id: string; kind: FinanceKind; status: string; subjectId?: string; subjectName: string; departmentId?: string | null; departmentName?: string | null; requestedAmount: number; actualAmount?: number | null; occurredAt?: string | null; counterpartyName?: string | null; counterpartySubjectId?: string | null; applicantAccountId?: string; applicantName?: string | null; applicantAccountExists?: boolean; returnReason?: string | null; invoiceMode?: string; accountReferenceId?: string | null; accountName?: string | null; bankName?: string | null; maskedAccountNumber?: string | null; confirmedByAccountId?: string | null; version?: number; typeCode?: string; details?: Record<string, unknown>; attachmentIds?: string[]; allowedActions?: string[] | null }
interface FinancePageDto { items: FinanceRecordDto[]; page: number; pageSize: number; total: number }

export interface BrandFinanceRecord extends FinanceRecordViewModel {
  taskId?: string | null
  counterpartySubjectId?: string | null
  subjectId?: string
  departmentId?: string | null
  sourceType?: string | null
  requestedAmount: number
  actualAmount?: number | null
  applicantAccountId?: string
  applicantName?: string | null
  applicantAccountExists?: boolean
  returnReason?: string | null
  invoiceMode?: string
  accountReferenceId?: string | null
  accountName?: string | null
  bankName?: string | null
  maskedAccountNumber?: string | null
  confirmedByAccountId?: string | null
  relationshipResponsibilities?: Record<string, unknown>[] | null
}

const mapRecord = (row: FinanceRecordDto): BrandFinanceRecord => ({ projectId: row.projectId, partyDisplay: row.partyDisplay, relationshipResponsibilities: row.relationshipResponsibilities, taskId: row.taskId, subjectId: row.subjectId, departmentId: row.departmentId, sourceType: row.sourceType, executionRole: row.executionRole, id: row.id, kind: row.kind, status: row.status, subjectName: row.subjectName, departmentName: row.departmentName, amount: row.actualAmount ?? row.requestedAmount, requestedAmount: row.requestedAmount, actualAmount: row.actualAmount, occurredAt: row.occurredAt, counterpartyName: row.counterpartyName, counterpartySubjectId: row.counterpartySubjectId, allowedActions: row.allowedActions || [], version: row.version ?? 0, typeCode: row.typeCode, details: row.details, attachmentIds: row.attachmentIds || [], applicantAccountId: row.applicantAccountId, applicantName: row.applicantName, applicantAccountExists: row.applicantAccountExists, returnReason: row.returnReason, invoiceMode: row.invoiceMode, accountReferenceId: row.accountReferenceId, accountName: row.accountName, bankName: row.bankName, maskedAccountNumber: row.maskedAccountNumber, confirmedByAccountId: row.confirmedByAccountId })

export interface BrandFinanceDraftInput { kind: FinanceKind; taskId?: string; typeCode?: string; amount: number; counterpartyName: string; invoiceMode?: string; details?: Record<string, unknown> }
export async function createBrandFinanceDraft(input: BrandFinanceDraftInput): Promise<BrandFinanceRecord> {
  const path = input.kind === 'INCOME' ? 'finance/income-records' : 'finance/payment-requests'
  const details = input.kind === 'PAYMENT'
    ? { paymentSchemaVersion: 2, applicationDate: new Date().toISOString().slice(0, 10), linkedTask: false, feeLines: [{ remark: '品牌主体日常费用', amount: input.amount.toFixed(2) }], ...(input.details || {}) }
    : (input.details || {})
  const result = await requestInternal<FinanceRecordDto>(path, { method: 'POST', body: JSON.stringify({
    taskId: input.taskId, typeCode: input.typeCode || (input.kind === 'INCOME' ? 'OTHER_INCOME' : 'BRAND_PAYMENT'), invoiceMode: input.invoiceMode || 'NO_INVOICE',
    counterpartyName: input.counterpartyName || '未指定往来方', amount: input.amount,
    pendingClaim: false, details,
  }) })
  return mapRecord(result)
}
export async function completeBrandDelegatedPayment(id: string, input: { version: number; completionKey: string }): Promise<BrandFinanceRecord> {
  return mapRecord(await requestInternal<FinanceRecordDto>(`finance/payment-requests/${encodeURIComponent(id)}/external-complete`, { method: 'POST', body: JSON.stringify(input) }))
}

export async function completeBrandDelegatedIncome(id: string, input: { version: number }): Promise<BrandFinanceRecord> {
  return mapRecord(await requestInternal<FinanceRecordDto>(`finance/income-records/${encodeURIComponent(id)}/external-complete`, { method: 'POST', body: JSON.stringify(input) }))
}

export async function submitBrandFinance(kind: FinanceKind, id: string, version: number): Promise<BrandFinanceRecord> {
  const path = kind === 'INCOME' ? 'finance/income-records' : 'finance/payment-requests'
  return mapRecord(await requestInternal<FinanceRecordDto>(`${path}/${encodeURIComponent(id)}/submit`, { method: 'POST', body: JSON.stringify({ version }) }))
}
export async function updateBrandFinance(kind: FinanceKind, id: string, version: number, input: Omit<BrandFinanceDraftInput, 'kind'>): Promise<BrandFinanceRecord> {
  const path = kind === 'INCOME' ? 'finance/income-records' : 'finance/payment-requests'
  return mapRecord(await requestInternal<FinanceRecordDto>(`${path}/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, record: { taskId: input.taskId, typeCode: input.typeCode || (kind === 'INCOME' ? 'OTHER_INCOME' : 'BRAND_PAYMENT'), invoiceMode: input.invoiceMode || 'NO_INVOICE', counterpartyName: input.counterpartyName || '未指定往来方', amount: input.amount, pendingClaim: false, details: input.details || {} } }) }))
}
export async function decideBrandFinance(kind: FinanceKind, id: string, version: number, approved: boolean, reason: string): Promise<BrandFinanceRecord> {
  const path = kind === 'INCOME' ? `finance/income-records/${encodeURIComponent(id)}/department-review` : `finance/payment-requests/${encodeURIComponent(id)}/approve`
  return mapRecord(await requestInternal<FinanceRecordDto>(path, { method: 'POST', body: JSON.stringify({ version, approved, reason }) }))
}
export async function returnBrandIncome(id: string, version: number, reason: string): Promise<BrandFinanceRecord> {
  return mapRecord(await requestInternal<FinanceRecordDto>(`finance/income-records/${encodeURIComponent(id)}/return`, { method: 'POST', body: JSON.stringify({ version, reason }) }))
}
export async function returnBrandPayment(id: string, version: number, reason: string): Promise<BrandFinanceRecord> {
  return mapRecord(await requestInternal<FinanceRecordDto>(`finance/payment-requests/${encodeURIComponent(id)}/return`, { method: 'POST', body: JSON.stringify({ version, reason }) }))
}
export async function reviewBrandPayment(id: string, version: number, approved: boolean, reason: string): Promise<BrandFinanceRecord> {
  return mapRecord(await requestInternal<FinanceRecordDto>(`finance/payment-requests/${encodeURIComponent(id)}/invoice-review`, { method: 'POST', body: JSON.stringify({ version, approved, reason }) }))
}
/**
 * 品牌财务附件走文件柜原子业务上传：单次 multipart 创建文档、固定版本与业务关联，
 * 用途保留 EVIDENCE/INVOICE/PAYMENT_PROOF，不再回退旧 JSON+Base64 POST。
 * 返回后端递增后的真实单据版本，调用方不得自行 version+1。
 */
export async function attachBrandFinance(kind: FinanceKind, id: string, version: number, file: BusinessAttachmentFile, attachmentType: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF' = kind === 'INCOME' ? 'EVIDENCE' : 'PAYMENT_PROOF'): Promise<number> {
  const uploaded = await uploadFinanceDocumentAttachment({
    kind,
    recordId: id,
    recordVersion: version,
    file,
    purpose: attachmentType,
  })
  return uploaded.businessVersion
}
export async function confirmBrandFinance(kind: FinanceKind, id: string, input: { version: number; amount: number; accountReferenceId: string | null; accountName: string; bankName: string; maskedAccountNumber: string; evidenceAttachmentIds: string[]; occurredAt: string; accountSource: 'OWN' | 'OTHER'; otherAccountReason?: string; bankTransactions?: Array<{ amount: number; accountReferenceId: string | null; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; bankTransactionReference?: string; counterpartyName?: string; counterpartyMaskedAccountNumber?: string; evidenceAttachmentIds: string[]; accountSource: 'OWN' | 'OTHER'; otherAccountReason?: string }>; obligationAllocations?: Array<{obligationId:string;amount:number}> }): Promise<BrandFinanceRecord> {
  const path = kind === 'INCOME' ? 'finance/income-records' : 'finance/payment-requests'
  return mapRecord(await requestInternal<FinanceRecordDto>(`${path}/${encodeURIComponent(id)}/confirm`, { method: 'POST', body: JSON.stringify({ ...input, idempotencyKey: `${kind.toLowerCase()}-confirm:${id}` }) }))
}
export interface BrandBankAccount { subjectId?: string | null; accountReferenceId: string; accountName: string; bankName: string; maskedAccountNumber: string; departmentId: string | null; status: string; accountAttribute?: string | null; accountHolder?: string | null }
export function listBrandConfirmationBankAccounts(kind: FinanceKind, id: string): Promise<BrandBankAccount[]> {
  const path = kind === 'INCOME' ? 'income-records' : 'payment-requests'
  return requestInternal<BrandBankAccount[]>(`finance/${path}/${encodeURIComponent(id)}/confirmation-bank-accounts`)
}
export function listBrandBankAccounts(): Promise<BrandBankAccount[]> { return requestInternal<BrandBankAccount[]>('finance/bank-accounts?status=ACTIVE') }
export interface BrandManagedBankAccount { accountReferenceId: string; subjectId: string; departmentId: null; accountName: string; bankName: string; maskedAccountNumber: string; status: string; version: number; accountAttribute?: string | null; accountHolder?: string | null; allowedActions?: readonly string[] }
export function getBrandBankAccountContext(signal?: AbortSignal): Promise<AccountSetBankAccountContext> {
  return requestInternal('finance/context?include=bankAccountScopes', { signal })
}
type BrandBankAccountInput = { accountName: string; bankName: string; maskedAccountNumber: string; accountAttribute?: string; accountHolder?: string }
export function listManagedBrandBankAccounts(status = 'ACTIVE'): Promise<BrandManagedBankAccount[]> {
  return requestInternal<BrandManagedBankAccount[]>(`finance/bank-accounts?${new URLSearchParams({ status })}`)
}
export function createBrandBankAccount(input: BrandBankAccountInput): Promise<BrandManagedBankAccount> {
  return requestInternal<BrandManagedBankAccount>('finance/bank-accounts', { method: 'POST', body: JSON.stringify(input) })
}
export function updateBrandBankAccount(accountReferenceId: string, expectedVersion: number, input: BrandBankAccountInput): Promise<BrandManagedBankAccount> {
  return requestInternal<BrandManagedBankAccount>(`finance/bank-accounts/${encodeURIComponent(accountReferenceId)}`, {
    method: 'PUT', body: JSON.stringify({ account: input, expectedVersion }),
  })
}
export function setBrandBankAccountStatus(account: BrandManagedBankAccount, active: boolean): Promise<void> {
  return requestInternal<void>(`finance/bank-accounts/${encodeURIComponent(account.accountReferenceId)}/status`, {
    method: 'PUT', body: JSON.stringify({ active, expectedVersion: account.version }),
  })
}
export function deleteBrandBankAccount(account: BrandManagedBankAccount, reason: string): Promise<void> {
  return requestInternal<void>(`finance/bank-accounts/${encodeURIComponent(account.accountReferenceId)}/delete`, {
    method: 'POST', body: JSON.stringify({ expectedVersion: account.version, reason }),
  })
}
export interface BrandFinanceCounterpartyOption { category: FinanceUnitCategory; objectId: string; name: string; subjectId?: string | null; departmentId?: string | null; departmentName?: string | null; mapped?: boolean }
export function listBrandFinanceCounterparties(category: BrandFinanceCounterpartyOption['category']): Promise<BrandFinanceCounterpartyOption[]> {
  const query = new URLSearchParams({ category })
  return requestInternal<BrandFinanceCounterpartyOption[]>(`finance/counterparty-options?${query}`)
}
export function createBrandFinanceCustomer(name: string): Promise<BrandFinanceCounterpartyOption> {
  return requestInternal<BrandFinanceCounterpartyOption>('finance/customers', { method: 'POST', body: JSON.stringify({ name }) })
}
export interface BrandFinanceObligation extends Partial<FinanceObligationDisplay> {
  id: string; subjectId: string; subjectName: string; counterpartyKind: 'CUSTOMER' | 'DEPARTMENT' | 'SUBJECT'; counterpartyId: string
  counterpartyName: string; direction: 'INCOME' | 'OUTFLOW'; amount: number; remainingAmount: number
  state: string; sourceRecordId?: string | null; financialEventId?: string | null; createdAt: string
}
export interface BrandFinanceObligationPage { items: BrandFinanceObligation[]; page: number; pageSize: number; total: number }
type ObligationFilters = { counterpartyKind?: string; counterpartyId?: string; direction?: string; state?: string }
type ObligationPageInput = ObligationFilters & { page: number; pageSize: number }
interface ObligationLedgerDto {
  page?: { items: Array<Partial<FinanceObligationDisplay> & { obligation: Omit<BrandFinanceObligation, 'subjectName' | 'counterpartyName' | 'sourceRecordId' | 'financialEventId'>; subjectName?: string | null; counterpartyName?: string | null; sourceRecordId?: string | null; financialEventId?: string | null }>; page: number; pageSize: number; total: number }
  summary?: { total: number; receivable: number; payable: number; openAmount: number }
}
function obligationQuery(params: ObligationPageInput, sections: string) {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) })
  for (const [key, value] of Object.entries(params)) if (key !== 'page' && key !== 'pageSize' && value) query.set(key, String(value))
  query.set('sections', sections)
  return query
}
function obligationPage(result: ObligationLedgerDto): BrandFinanceObligationPage {
  if (!result.page) throw new Error('往来台账响应缺少记录区块，请刷新后重试。')
  return { ...result.page, items: result.page.items.map(row => ({ ...row.obligation, obligationNo: row.obligationNo, subjectDisplay: row.subjectDisplay, counterpartyDisplay: row.counterpartyDisplay, successorObligationNo: row.successorObligationNo, subjectName: financePartyName(row.subjectDisplay), counterpartyName: financePartyName(row.counterpartyDisplay), sourceRecordId: row.sourceRecordId, financialEventId: row.financialEventId })) }
}
export async function listBrandFinanceObligations(params: ObligationPageInput, signal?: AbortSignal): Promise<BrandFinanceObligationPage> {
  return obligationPage(await requestInternal<ObligationLedgerDto>(`finance/obligations?${obligationQuery(params, 'items')}`, { signal }))
}
/** 确认候选必须覆盖后端分页结果，不能将第一页冒充完整目录。 */
export async function listBrandFinanceObligationCandidates(params: ObligationFilters, signal?: AbortSignal): Promise<BrandFinanceObligation[]> {
  const first = await listBrandFinanceObligations({ ...params, page: 1, pageSize: 100 }, signal)
  if (first.page !== 1 || !Number.isSafeInteger(first.pageSize) || first.pageSize <= 0
    || !Number.isSafeInteger(first.total) || first.total < 0) throw new Error('往来候选分页信息不完整，请刷新后重试。')
  const result = [...first.items]
  const seen = new Set(result.map(row => row.id))
  const pageCount = Math.ceil(first.total / first.pageSize)
  for (let page = 2; page <= pageCount; page += 1) {
    const next = await listBrandFinanceObligations({ ...params, page, pageSize: first.pageSize }, signal)
    if (next.page !== page || next.pageSize !== first.pageSize || next.total !== first.total
      || !next.items.length || next.items.some(row => seen.has(row.id)))
      throw new Error('往来候选已变化或分页响应异常，请刷新后重试。')
    next.items.forEach(row => seen.add(row.id))
    result.push(...next.items)
  }
  if (seen.size !== result.length || result.length !== first.total) throw new Error('往来候选未完整加载，请刷新后重试。')
  return result
}
export interface BrandFinanceAttachment extends FinanceAttachmentDisplayMetadata { attachmentId: string; filename: string; attachmentType: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF'; documentVersionId: string; contentUrl: string }
export function listBrandFinanceDocumentEvidence(kind: FinanceKind, id: string): Promise<FinanceDocumentEvidence[]> {
  return requestInternal<unknown>(`finance/${kind === 'INCOME' ? 'income-records' : 'payment-requests'}/${encodeURIComponent(id)}/document-evidence`)
    .then(value => readFinanceDocumentEvidence(value, kind))
}
/** 生产读取统一走文件柜版本证据接口；旧 list/contents 端点由 WP-D 移除。 */
export async function listBrandFinanceAttachments(kind: FinanceKind, id: string): Promise<BrandFinanceAttachment[]> {
  const rows = await listBrandFinanceDocumentEvidence(kind, id)
  return rows.map(row => ({
    ...financeAttachmentDisplayMetadata(row),
    attachmentId: row.attachmentId,
    filename: row.originalFilename,
    attachmentType: row.attachmentType,
    documentVersionId: row.documentVersionId,
    contentUrl: row.contentUrl,
  }))
}
export function listBrandPaymentAttachments(id: string): Promise<BrandFinanceAttachment[]> { return listBrandFinanceAttachments('PAYMENT', id) }
/** 只用后端下发的固定版本地址；缺失即契约错误，不拼接旧附件 URL。 */
export function brandFinanceAttachmentUrl(_kind: FinanceKind, _id: string, attachment: BrandFinanceAttachment, preview = false): string {
  if (!attachment.contentUrl) throw new Error('文件柜凭证缺少固定版本下载地址，请刷新后重试。')
  return documentVersionContentUrl(attachment.documentVersionId, useBrandBusinessContextStore().selectedDepartmentId, preview)
}
export function removeBrandFinanceAttachment(kind: FinanceKind, id: string, attachmentId: string, version: number, signal?: AbortSignal): Promise<BrandFinanceRecord> {
  const collection = kind === 'INCOME' ? 'income-records' : 'payment-requests'
  return requestInternal<FinanceRecordDto>(`finance/${collection}/${encodeURIComponent(id)}/document-evidence/${encodeURIComponent(attachmentId)}`, { method: 'DELETE', body: JSON.stringify({ expectedVersion: version }), signal }).then(mapRecord)
}
export async function listBrandFinanceHistory(id: string): Promise<Array<{ eventType: string; actorName: string; occurredAt: string; detail?: string }>> { return readBrandFinanceAudit('INCOME', id, 'workflow') }
export async function listBrandPaymentHistory(id: string): Promise<Array<{ eventType: string; actorName: string; occurredAt: string; detail?: string }>> { return readBrandFinanceAudit('PAYMENT', id, 'workflow') }

export async function listBrandFinanceRecords(kind: FinanceKind, signal?: AbortSignal): Promise<BrandFinanceRecord[]> {
  const path = kind === 'INCOME' ? 'finance/income-records' : 'finance/payment-requests'
  const result = await requestInternal<FinancePageDto | FinanceRecordDto[]>(path, { signal })
  if (Array.isArray(result)) return result.map(mapRecord)
  if (result.page !== 1 || !Number.isSafeInteger(result.pageSize) || result.pageSize <= 0 || !Number.isSafeInteger(result.total) || result.total < 0) throw new Error('财务记录分页信息不完整，请刷新后重试。')
  const rows = [...result.items]
  const seen = new Set(rows.map(row => row.id))
  for (let page = 2; page <= Math.ceil(result.total / result.pageSize); page += 1) {
    const next = await requestInternal<FinancePageDto>(`${path}?${new URLSearchParams({ page: String(page), pageSize: String(result.pageSize) })}`, { signal })
    if (next.page !== page || next.pageSize !== result.pageSize || next.total !== result.total || !next.items.length || next.items.some(row => seen.has(row.id))) throw new Error('财务记录已变化，请刷新后重试。')
    next.items.forEach(row => seen.add(row.id))
    rows.push(...next.items)
  }
  if (seen.size !== rows.length || rows.length !== result.total) throw new Error('财务记录未完整加载，请刷新后重试。')
  return rows.map(mapRecord)
}

export async function getBrandFinanceRecord(kind: FinanceKind, id: string, signal?: AbortSignal): Promise<BrandFinanceRecord> {
  const path = kind === 'INCOME' ? 'finance/income-records' : 'finance/payment-requests'
  return mapRecord(await requestInternal<FinanceRecordDto>(`${path}/${encodeURIComponent(id)}`, { signal }))
}

export function financeError(error: unknown): string {
  if (error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)) return error.message
  if ((error as InternalAuthError)?.status === 403) return '当前品牌主体没有财务业务访问权限。'
  return '财务信息暂时无法加载，请刷新后重试。'
}
