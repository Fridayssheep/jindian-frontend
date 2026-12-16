import { request } from '../management/configuration'

/** 管理端银行卡只接收脱敏账号；部门可见范围契约固定为 CardView / ShareView。 */
export interface BankCardView {
  accountReferenceId: string
  subjectId: string
  subjectName: string
  sourceDepartmentId: string | null
  sourceDepartmentName: string | null
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute: string | null
  status: string
}

export interface BankCardDepartment {
  departmentId: string
  departmentName: string
}

export interface BankCardDepartmentShare {
  shareId: string
  accountReferenceId: string
  subjectId: string
  targetDepartmentId: string
  targetDepartmentName: string
  status: 'ACTIVE' | 'INACTIVE'
  version: number
  reason: string
  updatedByAccountId: string
  updatedAt: string
}

export interface BankCardDepartmentShareDetail {
  card: BankCardView
  shares: BankCardDepartmentShare[]
  candidates: BankCardDepartment[]
  allowedActions: string[]
  unavailableReason: string | null
}

export interface BankCardDepartmentShareCreate {
  targetDepartmentId: string
  reason: string
}

export interface BankCardDepartmentShareUpdate {
  active: boolean
  expectedVersion: number
  reason: string
}

const base = '/api/internal/admin/finance/bank-accounts'

export const bankAccountDepartmentSharesApi = {
  listCards: () => request<BankCardView[]>(base),
  detail: (accountId: string) => request<BankCardDepartmentShareDetail>(base + '/' + encodeURIComponent(accountId) + '/department-shares'),
  create: (accountId: string, body: BankCardDepartmentShareCreate) => request<BankCardDepartmentShare>(base + '/' + encodeURIComponent(accountId) + '/department-shares', 'POST', body),
  update: (accountId: string, shareId: string, body: BankCardDepartmentShareUpdate) => request<BankCardDepartmentShare>(base + '/' + encodeURIComponent(accountId) + '/department-shares/' + encodeURIComponent(shareId), 'PUT', body),
}
