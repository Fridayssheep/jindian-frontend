import { statusLabel } from '../labels/statusCatalog'
import type { FinanceRecordViewModel } from '../types/finance/FinanceModels'

type RecordWithApplicant = Pick<FinanceRecordViewModel, 'details' | 'typeCode'> & { applicantName?: string | null; applicantAccountExists?: boolean }
export function financeApplicantName(row: RecordWithApplicant) {
  return row.applicantName?.trim() || (row.applicantAccountExists ? '姓名未记录' : '申请人信息缺失')
}
export function financeBusinessType(row: Pick<FinanceRecordViewModel, 'typeCode'>) {
  return statusLabel('brand.assistanceFinanceType', row.typeCode, '') || statusLabel('finance.eventType', row.typeCode, row.typeCode ? '业务类型无法识别' : '业务类型未记录')
}
export function financeRecordNumber(row: Pick<FinanceRecordViewModel, 'id' | 'kind' | 'details'>) {
  const key = row.kind === 'INCOME' ? 'receiptNumber' : 'applicationNumber'
  const number = row.details?.[key]
  return typeof number === 'string' && number.trim() ? number.trim() : row.id
}
/** 只消费明确保存的来源快照，不按名称推断任务关系。 */
export function financeRecordTasks(row: Pick<FinanceRecordViewModel, 'details'>) {
  const details = row.details || {}
  const lines = (Array.isArray(details.feeLines) ? details.feeLines : Array.isArray(details.allocations) ? details.allocations : []) as Record<string, unknown>[]
  const value = (...values: unknown[]) => values.find((item): item is string => typeof item === 'string' && Boolean(item.trim())) || ''
  return {
    primary: value(details.caseNameSnapshot, details.caseName, details.primaryTaskName, details.linkedPrimaryTaskName, ...lines.map(line => line.caseName)),
    secondary: value(details.taskNameSnapshot, details.taskName, details.linkedTaskName, ...lines.map(line => line.taskName)),
    project: value(details.projectNameSnapshot, details.projectName, details.linkedProjectName, ...lines.map(line => line.projectName)),
  }
}

/** 停用业务仍按原事实显示，不把到账事实或未知类型猜成新的可办理收入。 */
export function isRetiredIncomeRecord(row: { kind?: string | null; typeCode?: string | null; status?: string | null; invoiceMode?: string | null; details?: Record<string, unknown> | null } | null | undefined): boolean {
  return row?.kind === 'INCOME' && (row.typeCode === 'UNCLAIMED' || row.status === 'PENDING_CLAIM' || row.invoiceMode === 'PENDING_CLAIM' || row.details?.arrivalType === 'UNCLAIMED')
}
