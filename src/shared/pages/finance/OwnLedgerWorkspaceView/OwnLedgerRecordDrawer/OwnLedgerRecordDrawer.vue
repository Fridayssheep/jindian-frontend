<script setup lang="ts">
import { financeResponsibilityName, financeResponsibilityNames, financeCashPartyName, financeCashPartyNames } from '../../../../mappings/financePartyPresentation'
import { financeBusinessType, financeRecordNumber as recordNumber, financeRecordTasks, isRetiredIncomeRecord } from '../../../../mappings/financeRecordPresentation'
import { financeSubjectLabel } from '../../../../mappings/financeSubjects'
import type { FinanceSubjectResources } from '../../../../types/finance/FinanceSubjects'
import { maskFinanceAccountNumber, readFinancePayeeSelection } from '../../../../mappings/financePayee'
import { computed } from 'vue'
import { financeListActions } from '../../../../composable/finance/useFinanceWorkspaceList'
import type { FinanceListAction } from '../../../../types/finance/FinanceModels'
import FinanceRecordDetail from '../../../../components/finance/FinanceRecordDetail/FinanceRecordDetail.vue'
import type { FinanceRecordDetailSection } from '../../../../types/finance/FinanceRecordDetailTypes'
import { financeWorkflowDisplayStatus, statusLabel, statusTagMeta } from '../../../../labels/statusCatalog'
import DetailDrawer from '../../../../components/DetailDrawer/DetailDrawer.vue'
import type { BrandFinanceAttachment, BrandFinanceRecord } from '../../../../types/finance/OwnLedgerApi'
import './OwnLedgerRecordDrawer.scss'

type DrawerAction = 'submit' | 'approve' | 'return' | 'invoice-review' | 'attachment' | 'confirm' | 'external-complete'
type FinanceHistoryItem = { eventType: string; actorName: string; occurredAt: string; detail?: string }

const props = withDefaults(defineProps<FinanceSubjectResources & {
  modelValue: boolean
  record?: BrandFinanceRecord | null
  loading?: boolean
  recordError?: string
  applicantName?: string
  businessDepartmentId?: string
  attachments?: BrandFinanceAttachment[]
  attachmentsLoading?: boolean
  attachmentsError?: string
  history?: FinanceHistoryItem[]
  historyLoading?: boolean
  historyError?: string
  busy?: boolean
}>(), {
  record: null,
  loading: false,
  recordError: '',
  applicantName: '',
  attachments: () => [],
  attachmentsLoading: false,
  attachmentsError: '',
  history: () => [],
  historyLoading: false,
  historyError: '',
  busy: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  edit: [record: BrandFinanceRecord]
  delete: [record: BrandFinanceRecord]
  repair: [record: BrandFinanceRecord]
  action: [action: DrawerAction, record: BrandFinanceRecord, source?: FinanceListAction['source']]
  attachment: [item: BrandFinanceAttachment, download: boolean]
  removeAttachment: [attachmentId: string]
  replaceAttachment: [attachmentId: string]
}>()

function label(status: string) {
  if (props.record?.allowedActions?.includes('INCOME_CONFIRM') && status === 'SUBMITTED') return '待到账确认'
  return statusLabel('brand.finance', financeWorkflowDisplayStatus(status, props.record?.executionRole))
}
function money(value: number | null | undefined) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function eventLabel(value: string) { return statusLabel('finance.eventType', value, '财务办理') }
function typeLabel(value: string | null | undefined) {
  return financeBusinessType({ typeCode: value || '' })
}
function applicantDisplay(row: BrandFinanceRecord): string {
  return row.applicantName?.trim() || (row.applicantAccountExists ? '姓名未记录' : '申请人信息缺失')
}
function displayDate(value: unknown, withTime = false): string {
  if (typeof value !== 'string' || !value) return '—'
  if (!withTime && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', withTime
    ? { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
function historyDetail(item: FinanceHistoryItem): string {
  const detail = item.detail || ''
  if (/^附件[:：][0-9a-f-]{36}$/i.test(detail)) return '已上传附件'
  if (item.eventType === 'CREATED' && /^[A-Z][A-Z0-9_]*$/.test(detail)) return typeLabel(detail)
  return detail
}
function attachmentLabel(type: BrandFinanceAttachment['attachmentType']) {
  return type === 'EVIDENCE' ? '到账回单' : type === 'PAYMENT_PROOF' ? '付款凭证' : '票据'
}
function actions(row: BrandFinanceRecord) {
  return financeListActions(row).filter(item => item.action !== 'view').map(item => ({
    key: item.action as DrawerAction | 'edit', label: item.action === 'edit' ? '修改登记' : item.label, source: item.source,
  }))
}
function feeLines(row: BrandFinanceRecord): Array<Record<string, unknown>> {
  const value = row.details?.feeLines
  return Array.isArray(value) ? value as Array<Record<string, unknown>> : []
}
function accountLabel(name: unknown, bank: unknown, number: unknown) {
  return [name, maskFinanceAccountNumber(number), bank]
    .filter((value): value is string => typeof value === 'string' && !!value.trim()).join(' · ')
}
function registeredAccount(row: BrandFinanceRecord) {
  const details = row.details || {}
  const payment = row.kind === 'PAYMENT'
  const saved = accountLabel(
    (payment ? details.paymentAccountName : null) || details.accountName,
    (payment ? details.paymentBankName : null) || details.bankName,
    (payment ? details.paymentMaskedAccountNumber || details.paymentBankCard : null) || details.maskedAccountNumber,
  )
  return saved || (row.actualAmount == null && !row.confirmedByAccountId
    ? accountLabel(row.accountName, row.bankName, row.maskedAccountNumber) : '') || '未记录'
}
function actualAccount(row: BrandFinanceRecord) {
  const details = row.details || {}
  const external = row.kind === 'PAYMENT' ? row.executionRole === 'DELEGATED_PAYMENT'
    : row.sourceType === 'BOND_REFUND_NOTICE' || details.relationshipCashEventCreation === 'EXTERNAL_LEDGER_ONLY'
      || !details.relationshipCashEventCreation && row.typeCode !== 'OTHER_INCOME' && details.ownAccount === false
  if ((row.status === 'COMPLETED' || row.status === 'TICKET_PENDING') && external) return '无本方实际收付'
  if (row.actualAmount != null || row.confirmedByAccountId) {
    return row.accountName === '多笔银行流水'
      ? '多笔银行流水，详见系统流水'
      : accountLabel(row.accountName, row.bankName, row.maskedAccountNumber) || '账户未记录'
  }
  return '尚未确认'
}
function runAction(key: DrawerAction | 'edit', source?: FinanceListAction['source']) {
  if (!props.record) return
  if (key === 'edit') emit('edit', props.record)
  else emit('action', key, props.record, source)
}
const sections = computed<FinanceRecordDetailSection[]>(() => {
  const row = props.record
  if (!row) return []
  const details = row.details || {}
  const tasks = financeRecordTasks(row)
  const result: FinanceRecordDetailSection[] = [{ title: '申请信息', fields: [
    { label: '登记编号', value: recordNumber(row) }, { label: '申请日期', value: displayDate(details.applicationDate || row.occurredAt) },
    { label: '申请人员', value: applicantDisplay(row) }, { label: '品牌主体', value: row.subjectName || '—' },
    { label: '一级任务', value: tasks.primary || (row.taskId ? '一级任务名称未记录' : '未关联一级任务') },
    { label: '二级任务', value: tasks.secondary || (row.taskId ? '二级任务名称未记录' : '未关联二级任务') },
    { label: '项目名称', value: tasks.project || '未记录' },
    { label: '责任对方', value: financeResponsibilityName(row.partyDisplay) },
    ...(row.partyDisplay?.responsibilityPartyMode === 'MULTIPLE' ? [{ label: '责任对象明细', value: financeResponsibilityNames(row.partyDisplay), wide: true }] : []), { label: '业务来源类型', value: typeLabel(row.typeCode) },
    { label: '一级财务科目', value: financeSubjectLabel(details, 'PRIMARY', props.financeDictionaries) },
    { label: '二级财务科目', value: financeSubjectLabel(details, 'SECONDARY', props.financeDictionaries) },
    { label: '办理方式', value: statusLabel('finance.executionRole', row.executionRole, '办理方式待确认') },
    ...((row.partyDisplay?.cashParties.length || 0) > 1 ? [{ label: '逐笔收付对象', value: financeCashPartyNames(row.partyDisplay), wide: true }] : []),
    { label: '实际金额', value: row.actualAmount == null ? '尚未确认' : '¥'+money(row.actualAmount) },
  ] }]
  if (details.entrusted || details.principalSubjectId || details.agentSubjectId) result.push({ title: '委托关系', fields: [
    { label: '委托方', value: String(details.principalSubjectName || (row.executionRole === 'DELEGATED_PAYMENT' ? row.subjectName : '') || '主体名称待确认') },
    { label: '受托方', value: String(details.agentSubjectName || (row.executionRole === 'ENTRUSTED_PAYMENT' ? row.subjectName : '') || '主体名称待确认') },
  ] })
  result.push(row.kind === 'INCOME' ? { title: '到款信息', fields: [
    { label: '实际付款方', value: financeCashPartyName(row.partyDisplay) }, { label: '汇款账户户名', value: String(details.remitterName || '未填写') },
    { label: '登记收款账户', value: registeredAccount(row) }, { label: '实际收款账户', value: actualAccount(row) },
    { label: '利息', value: money(Number(details.interestAmount || 0)) }, { label: '本金', value: money(Number(row.requestedAmount)-Number(details.interestAmount || 0)) },
    { label: '收款说明', value: String(details.remark || '—'), wide: true },
  ] } : { title: '请款信息', fields: [
    { label: '票据办理方式', value: statusLabel('finance.invoiceMode', row.invoiceMode || 'NO_INVOICE', '票据方式待确认') },
    { label: '登记付款账户', value: registeredAccount(row) }, { label: '实际付款账户', value: actualAccount(row) },
    { label: '实际收款对象', value: financeCashPartyName(row.partyDisplay) }, { label: '收款账户户名', value: String(details.payeeAccountName || '未填写') },
    { label: '收款账号', value: maskFinanceAccountNumber(details.payeeBankCard) || '未填写' }, { label: '开户银行', value: String(details.payeeBankName || '未填写') },
    ...(readFinancePayeeSelection(details).payeeCounterpartyCategory === 'OWNER' ? [] : [
      { label: '收款账户类型', value: statusLabel('finance.bankAccountType', String(details.payeeAccountAttribute || ''), '待补齐') },
      { label: '收款账户实际持有人', value: String(details.payeeAccountHolder || '未填写') },
    ]),
    { label: '申请说明', value: String(details.businessRemark || '—'), wide: true },
  ] })
  if (row.kind === 'PAYMENT' && feeLines(row).length) result.push({ title: '费用明细', columns: [
    { key: 'caseName', label: '一级任务', minWidth: 150 }, { key: 'taskName', label: '二级任务', minWidth: 150 }, { key: 'projectName', label: '项目名称', minWidth: 150 },
    { key: 'remark', label: '费用内容 / 说明', minWidth: 300 }, { key: 'amount', label: '款项金额', minWidth: 160, align: 'right' },
  ], rows: feeLines(row).map(line => ({ caseName: String(line.caseName || tasks.primary || (row.taskId ? '一级任务名称未记录' : '未关联一级任务')), taskName: String(line.taskName || tasks.secondary || (row.taskId ? '二级任务名称未记录' : '未关联二级任务')), projectName: String(line.projectName || tasks.project || '未记录'), remark: String(line.remark || '—'), amount: money(Number(line.amount || 0)) })) })
  return result
})
const detailAttachments = computed(() => props.attachments.map(item => ({ ...item, category: attachmentLabel(item.attachmentType) })))
const detailEvents = computed(() => props.history.map((item, index) => ({ key: `${item.eventType}-${index}`, title: eventLabel(item.eventType), actor: item.actorName, occurredAt: displayDate(item.occurredAt, true), detail: historyDetail(item) })))
function openDetailAttachment(id: string, action: 'preview' | 'download') { const item = props.attachments.find(item => item.attachmentId === id); if (item) emit('attachment', item, action === 'download') }
</script>

<template>
  <DetailDrawer
    :model-value="modelValue"
    class="brand-finance-record-drawer"
    :title="record ? `${record.kind === 'INCOME' ? '收款' : '请款'}详情 · ${recordNumber(record)}` : '财务记录详情'"
    size="min(1120px, 92vw)"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-skeleton v-if="loading" :rows="9" animated />
    <el-result v-else-if="recordError" icon="error" title="记录详情加载失败" :sub-title="recordError"><template #extra><el-button type="primary" @click="$emit('update:modelValue', false)">关闭</el-button></template></el-result>
    <el-empty v-else-if="!record" description="记录不存在或当前品牌主体无权查看" />
    <FinanceRecordDetail v-else-if="record" class="brand-finance-record-drawer__content"
      :record-type="record.kind === 'INCOME' ? '收款登记' : '请款登记'" :record-number="recordNumber(record)"
      :status-label="label(record.status)" :status-tone="statusTagMeta('brand.finance', record.status).tone"
      :amount-label="record.kind === 'INCOME' ? '申请到账金额' : '申请金额'" :amount="money(record.requestedAmount)" :sections="sections" :return-reason="record.returnReason"
      show-attachments :attachments="detailAttachments" :business-department-id="businessDepartmentId" :attachments-loading="attachmentsLoading" :attachment-error="attachmentsError"
      show-events events-title="办理记录" events-empty-text="暂无办理记录" :events="detailEvents" :events-loading="historyLoading" :events-error="historyError"
      @open-attachment="openDetailAttachment" @remove-attachment="emit('removeAttachment', $event)" @replace-attachment="emit('replaceAttachment', $event)" />
    <el-alert v-if="isRetiredIncomeRecord(record)" title="历史待认领业务已停用，本单仅可查看；原资金、往来及凭证保持。" type="info" :closable="false" />
    <template #footer>
      <div class="brand-record-drawer-actions button-group">
        <el-button @click="emit('update:modelValue', false)">关闭</el-button>
        <el-button v-if="!isRetiredIncomeRecord(record) && record?.allowedActions.includes('REPAIR_APPLICANT')" type="warning" :loading="busy" @click="emit('repair', record)">修复申请人</el-button>
        <el-button v-if="!isRetiredIncomeRecord(record) && record?.allowedActions.includes('DELETE')" type="danger" :loading="busy" @click="emit('delete', record)">删除</el-button>
        <el-button v-for="item in record && !isRetiredIncomeRecord(record) ? actions(record) : []" :key="item.key + (item.source || '')" :type="item.key === 'return' ? 'warning' : item.key === 'submit' || item.key === 'approve' || item.key === 'confirm' ? 'primary' : 'default'" :loading="busy" @click="runAction(item.key, item.source)">{{ item.label }}</el-button>
      </div>
    </template>
  </DetailDrawer>
</template>
