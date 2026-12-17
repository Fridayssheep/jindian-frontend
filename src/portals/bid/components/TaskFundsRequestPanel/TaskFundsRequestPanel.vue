<script setup lang="ts">
import type { BidSettlementFlow } from '../../services/settlementWorkflowAdapter'
import { computed, ref, unref } from 'vue'
import { statusLabel } from '../../../../shared/labels/statusCatalog'
import { useRouter } from 'vue-router'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { getTaskFlow, getTaskLedger, confirmBondApplicability, type TaskFlow, type TaskLedger } from '../../services/tenderSettlementApi'
import { getGeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi'
import { getInternalTaskBondContext } from '../../services/finance/bonds'
import { getInternalTaskFinanceRelationships, taskFinanceQueryKey } from '../../services/finance/taskContext'
import { type InternalTaskFinanceRelationshipContext } from '../../services/finance/types'
import { financeRequestError } from '../../services/financeDispositionApi'
import TaskFinanceBinding from '../TaskFinanceBinding/TaskFinanceBinding.vue'
import TaskFinancialExceptionPanel from '../tender/TaskFinancialExceptionPanel/TaskFinancialExceptionPanel.vue'
import CommissionCollectionDecision from '../tender/CommissionCollectionDecision/CommissionCollectionDecision.vue'
import type { NoCollectionSubmission } from '../../services/task/tenderTaskTypes'
import SettlementPanel from '../finance/SettlementPanel/SettlementPanel.vue'
import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus/index'
import './TaskFundsRequestPanel.scss'
const props = withDefaults(defineProps<{ settlementFlow?: BidSettlementFlow; taskId: string; taskName?: string | null; taskType: string; taskVersion: number; mode?: 'configuration' | 'completion'; allowedActions?: string[]; noCollectionSubmissions?: NoCollectionSubmission[] }>(), { mode: 'completion', allowedActions: () => [], noCollectionSubmissions: () => [] })
const emit = defineEmits<{ 'no-collection-saved': [] }>()
const collectCommission = ref(true)
const router = useRouter(), client = useQueryClient()
const enabled = computed(() => hasInternalSession.value && !!props.taskId)
const general = useQuery({ queryKey: computed(() => ['internal', 'tender', 'general-definition', props.taskId, internalAuthorizationKey()]), queryFn: () => getGeneralTenderTaskDefinition(props.taskId), enabled: computed(() => enabled.value && props.taskType === 'GENERAL'), retry: false })
const relationship = useQuery<InternalTaskFinanceRelationshipContext, Error>({ queryKey: computed(() => ['internal', 'finance', 'task-relationships', props.taskId, internalAuthorizationKey()]), queryFn: () => getInternalTaskFinanceRelationships(props.taskId), enabled: computed(() => enabled.value && props.taskType === 'BOND_PAYMENT'), retry: false })
const refundSource = useQuery({ queryKey: computed(() => ['internal', 'income', 'bond-refund-progress', props.taskId, internalAuthorizationKey()]), queryFn: () => getInternalTaskBondContext(props.taskId), enabled: computed(() => enabled.value && props.taskType === 'BOND_REFUND'), retry: false })
const refundNotice = computed(() => refundSource.data.value?.source?.entrusted === true && Boolean(refundSource.data.value.source.counterpartySubjectId) && refundSource.data.value.source.subjectId !== refundSource.data.value.source.counterpartySubjectId)
const refundRemaining = computed(() => refundSource.data.value?.source?.tenderOutstandingPrincipalAmount)
function money(value: number) { return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
const funds = computed(() => ['COMMISSION_COLLECTION', 'BOND_PAYMENT', 'BOND_REFUND', 'PERFORMANCE_BOND_REFUND', 'EXPENSE_REIMBURSEMENT', 'TENDER_SETTLEMENT'].includes(props.taskType) || props.taskType === 'GENERAL' && !!general.data.value && general.data.value.financeRequirement !== 'NONE')
const isSettlementCompletion = computed(() => props.mode === 'completion' && props.taskType === 'TENDER_SETTLEMENT')
const canReadLedger = computed(() => enabled.value && props.allowedActions.includes('READ_TASK_LEDGER'))
const flowQuery = useQuery<TaskFlow, Error>({ queryKey: computed(() => ['internal', 'task-flow', props.taskId, internalAuthorizationKey()]), queryFn: () => getTaskFlow(props.taskId), enabled: computed(() => enabled.value && !isSettlementCompletion.value), retry: false })
const ledgerQuery = useQuery<TaskLedger, Error>({ queryKey: computed(() => taskFinanceQueryKey('settlement-ledger', props.taskId)), queryFn: () => getTaskLedger(props.taskId), enabled: canReadLedger, retry: false })
const flow = computed<TaskFlow | undefined>(() => flowQuery.data.value)
const hasTaskPredecessors = computed(() => Boolean(flow.value?.blocked || flow.value?.predecessors?.length))
const ledger = computed<TaskLedger | undefined>(() => canReadLedger.value ? ledgerQuery.data.value : undefined)
const actions = computed<string[]>(() => props.taskType === 'BOND_REFUND' && hasTaskPredecessors.value
  ? []
  : ledger.value?.allowedActions || [])
const hasOpenObligation = computed(() => Boolean(ledger.value?.obligations?.some(row => row.state === 'OPEN' && Number(row.remainingAmount || 0) > 0)))
const bindingKind = computed(() => {
  if (props.taskType !== 'GENERAL' || props.mode !== 'completion') return undefined
  if (general.data.value?.financeRequirement === 'PAYMENT' && actions.value.includes('INITIATE_PAYMENT')) return 'PAYMENT'
  if (general.data.value?.financeRequirement === 'INCOME' && actions.value.includes('INITIATE_INCOME')) return 'INCOME'
  return undefined
})
const bondApplicable = ref(true), reason = ref(''), error = ref('')
const isBondPayment = computed(() => props.taskType === 'BOND_PAYMENT' && ['BID_BOND', 'BID_GUARANTEE_FEE'].includes(String(relationship.data.value?.bondTypeCode || '')))
const selectedFinanceRelationshipRule = computed(() => relationship.data.value?.options.find((option: InternalTaskFinanceRelationshipContext['options'][number]) => option.ruleCode === relationship.data.value?.selectedRuleCode))
const guaranteeFeeResponsibilityLabel = computed(() => ({ DEPARTMENT_PAYS: '本部门承担', AGENT_PAYS: '承揽品牌承担', BRAND_PAYS: '承揽品牌承担' } as Record<string, string>)[selectedFinanceRelationshipRule.value?.routeCode || ''] || '待定')
const canRegisterCommissionIncome = computed(() => props.taskType === 'COMMISSION_COLLECTION'
  && actions.value.includes('INITIATE_COMMISSION_INCOME')
  && !hasOpenObligation.value)
const bondApplicability = computed(() => props.taskType === 'BOND_PAYMENT' ? flow.value?.applicability : undefined)
const bondApplicabilityConfirmed = computed(() => bondApplicability.value === 'APPLICABLE' || bondApplicability.value === 'NOT_APPLICABLE')
const confirm = useMutation(() => confirmBondApplicability(props.taskId, { applicable: bondApplicable.value, reason: reason.value, version: flow.value?.version || 0 }), { retry: false, onSuccess: async () => {
  error.value = ''; await Promise.all([client.invalidateQueries(['internal', 'finance']), client.invalidateQueries(['internal', 'task-flow']), client.invalidateQueries(['internal', 'tender'])]); ElMessage.success('保证金适用条件已保存')
}, onError: (e: unknown) => { error.value = financeRequestError(e, '适用条件确认失败，请刷新后重试') } })
async function confirmApplicability() { try { await confirm.mutateAsync() } catch { /* The mutation displays the failure. */ } }
function financePage(payment: boolean) {
  void router.push({ path: payment ? '/finance/payment-requests/new' : '/finance/income-registrations/new', query: { taskId: props.taskId } })
}
function refresh() {
  if (!isSettlementCompletion.value) void unref(flowQuery.refetch)()
  if (props.taskType === 'BOND_PAYMENT') void unref(relationship.refetch)()
  if (props.taskType === 'BOND_REFUND') void unref(refundSource.refetch)()
  if (canReadLedger.value) void unref(ledgerQuery.refetch)()
  if (props.taskType === 'GENERAL') void unref(general.refetch)()
}
</script>
<template>
  <section v-if="funds || hasTaskPredecessors || flowQuery.error.value || general.error.value" :class="['task-funds-request-panel', { 'task-funds-request-panel--settlement': isSettlementCompletion }]" data-testid="task-funds-request-panel">
    <div v-if="!isSettlementCompletion" class="funds-request-heading"><h3>{{ props.mode === 'configuration' ? '任务配置与特殊处理' : funds ? '收付款办理' : '任务前置' }}</h3><el-button @click="refresh">刷新</el-button></div>
    <p v-if="props.mode === 'completion' && funds && !isSettlementCompletion" class="funds-request-guidance">请款、收款及财务事件关联属于任务完成办理。草稿或申请提交不代表任务完成，任务状态按实际收付款结果更新。</p>
    <el-alert v-if="!isSettlementCompletion && (error || flowQuery.error.value || (canReadLedger && ledgerQuery.error.value) || general.error.value || relationship.error.value)" type="error" title="任务资金或前置状态暂时无法确认" :description="error || financeRequestError(flowQuery.error.value || (canReadLedger ? ledgerQuery.error.value : null) || general.error.value || relationship.error.value)" :closable="false" />
    <el-alert v-if="!isSettlementCompletion && flow?.blocked" type="warning" :title="taskType === 'BOND_REFUND' ? '前置任务未完成，暂不能办理保证金回收。请先完成开标结果确认。' : '前置任务未完成；收付款仍按财务权限办理。'" :closable="false" />
    <el-skeleton v-if="!isSettlementCompletion && canReadLedger && ledgerQuery.isFetching.value && !ledger && !ledgerQuery.error.value" :rows="2" animated />
    <el-skeleton v-if="!isSettlementCompletion && taskType === 'BOND_PAYMENT' && relationship.isFetching.value && !relationship.data.value" :rows="1" animated />
    <SettlementPanel v-if="props.settlementFlow && isSettlementCompletion && props.allowedActions.includes('READ_SETTLEMENT')" :flow="props.settlementFlow" :task-id="props.taskId" :task-name="props.taskName" :basis-readable="props.allowedActions.includes('READ_SETTLEMENT_BASIS')" embedded />
    <CommissionCollectionDecision v-if="props.mode === 'completion' && taskType === 'COMMISSION_COLLECTION' && (ledger || props.allowedActions.includes('SUBMIT_NO_COLLECTION') || props.noCollectionSubmissions.length > 0)" v-model="collectCommission" :task-id="taskId" :task-version="taskVersion" :allowed-actions="props.allowedActions" :submissions="props.noCollectionSubmissions" @saved="emit('no-collection-saved')" />
    <template v-if="funds && ledger && !ledgerQuery.error.value">
      <div v-if="taskType === 'BOND_PAYMENT' && relationship.data.value?.bondTypeCode === 'BID_GUARANTEE_FEE'" class="guarantee-fee-entrusted-choice" data-testid="guarantee-fee-responsibility"><span class="guarantee-fee-entrusted-label">投标保函费责任（已保存路线）</span><strong>{{ guaranteeFeeResponsibilityLabel }}</strong></div>
      <div v-if="props.mode === 'completion' && taskType === 'BOND_PAYMENT' && relationship.data.value?.bondTypeCode === 'BID_BOND'" class="commission-entrusted-readonly"><span class="guarantee-fee-entrusted-label">已记录的保证金委托状态</span><strong>{{ entrustmentStatusLabel(relationship.data.value?.bondEntrustmentStatus) }}</strong></div>
      <el-alert v-if="taskType === 'BOND_REFUND' && refundRemaining !== undefined" type="info" :title="`保证金回收${refundRemaining > 0 ? '处理中' : '已结清'} · 剩余本金 ¥${money(refundRemaining)}`" :description="refundNotice ? '上传外部退款凭证后提交财务确认。部分退回后按剩余本金继续办理，本部门不登记品牌银行现金流水。' : '回收本金与利息分别登记，任务按剩余本金更新。'" :closable="false" />
      <div v-if="props.mode === 'completion' && taskType !== 'TENDER_SETTLEMENT' && (taskType !== 'COMMISSION_COLLECTION' || collectCommission)" class="funds-request-actions button-group"><el-button v-if="canRegisterCommissionIncome" type="primary" @click="financePage(false)">登记委托金收款</el-button><el-button v-if="actions.includes('INITIATE_BOND_PAYMENT') && !hasOpenObligation" type="primary" @click="financePage(true)">{{ relationship.data.value?.bondTypeCode === 'BID_GUARANTEE_FEE' ? '发起投标保函费请款' : '发起投标保证金请款' }}</el-button><el-button v-if="taskType !== 'BOND_PAYMENT' && actions.includes('INITIATE_PAYMENT')" type="primary" @click="financePage(true)">发起关联请款</el-button><el-button v-if="actions.includes('INITIATE_INCOME')" type="primary" @click="financePage(false)">{{ taskType === 'BOND_REFUND' ? refundNotice ? '登记委托退款凭证' : '新建保证金回收收款' : '新建关联收款' }}</el-button></div>
      <TaskFinanceBinding v-if="props.mode === 'completion' && (taskType !== 'COMMISSION_COLLECTION' || collectCommission)" :task-id="props.taskId" :binding-kind="bindingKind" />
      <TaskFinanceBinding v-else-if="props.mode === 'configuration' && taskType === 'BOND_PAYMENT'" :task-id="props.taskId" show-edit />
      <div v-if="bondApplicabilityConfirmed" class="bond-applicability-confirmed"><strong>保证金条件：{{ statusLabel('bid.tenderFunds', bondApplicability) }}</strong></div><div v-else-if="taskType === 'BOND_PAYMENT' && actions.includes('CONFIRM_BOND_APPLICABILITY') && !ledger.obligations.length && props.mode === 'configuration'" class="bond-applicability"><h4>保证金条件</h4><el-radio-group v-model="bondApplicable"><el-radio :value="true">需要保证金</el-radio><el-radio :value="false">无需保证金</el-radio></el-radio-group><el-input v-model="reason" placeholder="填写说明" /><el-button :loading="confirm.isLoading.value" @click="confirmApplicability">保存</el-button></div>
      <p v-else-if="taskType === 'BOND_PAYMENT' && actions.includes('CONFIRM_BOND_APPLICABILITY') && props.mode === 'completion'" class="funds-request-guidance">保证金适用条件需要先在“调整”中确认。</p>
      <el-empty v-if="props.mode === 'completion' && !isSettlementCompletion && !actions.some(action => action.startsWith('INITIATE_')) && !ledger.obligations.length && !flow?.completionResult && !['COMMISSION_COLLECTION', 'BOND_REFUND'].includes(taskType)" description="当前任务暂无可发起的收付款事项" :image-size="56" />
      <el-empty v-if="props.mode === 'configuration' && !isBondPayment && !actions.includes('CONFIRM_BOND_APPLICABILITY') && !flow?.completionResult && !relationship.isFetching.value && !relationship.error.value && !['COMMISSION_COLLECTION', 'BOND_REFUND'].includes(taskType)" description="当前任务暂无可调整的财务配置" :image-size="56" />
    </template>
    <TaskFinancialExceptionPanel v-if="props.mode === 'configuration' && ['COMMISSION_COLLECTION', 'BOND_REFUND'].includes(taskType)" :task-id="taskId" :task-type="taskType" :can-read-ledger="canReadLedger" />
  </section>
</template>
