export interface FinanceAttachmentContext {
  kind: string
  status: string
  executionRole?: string | null
}

/** 当前节点唯一的上传用途；角色和对象授权仍由服务端 ATTACH 及命令校验。 */
export function financeAttachmentType(row: FinanceAttachmentContext | null | undefined): 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF' | null {
  if (!row) return null
  if (['DRAFT', 'RETURNED'].includes(row.status)) return row.kind === 'INCOME' ? 'EVIDENCE' : row.kind === 'PAYMENT' ? 'INVOICE' : null
  if (row.kind !== 'PAYMENT') return null
  if (row.status === 'TICKET_PENDING') return 'INVOICE'
  if (row.status === 'AWAITING_PAYMENT' && row.executionRole !== 'DELEGATED_PAYMENT') return 'PAYMENT_PROOF'
  return null
}

export function financeInvoiceAttachmentIssue(input: {
  attachments?: { attachmentType: string }[]
  loading: boolean
  error?: string
}): string {
  if (input.loading) return '正在核对发票/票据，请稍候。'
  if (input.error) return '发票/票据读取失败，请重试。'
  if (!input.attachments?.some(item => item.attachmentType === 'INVOICE')) return '尚无可审核的发票/票据，请先补充票据；付款凭证不能代替票据。'
  return ''
}

export function financeInvoiceReviewIssue(input: Parameters<typeof financeInvoiceAttachmentIssue>[0] & {
  record?: (FinanceAttachmentContext & { invoiceMode?: string | null; allowedActions?: string[] | null }) | null
}): string {
  const row = input.record
  if (!row || row.kind !== 'PAYMENT' || !['INVOICE_REVIEW', 'TICKET_PENDING'].includes(row.status)
    || !['INVOICE_FIRST', 'PAID_BEFORE_INVOICE'].includes(row.invoiceMode || '') || !row.allowedActions?.includes('INVOICE_REVIEW')) {
    return '当前记录不在可办理的票据审核节点，请刷新后重试。'
  }
  return financeInvoiceAttachmentIssue(input)
}
