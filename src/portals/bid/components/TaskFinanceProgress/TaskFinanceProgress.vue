<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, unref } from 'vue'
import { useQuery } from 'vue-query'
import { useRouter } from 'vue-router'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { getInternalTaskFinanceContext, taskFinanceQueryKey } from '../../services/finance/taskContext'
import { listInternalTenderSettlementRegistrations } from '../../services/finance/registrations'
import { ApiError } from '../../services/http/errors'
import type { InternalFinanceRelationshipResponsibility, InternalFinanceWorkflow, InternalTaskFinanceContext } from '../../services/finance/types'
import { financeWorkflowStatusLabel, financeWorkflowStatusTone } from '../../services/financeWorkflowStatus'
import { financePartyName, financeResponsibilityNames } from '../../../../shared/mappings/financePartyPresentation'
import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus'
import './TaskFinanceProgress.scss'

const props = defineProps<{ taskId: string; canReadLedger: boolean; settlementDepartmentId?: string; taskStatus?: string }>()
const router = useRouter()
const enabled = computed(() => hasInternalSession.value && !!props.taskId && props.canReadLedger)
const context = useQuery<InternalTaskFinanceContext, Error>({ queryKey: computed(() => taskFinanceQueryKey('task-context', props.taskId)), queryFn: () => getInternalTaskFinanceContext(props.taskId), enabled, retry: false })
const contextDenied = computed(() => !props.canReadLedger || (context.error.value instanceof ApiError && context.error.value.status === 403))
const settlementRecords = useQuery<InternalFinanceWorkflow[], Error>({
  queryKey: computed(() => [...taskFinanceQueryKey('task-context', props.taskId), 'settlement-registrations', props.settlementDepartmentId]),
  queryFn: async () => {
    const taskId = props.taskId
    const departmentId = props.settlementDepartmentId || ''
    const results = await Promise.allSettled([
      listInternalTenderSettlementRegistrations('INCOME', taskId, departmentId),
      listInternalTenderSettlementRegistrations('PAYMENT', taskId, departmentId),
    ])
    return results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
  },
  enabled: computed(() => hasInternalSession.value && contextDenied.value && !!props.taskId && !!props.settlementDepartmentId),
  retry: false,
})
const records = computed<InternalFinanceWorkflow[]>(() => contextDenied.value
  ? settlementRecords.data.value || [] : context.data.value?.records || [])
const settlementAwaitingCompletion = computed(() => !!props.settlementDepartmentId
  && !!props.taskStatus && !['COMPLETED', 'CANCELLED'].includes(props.taskStatus)
  && records.value.some(record => record.status === 'COMPLETED'))
function open(row: InternalFinanceWorkflow) { void router.push(`/finance/${row.kind === 'INCOME' ? 'income-registrations' : 'payment-requests'}/${encodeURIComponent(row.id)}`) }
function refresh() { if (enabled.value) void unref(context.refetch)() }
function workflowKind(row: InternalFinanceWorkflow) { return row.kind === 'PAYMENT' ? 'PAYMENT' : 'INCOME' }
function amount(value: number) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function date(value: string) {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleString('zh-CN')
}
function eventDirection(direction: string) { return direction === 'INCOME' ? '到账' : direction === 'OUTFLOW' ? '付款' : '其他收付' }
type EventResponsibility = InternalFinanceRelationshipResponsibility
function participantRoleLabel(role: string) {
  return ({ CUSTOMER: '客户', AGENT: '承揽方／品牌公司', BRAND: '品牌公司', DEPARTMENT: '投标部核算主体', INTERNAL_DEPARTMENT: '投标部核算主体', TENDER_COMPANY: '投标部', OWNER: '业主单位' } as Record<string, string>)[role] || role
}
function responsibilityText(line: EventResponsibility) {
  const direction = line.direction === 'INCOME' ? '应收' : line.direction === 'OUTFLOW' ? '应付' : '责任'
  const name = line.obligationId ? financePartyName(line.counterpartyDisplay) : line.counterpartyName || '责任快照未记录对象名称'
  return `${line.obligationNo || ''} ${direction}${participantRoleLabel(line.participantRole)}：${name} · ${amount(line.amount)}`.trim()
}
</script>

<template>
  <div class="task-finance-progress" data-testid="task-finance-progress">
    <el-skeleton v-if="(enabled && context.isFetching.value) || settlementRecords.isFetching.value" :rows="2" animated />
    <el-alert v-else-if="contextDenied && !records.length" type="warning" title="当前账号在所选部门下无权查看此任务的关联财务记录。" :closable="false" />
    <template v-else-if="context.error.value && !records.length">
      <el-alert type="warning" title="关联财务记录暂时无法读取，请刷新后重试。" :closable="false" />
      <el-button @click="refresh">刷新记录</el-button>
    </template>
    <template v-else>
      <section class="task-finance-record-group" data-testid="task-finance-applications">
        <h3>请款与收款申请</h3>
        <el-alert v-if="settlementAwaitingCompletion" type="info" title="已有财务登记完成，结算任务尚未完成。" description="结算任务在净额核销、剩余结算来源结清且前置办完后更新。" :closable="false" />
        <el-empty v-if="!records.length" description="暂无关联申请" :image-size="56" />
        <div v-else class="task-finance-record-list">
          <article v-for="row in records" :key="row.id" class="task-finance-record">
            <div class="task-finance-record-main">
              <strong>{{ row.kind === 'INCOME' ? '收款登记' : '请款申请' }}</strong>
              <span v-if="row.details?.applicationNumber || row.details?.receiptNumber">{{ row.details.applicationNumber || row.details.receiptNumber }}</span>
              <span>责任对方：{{ financeResponsibilityNames(row.partyDisplay) }}</span>
              <span v-if="typeof row.details?.entrusted === 'boolean'">本笔是否委托：{{ entrustmentStatusLabel(row.details?.entrusted) }}</span>
              <span v-if="row.actualAmount != null">{{ row.kind === 'INCOME' ? '到账' : '付款' }} {{ amount(row.actualAmount) }} 元</span>
              <span v-else>{{ amount(row.requestedAmount) }}</span>
              <el-tag size="small" effect="plain" :type="financeWorkflowStatusTone(workflowKind(row), row.status)">{{ financeWorkflowStatusLabel(workflowKind(row), row.status) }}</el-tag>
              <span v-if="row.returnReason">退回原因：{{ row.returnReason }}</span>
            </div>
            <ActionButton @click="open(row)">查看申请</ActionButton>
          </article>
        </div>
      </section>
      <section v-if="!contextDenied && context.data.value?.events.length" class="task-finance-record-group task-finance-events" data-testid="task-finance-events">
        <h3>已确认收付款</h3>
        <div class="task-finance-record-list">
          <article v-for="row in context.data.value.events" :key="row.eventId" class="task-finance-record">
            <div class="task-finance-record-main">
              <strong>{{ eventDirection(row.direction) }}</strong>
              <span>本方：{{ row.subjectName || '待确认' }}</span>
              <span v-if="!row.relationshipResponsibilities?.length">实际收付对象：{{ row.counterpartyName || '未记录' }}</span>
              <div v-for="line in row.relationshipResponsibilities || []" :key="line.planLineId" class="task-finance-responsibility">
                <span>关联责任：{{ responsibilityText(line) }}</span>
              </div>
              <span>{{ amount(row.amount) }}</span>
              <span>{{ date(row.occurredAt) }}</span>
              <template v-if="row.direction === 'INCOME' || row.direction === 'OUTFLOW'">
                <span v-for="line in row.bankTransactions || []" :key="line.bankTransactionId">银行流水 {{ line.lineNo }}：{{ amount(line.amount) }} · 本方账户：{{ [line.accountName, line.maskedAccountNumber, line.bankName].filter(Boolean).join(' · ') || '账户待补充' }}</span>
                <span v-if="!row.bankTransactions?.length">本方账户：{{ [row.accountName, row.bankName, row.maskedAccountNumber].filter(Boolean).join(' · ') || '待补充' }}</span>
              </template>
            </div>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>
