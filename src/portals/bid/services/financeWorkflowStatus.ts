import { financeWorkflowDisplayStatus, statusLabel, statusOptions, statusTagMeta, type StatusDomain } from '../../../shared/labels/statusCatalog'

export type FinanceWorkflowKind = 'PAYMENT' | 'INCOME'

export type FinanceWorkflowStatusTone = 'success' | 'warning' | 'danger' | 'info' | 'primary'

export interface FinanceWorkflowStatusOption {
  value: string
  label: string
}

const optionStatuses: Record<FinanceWorkflowKind, string[]> = {
  PAYMENT: ['DRAFT', 'SUPERVISOR_REVIEW', 'TICKET_PENDING', 'INVOICE_REVIEW', 'AWAITING_PAYMENT', 'AWAITING_EXTERNAL_PAYMENT', 'RETURNED', 'COMPLETED'],
  INCOME: ['DRAFT', 'SUBMITTED', 'AWAITING_EXTERNAL_INCOME', 'FINANCE_PENDING', 'RETURNED', 'COMPLETED'],
}

export function financeWorkflowStatusLabel(kind: FinanceWorkflowKind, status: string | null | undefined, executionRole?: string): string {
  return statusLabel(domainFor(kind), financeWorkflowDisplayStatus(status || '', executionRole))
}

export function financeWorkflowStatusOptions(kind: FinanceWorkflowKind, includePendingClaim = false): FinanceWorkflowStatusOption[] {
  const statuses = [
    ...optionStatuses[kind],
    ...(kind === 'INCOME' && includePendingClaim ? ['PENDING_CLAIM'] : []),
  ]
  return statusOptions(domainFor(kind), statuses)
}

export function financeWorkflowStatusTone(kind: FinanceWorkflowKind, status: string | null | undefined): FinanceWorkflowStatusTone {
  return statusTagMeta(domainFor(kind), status).tone
}

function domainFor(kind: FinanceWorkflowKind): StatusDomain {
  return kind === 'PAYMENT' ? 'finance.payment' : 'finance.income'
}
