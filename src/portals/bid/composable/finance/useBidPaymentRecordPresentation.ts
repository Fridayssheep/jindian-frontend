import { financeResponsibilityName, financeResponsibilityNames, financePartyName, financeCashPartyNames } from '../../../../shared/mappings/financePartyPresentation'
import { maskFinanceAccountNumber } from '../../../../shared/mappings/financePayee'
import { statusLabel } from '../../../../shared/labels/statusCatalog'
import { computed, type Ref } from 'vue'
import type { InternalFinanceWorkflow } from '../../services/finance/types'
import type { PaymentReceiptAttachment } from '../../services/finance/registrations'
import type { useFinanceDictionaries } from '../../services/useFinanceDictionaries'
import type { FinanceRecordDetailSection, FinanceRecordDetailAttachment } from '../../../../shared/types/finance/FinanceRecordDetailTypes'

export type FinanceListBinding = { caseId?: string; caseName?: string; taskId?: string; taskName?: string; projectName?: string }
export type FinanceRelationNames = { byCase: Record<string, string>; byCaseName: Record<string, string>; byTask: Record<string, string>; byTaskCaseName: Record<string, string> }

/** 投标列表和详情的展示投影；来源事实由调用方提供，不请求业务接口。 */
export function useBidPaymentRecordPresentation(options: {
  kind: Readonly<Ref<'PAYMENT' | 'INCOME'>>
  record: Readonly<Ref<InternalFinanceWorkflow | undefined>>
  attachments: Readonly<Ref<PaymentReceiptAttachment[] | undefined>>
  relationNames: Readonly<Ref<FinanceRelationNames | undefined>>
  dictionaries: ReturnType<typeof useFinanceDictionaries>
  businessTypeNames: Record<string, string>
  bindings: (row: InternalFinanceWorkflow) => FinanceListBinding[]
  money: (value: number | string) => string
  entrustedStatusDisplay: (value: unknown) => string
}) {
  const { kind, record, attachments, relationNames, dictionaries, businessTypeNames, bindings: financeListBindings, money, entrustedStatusDisplay } = options
  function projectDisplay(row: InternalFinanceWorkflow): string {
    const bindings = financeListBindings(row)
    const snapshots = bindings.map(line => line.projectName?.trim()).filter((name): name is string => Boolean(name))
    const detailSnapshot = [row.details?.projectNameSnapshot, row.details?.projectName].find((name): name is string => typeof name === 'string' && Boolean(name.trim()))
    const caseNames = [row.caseId, ...bindings.map(line => line.caseId)].filter((id): id is string => Boolean(id)).map(id => relationNames.value?.byCase[id]).filter((name): name is string => Boolean(name))
    const names = [...new Set([...(detailSnapshot ? [detailSnapshot.trim()] : []), ...snapshots, ...caseNames])]
    if (names.length) return names.join('、')
    return row.projectId ? '项目名称暂不可用' : '未关联项目'
  }
  function caseDisplay(row: InternalFinanceWorkflow): string {
    const bindings = financeListBindings(row)
    const detailName = [row.details?.caseNameSnapshot, row.details?.caseName].find((name): name is string => typeof name === 'string' && Boolean(name.trim()))
    const names = [
      ...(detailName ? [detailName.trim()] : []),
      ...bindings.map(line => line.caseName?.trim()).filter((name): name is string => Boolean(name)),
      ...(row.caseId ? [relationNames.value?.byCaseName[row.caseId] || ''] : []),
      ...bindings.map(line => line.caseId ? relationNames.value?.byCaseName[line.caseId] || '' : ''),
    ].filter(Boolean)
    const unique = [...new Set(names)]
    if (unique.length) return unique.join('、')
    return row.caseId || bindings.some(line => line.caseId) ? '一级任务名称暂不可用' : '未关联一级投标任务'
  }
  function dictionaryDisplayName(type: string, value: unknown, snapshot?: unknown): string {
    const raw = typeof value === 'string' ? value.trim() : ''
    const saved = typeof snapshot === 'string' ? snapshot.trim() : ''
    const match = dictionaries.items.value.find(item => item.type === type && (item.code === raw || item.legacyValue === raw || item.name === raw))
    const label = saved || match?.name || ''
    return label && label !== raw ? label : ''
  }
  function paymentTypeDisplay(row: InternalFinanceWorkflow): string {
    const details = row.details || {}
    const category = dictionaryDisplayName('FIN_PAYMENT_CATEGORY', details.financeCategoryCode || details.financeCategory, details.financeCategoryName || details.financeCategoryLabel)
    const subcategory = dictionaryDisplayName('FIN_PAYMENT_SUBCATEGORY', details.financeSubcategoryCode || details.financeSubcategory, details.financeSubcategoryName || details.financeSubcategoryLabel)
    const labels = [...new Set([category, subcategory].filter(Boolean))]
    if (labels.length) return labels.join(' / ')

    return '财务科目未记录'
  }
  function paymentCounterpartyDisplay(row: InternalFinanceWorkflow): string {
    return financeResponsibilityName(row.partyDisplay)
  }
  function recordNumberDisplay(row: InternalFinanceWorkflow): string {
    const number = kind.value === 'INCOME'
      ? row.details?.receiptNumber ?? row.details?.applicationNumber
      : row.details?.applicationNumber
    if (typeof number === 'string' && number.trim()) return number.trim()
    return row.status === 'DRAFT' ? '未提交草稿' : '编号待补充'
  }
  function hasDraftRelationship(rows: InternalFinanceWorkflow['relationshipResponsibilities']): boolean {
    return rows?.some((row) => row.snapshotSourceCode === 'REGISTRATION_DRAFT') ?? false
  }
  function applicantDisplay(row: InternalFinanceWorkflow): string {
    const name = row.applicantName?.trim()
    if (name) return name
    return row.applicantAccountExists ? '姓名未记录' : '申请人信息缺失'
  }
  function invoiceModeDisplay(value: string | null): string {
    return statusLabel('finance.invoiceMode', value, '未记录')
  }
  function dictionaryDetailDisplay(type: string, value: unknown, snapshot: unknown, fallback: string): string {
    const code = typeof value === 'string' ? value.trim() : ''
    const saved = typeof snapshot === 'string' ? snapshot.trim() : ''
    if (saved) return saved
    if (!code) return '—'
    const label = dictionaries.label(type, code)
    if (label !== code) return label
    return /[\u3400-\u9fff]/.test(code) ? code : fallback
  }
  function detailText(value: unknown, fallback = '—'): string {
    if (typeof value === 'string') return value.trim() || fallback
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    return fallback
  }
  const financeDetailSections = computed<FinanceRecordDetailSection[]>(() => {
    const row = record.value
    if (!row) return []
    const details = row.details || {}
    const delegation = row.relationshipResponsibilities?.find(item =>
      item.trustorName || item.trusteeName)
    const feeLines = Array.isArray(details.feeLines) ? details.feeLines as Array<Record<string, unknown>> : []
    const cashParties = row.partyDisplay?.cashParties || []
    const singleCashParty = cashParties.length === 1 ? cashParties[0] : undefined
    const sections: FinanceRecordDetailSection[] = [
      {
        title: '申请信息',
        fields: [
          { label: '业务类型', value: businessTypeNames[row.typeCode] || paymentTypeDisplay(row) },
          { label: '申请人员', value: applicantDisplay(row) },
          { label: '申请日期', value: detailText(details.applicationDate, row.occurredAt ? new Date(row.occurredAt).toLocaleDateString('zh-CN') : '—') },
          { label: '所属部门', value: detailText(details.departmentName) },
          { label: '办理主体', value: detailText(row.subjectName) },
          { label: '一级投标任务', value: caseDisplay(row) },
          { label: '项目名称', value: projectDisplay(row) },
          { label: '二级任务', value: taskDisplay(row) },
        ],
      },
      {
        title: '付款与收款信息',
        fields: [
          { label: '申请金额', value: `¥${money(row.requestedAmount)}` },
          { label: '实际付款金额', value: row.actualAmount == null ? '尚未确认' : `¥${money(row.actualAmount)}` },
          { label: '付款方式', value: invoiceModeDisplay(row.invoiceMode) },
          { label: '一级财务科目', value: dictionaryDetailDisplay('FIN_PAYMENT_CATEGORY', details.financeCategoryCode || details.financeCategory, details.financeCategoryName || details.financeCategoryLabel, '财务科目信息未提供') },
          { label: '二级财务科目', value: dictionaryDetailDisplay('FIN_PAYMENT_SUBCATEGORY', details.financeSubcategoryCode || details.financeSubcategory, details.financeSubcategoryName || details.financeSubcategoryLabel, '财务科目信息未提供') },
          { label: '是否委托', value: entrustedStatusDisplay(details.entrusted) },
          { label: '委托方', value: detailText(delegation?.trustorName || details.entrustingSubjectName) },
          ...(details.entrusted === true ? [{ label: '受托方', value: detailText(delegation?.trusteeName) }] : []),
          { label: '往来方', value: paymentCounterpartyDisplay(row) },
          ...(row.partyDisplay?.responsibilityPartyMode === 'MULTIPLE' ? [{ label: '往来方明细', value: financeResponsibilityNames(row.partyDisplay), wide: true }] : []),
          { label: '付款账户', value: [row.accountName || details.paymentAccountName, row.bankName || details.paymentBankName,
            maskFinanceAccountNumber(row.maskedAccountNumber || details.paymentMaskedAccountNumber)].filter(Boolean).join(' · ') || '尚未记录' },
          ...(singleCashParty ? [{ label: singleCashParty.stage === 'ACTUAL' ? '已确认收款方' : '计划收款方', value: financePartyName(singleCashParty.party) }] : []),
          ...(cashParties.length > 1 ? [{ label: '逐笔收款方', value: financeCashPartyNames(row.partyDisplay), wide: true }] : []),
          { label: '收款账户户名', value: detailText(details.payeeAccountName) },
          { label: '收款账号', value: detailText(maskFinanceAccountNumber(details.payeeBankCard)) },
          { label: '收款开户银行', value: detailText(details.payeeBankName) },
          ...(details.payeeBankCity ? [{ label: '收款账户所在城市', value: detailText(details.payeeBankCity) }] : []),
          ...(details.receiptRemark ? [{ label: '回单备注', value: detailText(details.receiptRemark), wide: true }] : []),
          { label: '请款说明', value: detailText(details.businessRemark), wide: true },
        ],
      },
    ]
    if (feeLines.length) sections.push({
      title: '费用明细',
      columns: [
        { key: 'caseName', label: '一级任务', minWidth: 150 },
        { key: 'taskName', label: '二级任务', minWidth: 150 },
        { key: 'projectName', label: '项目名称', minWidth: 150 },
        { key: 'amount', label: '金额（元）', minWidth: 120, align: 'right' as const },
        { key: 'remark', label: '费用说明', minWidth: 180 },
      ],
      rows: feeLines.map((line, index) => ({
        key: detailText(line.lineId, String(index)),
        caseName: detailText(line.caseName, line.caseId ? '一级任务名称待补充' : '未关联一级任务'),
        taskName: detailText(line.taskName, line.taskId ? '二级任务名称待补充' : '未关联二级任务'),
        projectName: detailText(line.projectName),
        amount: money(Number(line.amount || 0)),
        remark: detailText(line.remark),
      })),
    })
    return sections
  })
  const financeDetailAttachments = computed<FinanceRecordDetailAttachment[]>(() => (attachments.value || []).map((attachment: PaymentReceiptAttachment) => ({
    ...attachment,
    category: attachment.attachmentType === 'PAYMENT_PROOF' ? '打款凭证' : '申请票据 / 合同附件',
  })))
  function taskDisplay(row: InternalFinanceWorkflow): string {
    const bindings = financeListBindings(row)
    const snapshots = bindings.map(line => line.taskName?.trim()).filter((name): name is string => Boolean(name))
    const sourceTaskId = typeof row.details?.sourceTaskId === 'string' ? row.details.sourceTaskId : ''
    const taskIds = [row.taskId, sourceTaskId, ...bindings.map(line => line.taskId)].filter((id): id is string => Boolean(id))
    const resolved = taskIds.map(id => relationNames.value?.byTask[id]).filter((name): name is string => Boolean(name))
    const detailSnapshot = [row.details?.taskNameSnapshot, row.details?.taskName].find((name): name is string => typeof name === 'string' && Boolean(name.trim()))
    const names = [...new Set([...(detailSnapshot ? [detailSnapshot.trim()] : []), ...snapshots, ...resolved])]
    if (names.length) return names.join('、')
    return taskIds.length ? '任务名称暂不可用' : '未关联二级任务'
  }
  return { projectDisplay, caseDisplay, paymentTypeDisplay, paymentCounterpartyDisplay, recordNumberDisplay,
    hasDraftRelationship, applicantDisplay, financeDetailSections, financeDetailAttachments, taskDisplay }
}
