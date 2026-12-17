import { statusLabel } from '../../../../shared/labels/statusCatalog'
import type { FinanceRecordDetailEvent } from '../../../../shared/types/finance/FinanceRecordDetailTypes'
import type { FinanceWorkflowAudit } from '../../services/finance/audit'

export function bidFinanceHistory(
  kind: 'INCOME' | 'PAYMENT',
  history: readonly FinanceWorkflowAudit[] = [],
  creationDetail: (code: string) => string = () => '',
): FinanceRecordDetailEvent[] {
  const domain = kind === 'INCOME' ? 'finance.incomeWorkflowEvent' : 'finance.paymentWorkflowEvent'
  let awaitingCompletion = false
  return history.map((item, index) => {
    // 附件绑定保留单据原状态，历史审计通过详情字段区分这次操作。
    const attachment = /^(文件柜附件|附件)[:：][0-9a-f-]{36}$/i.exec(item.detail || '')
    const removedReceipt = item.detail?.trim() === '移除回单'
    let title = statusLabel(domain, item.eventType, '历史办理')
    if (kind === 'INCOME' && !attachment && !removedReceipt) {
      if (['INCOME_SUBMITTED_TO_FINANCE', 'BID_INCOME_SUBMITTED_TO_FINANCE', 'FINANCE_PENDING', 'AWAITING_EXTERNAL_INCOME'].includes(item.eventType)) {
        awaitingCompletion = true
      } else if (item.eventType === 'COMPLETED') {
        // 本方到账另记 FUNDS_CONFIRMED；确认阶段的 COMPLETED 是委托收款完成。
        if (awaitingCompletion) title = '确认委托收款完成'
        awaitingCompletion = false
      } else if (['SUBMITTED', 'RETURNED', 'FUNDS_CONFIRMED'].includes(item.eventType)) {
        awaitingCompletion = false
      }
    }
    return {
      key: `${item.eventType}-${item.occurredAt}-${index}`,
      actor: item.actorName || '办理人未提供',
      occurredAt: item.occurredAt ? new Date(item.occurredAt).toLocaleString('zh-CN') : '时间未记录',
      title: attachment ? (attachment[1] === '文件柜附件' ? '关联文件柜凭证' : '上传附件')
        : removedReceipt ? '移除回单' : title,
      detail: attachment ? (attachment[1] === '文件柜附件' ? '已关联文件柜固定版本，后续文档更新不会替换本次凭证。' : '已上传并关联本单附件。')
        : removedReceipt ? '已移除本单回单关联，文件柜原文件和历史审计保留。' : item.eventType === 'CREATED' && item.detail
        ? creationDetail(item.detail) : item.detail || '',
    }
  })
}
