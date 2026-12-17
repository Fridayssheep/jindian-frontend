import type { InternalTenderEntrustmentRow } from '../../services/tender/entrustments'

const REVIEW_ACTIONS = [
  'REVIEW_RETURN',
  'REVIEW_REJECT',
  'REVIEW_ACCEPT_EXISTING_PROJECT',
  'REVIEW_ACCEPT_FILING',
] as const

function canEditRow(row: InternalTenderEntrustmentRow): boolean {
  return row.allowedActions?.includes('SAVE_DRAFT') === true
}

export function editLabel(row: InternalTenderEntrustmentRow): string {
  if (!canEditRow(row)) return ''
  if (row.status === 'DRAFT') return '编辑草稿'
  if (row.status === 'RETURNED_FOR_SUPPLEMENT') return '补充编辑'
  return ''
}

export function canReviewRow(row: InternalTenderEntrustmentRow): boolean {
  return row.status === 'SUBMITTED'
    && REVIEW_ACTIONS.some(action => row.allowedActions?.includes(action) === true)
}

export function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) return value.length ? value.join('；') : '—'
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value)) return new Date(value).toLocaleString('zh-CN')
  return String(value)
}
