import { computed, toRef, type Ref } from 'vue'

import type { PaymentRequestFeeLine, PaymentRequestFormFields, PaymentRequestFieldPatch } from '../../types/finance/PaymentRequestFormTypes'
import { financePayeeMissingItems, financePayeeSelectionComplete, readFinancePayeeSelection } from '../../mappings/financePayee'

/** 共用表单计算与编辑意图，不持有门户请求或复制父级草稿。 */
export function usePaymentRequestForm<Line extends PaymentRequestFeeLine>(
  fields: Readonly<Ref<PaymentRequestFormFields<Line>>>,
  change: (patch: PaymentRequestFieldPatch) => void,
) {
  const total = computed(() => paymentRequestTotal(fields.value.feeLines))
  function updateField(field: keyof PaymentRequestFieldPatch, value: string) {
    const patch: PaymentRequestFieldPatch = { [field]: value }
    if ((field === 'payeeAccountName' || field === 'payeeBankName') && value.trim() !== fields.value[field].trim()
      && fields.value.storedPayeeBankCard) {
      if (fields.value.payeeBankCard === fields.value.storedPayeeBankCard) patch.payeeBankCard = ''
      patch.storedPayeeBankCard = ''
    }
    change(patch)
  }
  return { total, updateField }
}

/** 公共填写核心。门户扩展行通过适配器回填，不解析任务、来源或授权。 */
export function paymentRequestTotal(lines: PaymentRequestFeeLine[]) {
  return Math.round(lines.reduce((sum, line) => sum + Number(line.amount || 0), 0) * 100) / 100
}

export function paymentRequestLinesValid(lines: PaymentRequestFeeLine[], requireRemark = false) {
  return lines.length > 0 && lines.every(line => Number.isFinite(Number(line.amount)) && Number(line.amount) > 0
    && (!requireRemark || Boolean(line.remark.trim())))
}

export function paymentRequestAccountComplete(fields: Pick<PaymentRequestFormFields, 'payeeAccountName' | 'payeeBankCard' | 'payeeBankName'>) {
  return Boolean(fields.payeeAccountName.trim() && fields.payeeBankCard.trim() && fields.payeeBankName.trim())
}

/** 目录账户和本笔手填账户共用提交校验。 */
export function paymentRequestPayeeComplete(fields: PaymentRequestFormFields) {
  return financePayeeSelectionComplete(fields)
}

/** 提交前未完成项：按表单顺序列出中文提示，供底部“还差几项”提示与提交校验共用。 */
export function paymentRequestMissingItems(fields: PaymentRequestFormFields, options: {
  feeRemarkRequired?: boolean
  bankLabels?: { accountName: string; bankCard: string; bankName: string }
} = {}): string[] {
  const labels = options.bankLabels || { accountName: '收款账户户名', bankCard: '收款银行卡号', bankName: '收款开户银行' }
  const lines = Array.isArray(fields.feeLines) ? fields.feeLines : []
  const items: string[] = []
  if (!lines.length) items.push('费用明细：至少保留一条记录')
  else {
    if (lines.some(line => !Number.isFinite(Number(line.amount)) || Number(line.amount) <= 0)) items.push('费用明细金额：逐行填写大于 0 的金额')
    if (options.feeRemarkRequired && lines.some(line => !line.remark.trim())) items.push('费用明细说明：逐行填写费用内容')
  }
  items.push(...financePayeeMissingItems(fields))
  return items
}

export function readPaymentRequestFields<Line extends PaymentRequestFeeLine = PaymentRequestFeeLine>(
  details: Record<string, unknown> = {},
  options?: { adaptLine?: (line: Record<string, unknown>, common: PaymentRequestFeeLine) => Line; emptyLines?: Line[]; savedRecord?: boolean },
): PaymentRequestFormFields<Line> {
  const lines = Array.isArray(details.feeLines) ? details.feeLines : []
  return {
    ...readFinancePayeeSelection(details, options?.savedRecord),
    businessRemark: String(details.businessRemark || ''),
    feeLines: lines.length ? lines.map(value => {
      const line = value && typeof value === 'object' ? value as Record<string, unknown> : {}
      const common = { remark: String(line.remark || ''), amount: Number(line.amount || 0) }
      return options?.adaptLine ? options.adaptLine(line, common) : common as Line
    }) : (options?.emptyLines || []).map(line => ({ ...line })),
  }
}

/** 父级拥有响应式草稿；共用增删行与字段回填，不复制表单真相。 */
export function usePaymentRequestFields<Line extends PaymentRequestFeeLine>(fields: PaymentRequestFormFields<Line>) {
  const { total, updateField } = usePaymentRequestForm(toRef(() => fields), patch => Object.assign(fields, patch))
  function addLine(line: Line) { fields.feeLines.push(line) }
  function removeLine(index: number) {
    if (fields.feeLines.length <= 1 || index < 0 || index >= fields.feeLines.length) return false
    fields.feeLines.splice(index, 1)
    return true
  }
  return { total, updateField, addLine, removeLine }
}
