import type { FinanceRecordViewModel, FinanceListAction } from '../../types/finance/FinanceModels'
import { financeAttachmentType } from '../../mappings/financeAttachmentPolicy'

/**
 * 生命周期按钮消费服务端动作，具体命令与路由由门户 adapter 执行。
 * 每行最多标记一个正向主动作（提交、审核、票据审核、确认收付、委托完成）；
 * “退回”使用同规格警示色实心按钮；付款凭证在付款确认内办理；补票、补充回单属于材料补充，
 * 使用描边按钮；“查看”等导航动作保持文字链接。
 */
export function financeListActions(row: FinanceRecordViewModel, submitWithEdit = true): FinanceListAction[] {
  const allowed = new Set(row.allowedActions || [])
  const result: FinanceListAction[] = []
  if (allowed.has('READ')) result.push({ action: 'view', label: '查看', emphasis: 'secondary' })
  if (allowed.has('EDIT')) result.push({ action: 'edit', label: '修改', emphasis: 'secondary' })
  if (allowed.has('SUBMIT') && (submitWithEdit || !allowed.has('EDIT'))) result.push({ action: 'submit', label: '提交', emphasis: 'primary' })
  const review = allowed.has('APPROVE') || allowed.has('INCOME_APPROVE')
  if (review) result.push({ action: 'approve', label: '审核', emphasis: 'primary' }, { action: 'return', label: '退回', source: 'department-review', tone: 'warning', emphasis: 'negative' })
  const attachmentType = financeAttachmentType(row)
  if (attachmentType === 'EVIDENCE' && allowed.has('ATTACH')) result.push({ action: 'attachment', label: '补充回单', emphasis: 'outline' })
  if (attachmentType === 'INVOICE' && row.status === 'TICKET_PENDING' && allowed.has('ATTACH')) result.push({ action: 'attachment', label: '补票', emphasis: 'outline' })
  if (allowed.has('INVOICE_REVIEW')) result.push({ action: 'invoice-review', label: '票据审核', emphasis: 'primary' }, { action: 'return', label: '退回', source: 'invoice-review', tone: 'warning', emphasis: 'negative' })
  if (allowed.has('INCOME_RETURN')) result.push({ action: 'return', label: '退回', source: 'income-confirm', tone: 'warning', emphasis: 'negative' })
  if (allowed.has('PAYMENT_RETURN')) result.push({ action: 'return', label: '退回', source: 'payment-return', tone: 'warning', emphasis: 'negative' })
  const canConfirm = row.kind === 'INCOME'
    ? allowed.has('INCOME_CONFIRM')
    : allowed.has('PAYMENT_CONFIRM') && row.status === 'AWAITING_PAYMENT'
  if (canConfirm) result.push({ action: 'confirm', label: row.kind === 'INCOME' ? '到账确认' : '付款确认', emphasis: 'primary' })
  if (allowed.has('EXTERNAL_PAYMENT_COMPLETE')) result.push({ action: 'external-complete', label: '确认委托完成', emphasis: 'primary' })
  if (allowed.has('EXTERNAL_INCOME_COMPLETE')) result.push({ action: 'external-complete', label: '确认委托收款完成', emphasis: 'primary' })
  return result
}
