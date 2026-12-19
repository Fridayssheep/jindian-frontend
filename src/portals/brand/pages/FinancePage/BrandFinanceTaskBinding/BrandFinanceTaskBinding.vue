<script setup lang="ts">
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import BrandFinanceTaskCell from './BrandFinanceTaskCell/BrandFinanceTaskCell.vue'
import { useRoute } from 'vue-router'
import { computed, onBeforeUnmount, ref, unref, watch } from 'vue'
import { useQuery, useQueryClient } from 'vue-query'
import { withCallableQueryActions } from '../../../../../shared/query/withCallableQueryActions'
import FinanceTaskPicker from '../../../../../shared/components/finance/FinanceTaskPicker/FinanceTaskPicker.vue'
import TaskNodeSummaryTable from '../../../../../shared/components/tasks/TaskNodeSummaryTable/TaskNodeSummaryTable.vue'
import type { FinanceTaskPickerCase, FinanceTaskPickerTask } from '../../../../../shared/types/finance/FinanceTaskPicker/FinanceTaskPickerTypes'
import type { FinanceKind } from '../../../../../shared/types/finance/FinanceModels'
import type { BrandFinanceDraft, PendingFinancePrimaryTask } from '../../../../../shared/types/finance/OwnLedgerRegistrationTypes'
import { taskAssistanceFinanceType } from '../../../../../shared/mappings/taskAssistanceFinanceType'
import { statusLabel, statusTagMeta, financeWorkflowDisplayStatus } from '../../../../../shared/labels/statusCatalog'
import { useLoginStore } from '../../../../../shared/stores/login'
import { getBrandPrimaryTask, listBrandPrimaryTasks, type BrandPrimaryTaskSummary, type BrandPrimaryTaskPage, type BrandPrimaryTaskDetail } from '../../../services/primaryTaskAssistance'
import { getBrandTaskAssistance, listBrandTaskAssistance, type BrandTaskAssistance, type BrandTaskAssistancePage } from '../../../services/taskAssistance'
import { listBrandFinanceRecords, type BrandFinanceRecord } from '../../../services/financeApi'
import { getTaskRegistrationAvailability } from '../../../services/finance/taskRegistration'
import type { TaskRegistrationAvailability } from '../../../../../shared/types/finance/TaskRegistrationBinding'
import './BrandFinanceTaskBinding.scss'

type PrimaryType = BrandPrimaryTaskSummary['primaryTaskTypeCode']
interface PrimaryRow extends FinanceTaskPickerCase { source: BrandPrimaryTaskSummary }
interface TaskRow extends FinanceTaskPickerTask { source: BrandTaskAssistance }
const props = defineProps<{ kind: FinanceKind; taskId?: string; pendingPrimaryTask?: PendingFinancePrimaryTask | null; locked?: boolean; disabled?: boolean; disabledReason?: string; receiptAmount?: number | null; receiptAmountEditable?: boolean; captureDraft: () => BrandFinanceDraft }>()
const emit = defineEmits<{ select: [taskId: string, draft: BrandFinanceDraft]; clear: [draft: BrandFinanceDraft, primary: PendingFinancePrimaryTask | null]; 'update:receiptAmount': [value: number | null] }>()
const route = useRoute()
const currentRecordId = computed(() => String(route.params.id || ''))
const login = useLoginStore(), queryClient = useQueryClient()
const opened = ref(false), mode = ref<'choose' | 'view'>('choose'), keyword = ref(''), searchKeyword = ref(''), primaryType = ref<PrimaryType | ''>('')
const page = ref(1), pageSize = ref(20), selectedPrimary = ref<PendingFinancePrimaryTask | null>(null), selectedTaskId = ref('')
const expanded = ref<string[]>([]), confirming = ref(false), confirmationError = ref('')
let selectionAttempt = 0
let verificationKey: string[] | null = null
let searchTimer: ReturnType<typeof setTimeout> | undefined
const readOnly = computed(() => mode.value === 'view')
const secondary = computed(() => readOnly.value || Boolean(selectedPrimary.value))
const prefix = computed(() => ['brand', 'finance-task-picker', login.authorizationKey, mode.value])
const linkedTask = withCallableQueryActions(useQuery<BrandTaskAssistance>({
  queryKey: computed(() => ['brand', 'task-assistance', login.authorizationKey, 'detail', props.taskId || '']),
  queryFn: ({ signal }) => getBrandTaskAssistance(props.taskId!, signal),
  enabled: computed(() => Boolean(props.taskId && login.authorizationKey)), retry: false, staleTime: 30000,
}))
const linkedPrimaryTaskId = computed(() => {
  const id = linkedTask.data.value?.sourceIdentity?.primaryTaskId
  return typeof id === 'string' && id.trim() ? id.trim() : null
})
const linkedPrimary = useQuery<BrandPrimaryTaskDetail>({
  queryKey: computed(() => ['brand', 'task-assistance', login.authorizationKey, 'primary-detail', linkedPrimaryTaskId.value]),
  queryFn: ({ signal }) => getBrandPrimaryTask(linkedPrimaryTaskId.value!, signal),
  enabled: computed(() => Boolean(props.taskId && linkedPrimaryTaskId.value && !linkedTask.error.value && login.authorizationKey)), retry: false, staleTime: 30000,
})
function primarySelection(row: BrandPrimaryTaskSummary): PendingFinancePrimaryTask {
  return { id: row.primaryTaskId, name: row.primaryTaskName?.trim() || '', projectName: row.projectName, number: row.primaryTaskNumber, typeCode: row.primaryTaskTypeCode }
}
const currentPrimary = computed<PendingFinancePrimaryTask | null>(() => {
  if (linkedTask.error.value) return null
  const task = linkedTask.data.value
  if (!props.taskId || !task) return props.pendingPrimaryTask || null
  if (!linkedPrimaryTaskId.value) return props.pendingPrimaryTask || null
  const primary = linkedPrimary.data.value?.summary
  return primary && !linkedPrimary.error.value ? primarySelection(primary) : {
    id: linkedPrimaryTaskId.value,
    name: '',
    projectName: task.projectName,
    number: '',
    typeCode: task.sourceIdentity.primaryTaskTypeCode,
  }
})
const primaryLabel = computed(() => {
  if (linkedTask.error.value || linkedPrimary.error.value) return '一级任务资料暂不可用'
  if (currentPrimary.value?.name) return currentPrimary.value.name
  if (linkedPrimary.data.value || (!props.taskId && currentPrimary.value)) return '未记录任务名称'
  if (!props.taskId) return '请选择一级任务'
  return linkedTask.data.value && !linkedPrimaryTaskId.value ? '一级任务关联信息不完整' : '正在读取一级任务…'
})
const secondaryLabel = computed(() => props.taskId
  ? linkedTask.error.value ? '二级任务资料暂不可用' : linkedTask.data.value?.taskName || '正在读取二级任务…'
  : '请选择二级任务')
const primaryCell = computed(() => ({
  label: primaryLabel.value,
  number: currentPrimary.value?.number,
  tooltip: currentPrimary.value?.number ? `${primaryLabel.value}（${currentPrimary.value.number}）` : primaryLabel.value,
  linked: Boolean(props.taskId || currentPrimary.value),
  locked: props.locked,
  disabled: props.disabled,
  viewable: Boolean(props.taskId && linkedPrimaryTaskId.value),
}))
const secondaryCell = computed(() => ({
  label: secondaryLabel.value,
  number: linkedTask.error.value ? undefined : linkedTask.data.value?.taskNumber,
  linked: Boolean(props.taskId),
  locked: props.locked,
  disabled: props.disabled,
  viewable: Boolean(props.taskId),
}))
const primaryQuery = withCallableQueryActions(useQuery<BrandPrimaryTaskPage>({
  queryKey: computed(() => [...prefix.value, 'primary', primaryType.value, searchKeyword.value, page.value, pageSize.value]),
  queryFn: ({ signal }) => listBrandPrimaryTasks({ primaryTaskTypeCode: primaryType.value || undefined, keyword: searchKeyword.value, page: page.value, pageSize: pageSize.value, taskNameOrNumberOnly: true }, signal),
  enabled: computed(() => opened.value && !secondary.value && Boolean(login.authorizationKey)), retry: false,
}))
const primaryId = computed(() => readOnly.value ? linkedPrimaryTaskId.value : selectedPrimary.value?.id)
const detailQuery = withCallableQueryActions(useQuery<BrandPrimaryTaskDetail>({
  queryKey: computed(() => ['brand', 'task-assistance', login.authorizationKey, 'primary-detail', primaryId.value]),
  queryFn: ({ signal }) => getBrandPrimaryTask(primaryId.value!, signal),
  enabled: computed(() => opened.value && Boolean(primaryId.value && login.authorizationKey)), retry: false, staleTime: 30000,
}))
const tasksQuery = withCallableQueryActions(useQuery<BrandTaskAssistancePage>({
  queryKey: computed(() => [...prefix.value, 'secondary', selectedPrimary.value?.typeCode, primaryId.value, props.kind, searchKeyword.value, page.value, pageSize.value]),
  queryFn: ({ signal }) => listBrandTaskAssistance({ primaryTaskId: primaryId.value!, primaryTaskTypeCode: selectedPrimary.value!.typeCode, financeKind: props.kind, keyword: searchKeyword.value, page: page.value, pageSize: pageSize.value }, signal),
  enabled: computed(() => opened.value && !readOnly.value && Boolean(selectedPrimary.value && login.authorizationKey)), retry: false,
}))
const availability = useQuery<TaskRegistrationAvailability[], Error>({
  queryKey: computed(() => ['brand', 'finance', 'task-registration-availability', login.authorizationKey, currentRecordId.value, readOnly.value ? [props.taskId] : tasksQuery.data.value?.items.map((task: BrandTaskAssistance) => task.sourceIdentity.taskId)]),
  queryFn: () => getTaskRegistrationAvailability(readOnly.value && props.taskId ? [props.taskId] : (tasksQuery.data.value?.items || []).map((task: BrandTaskAssistance) => task.sourceIdentity.taskId), currentRecordId.value),
  enabled: computed(() => opened.value && Boolean(login.authorizationKey) && (readOnly.value ? Boolean(props.taskId) : Boolean(tasksQuery.data.value?.items.length))), retry: false,
})
const recordsKey = computed(() => ['internal', 'finance-workflows', 'brand', login.authorizationKey, props.kind, 'records'])
const relatedRecords = withCallableQueryActions(useQuery<BrandFinanceRecord[]>({
  queryKey: recordsKey,
  queryFn: ({ signal }) => listBrandFinanceRecords(props.kind, signal),
  enabled: computed(() => opened.value && Boolean(selectedTaskId.value && login.authorizationKey) && expanded.value.includes('records')), retry: false,
}))
const cases = computed<PrimaryRow[]>(() => (primaryQuery.error.value ? [] : primaryQuery.data.value?.items || []).map((row: BrandPrimaryTaskSummary) => ({ caseId: row.primaryTaskId, caseCode: row.primaryTaskNumber, caseName: row.primaryTaskName?.trim() || '未记录任务名称', projectName: row.projectName, source: row })))
function bindingFor(taskId: string) { return availability.data.value?.find((item: TaskRegistrationAvailability) => item.taskId === taskId) }
function originalRecordHref(taskId: string): string | undefined {
  const row = bindingFor(taskId)
  if (!row?.recordId || !row.recordKind) return undefined
  const path = row.recordKind === 'INCOME' ? 'income-registrations' : 'payment-requests'
  return row.recordStatus === 'COMPLETED' ? `#/finance/${path}/${encodeURIComponent(row.recordId)}` : `#/finance/${path}?taskId=${encodeURIComponent(taskId)}`
}
function ownProgress(taskId: string) {
  if (availability.error.value) return { label: '进度读取失败', tone: 'danger' as const, action: '重试' }
  const row = bindingFor(taskId)
  if (!row) return { label: '正在核对', tone: 'info' as const, action: '' }
  if (row.recordId) {
    if (row.recordStatus === 'COMPLETED') return { label: '已完成', tone: 'success' as const, action: '查看单据' }
    const label = row.recordStatus ? statusLabel('brand.finance', financeWorkflowDisplayStatus(row.recordStatus, row.recordExecutionRole)) : '已登记'
    const actions = row.recordAllowedActions || []
    return { label, tone: 'warning' as const, action: actions.some((action: string) => ['APPROVE', 'INCOME_APPROVE', 'INVOICE_REVIEW'].includes(action)) ? '前往审核' : actions.some((action: string) => ['EDIT', 'SUBMIT', 'PAYMENT_CONFIRM', 'INCOME_CONFIRM', 'EXTERNAL_PAYMENT_COMPLETE'].includes(action)) ? '继续办理' : '查看进度' }
  }
  return { label: row.selectable && !tasksQuery.data.value?.items.find((item: BrandTaskAssistance) => item.sourceIdentity.taskId === taskId)?.blockedReason ? '未登记' : '暂不可关联', tone: 'info' as const, action: '' }
}
function taskSelectionDisabledReason(task: BrandTaskAssistance) {
  const contract = taskAssistanceFinanceType(task.sourceIdentity.taskTypeCode, task.route)
  if (!contract || contract.kind !== props.kind) return '此节点不适用于当前登记方向'
  const binding = availability.data.value?.find((row: TaskRegistrationAvailability) => row.taskId === task.sourceIdentity.taskId)
  if (!readOnly.value) {
    if (availability.error.value) return '任务占用状态读取失败，请刷新后重试'
    if (!binding) return availability.isFetching.value ? '正在核对任务占用状态' : '未读取到任务占用状态，请刷新后重试'
    if (!binding.selectable) return binding.disabledReason?.trim() || task.blockedReason?.trim() || '当前条件不允许关联，请刷新后重试'
  }
  return task.blockedReason || (!task.allowedActions.includes(contract.action) ? '当前条件不允许新增登记' : '')
}
const tasks = computed<TaskRow[]>(() => (readOnly.value ? linkedTask.data.value && !linkedTask.error.value ? [linkedTask.data.value] : [] : tasksQuery.error.value ? [] : tasksQuery.data.value?.items || []).map((row: BrandTaskAssistance) => ({ taskId: row.sourceIdentity.taskId, taskCode: row.taskNumber, taskName: row.taskName, projectName: row.projectName, selectionDisabledReason: taskSelectionDisabledReason(row), originalRecordHref: originalRecordHref(row.sourceIdentity.taskId), source: row })))
const selectedTask = computed(() => tasks.value.find(row => row.taskId === selectedTaskId.value))
const summary = computed(() => detailQuery.error.value ? null : detailQuery.data.value?.summary)
const primaryNodeSummaryRows = computed(() => (detailQuery.data.value?.nodes || []).map((node: BrandPrimaryTaskDetail['nodes'][number]) => ({
  id: node.taskId,
  code: node.taskNumber,
  name: node.taskName,
  statusLabel: statusLabel('bid.tenderTask', node.status),
})))
const visibleRecords = computed(() => (relatedRecords.data.value || []).filter((row: BrandFinanceRecord) => row.taskId === selectedTaskId.value && row.kind === props.kind))
const errorText = (error: unknown, fallback = '任务读取失败，请刷新重试') => error instanceof Error && /[\u4e00-\u9fff]/.test(error.message) ? error.message : error ? fallback : ''
const dialogError = computed(() => confirmationError.value || errorText(secondary.value ? detailQuery.error.value || (readOnly.value ? linkedTask.error.value : tasksQuery.error.value) : primaryQuery.error.value))
const refreshing = computed(() => primaryQuery.isFetching.value || tasksQuery.isFetching.value || detailQuery.isFetching.value || confirming.value)
const pagination = computed(() => ({ page: page.value, pageSize: pageSize.value, total: secondary.value ? tasksQuery.data.value?.total || 0 : primaryQuery.data.value?.total || 0 }))
const amountText = (value: number) => value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const money = (value: number | null | undefined) => value == null ? '未设定' : `${amountText(value)} 元`

function resetSelection() { selectedTaskId.value = ''; expanded.value = []; confirmationError.value = '' }
function resetSearch() {
  keyword.value = ''
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = undefined
  searchKeyword.value = ''
  page.value = 1
}
function close() {
  const wasReadingRecords = expanded.value.includes('records')
  const detachedPrimary = primaryId.value && primaryId.value !== linkedPrimaryTaskId.value ? primaryId.value : ''
  opened.value = false
  resetSearch()
  selectionAttempt += 1
  confirming.value = false
  if (verificationKey && verificationKey[4] !== props.taskId) void queryClient.cancelQueries(verificationKey, { exact: true })
  verificationKey = null
  void queryClient.cancelQueries(['brand', 'finance-task-picker', login.authorizationKey])
  if (detachedPrimary) void queryClient.cancelQueries(['brand', 'task-assistance', login.authorizationKey, 'primary-detail', detachedPrimary], { exact: true })
  if (wasReadingRecords) void queryClient.cancelQueries(recordsKey.value, { exact: true })
  selectedPrimary.value = null
  resetSelection()
}
function open(level: 'primary' | 'secondary' | 'view') {
  if (level !== 'view' && (props.disabled || props.locked)) return
  mode.value = level === 'view' ? 'view' : 'choose'
  resetSearch(); primaryType.value = ''; resetSelection()
  selectedPrimary.value = level === 'secondary' ? currentPrimary.value : null
  if (level === 'view') selectedTaskId.value = props.taskId || ''
  opened.value = true
}
function choosePrimary(row: PrimaryRow) { resetSearch(); selectedPrimary.value = primarySelection(row.source); resetSelection() }
function back() { resetSearch(); selectedPrimary.value = null; resetSelection() }
async function confirmTask(row: TaskRow) {
  if (props.disabled || props.locked || confirming.value || row.selectionDisabledReason || !selectedPrimary.value) return
  const authorizationKey = login.authorizationKey, expectedPrimary = primaryId.value, expectedKind = props.kind
  const attempt = ++selectionAttempt
  confirming.value = true; confirmationError.value = ''
  verificationKey = ['brand', 'task-assistance', authorizationKey, 'detail', row.taskId]
  try {
    const fresh = await queryClient.fetchQuery<BrandTaskAssistance>({ queryKey: verificationKey, queryFn: ({ signal }: { signal?: AbortSignal }) => getBrandTaskAssistance(row.taskId, signal), staleTime: 0 })
    if (attempt !== selectionAttempt || !opened.value || authorizationKey !== login.authorizationKey || expectedKind !== props.kind || primaryId.value !== expectedPrimary || selectedTaskId.value !== row.taskId) return
    const reason = taskSelectionDisabledReason(fresh)
    if (fresh.sourceIdentity.primaryTaskId !== expectedPrimary || fresh.sourceIdentity.primaryTaskTypeCode !== selectedPrimary.value?.typeCode) throw new Error('任务来源已变化，请返回重新选择')
    if (reason) throw new Error(reason)
    const draft = props.captureDraft()
    draft.details = { ...draft.details, linkedPrimaryTaskName: summary.value?.primaryTaskName?.trim() || selectedPrimary.value?.name || '', linkedPrimaryTaskNumber: summary.value?.primaryTaskNumber || '', linkedPrimaryTaskTypeCode: fresh.sourceIdentity.primaryTaskTypeCode, linkedProjectName: fresh.projectName, linkedTaskName: fresh.taskName, linkedTaskNumber: fresh.taskNumber }
    emit('select', fresh.sourceIdentity.taskId, draft)
    close()
  } catch (error) { if (attempt === selectionAttempt && opened.value) confirmationError.value = errorText(error, '任务关联核验失败，请重试') }
  finally { if (attempt === selectionAttempt) { confirming.value = false; verificationKey = null } }
}
function clear(level: 'primary' | 'secondary') {
  if (props.locked || props.disabled) return
  emit('clear', props.captureDraft(), level === 'secondary' ? currentPrimary.value : null)
}
function refresh() {
  if (tasksQuery.data.value?.items.length || props.taskId) void unref(availability.refetch)()
  confirmationError.value = ''
  if (!secondary.value) void primaryQuery.refetch()
  else { if (primaryId.value) void detailQuery.refetch(); if (readOnly.value) void linkedTask.refetch(); else void tasksQuery.refetch() }
}
watch(keyword, value => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchKeyword.value = value.trim()
    searchTimer = undefined
  }, 300)
}, { flush: 'sync' })
watch([keyword, primaryType], () => { page.value = 1; resetSelection() }, { flush: 'sync' })
watch([page, pageSize], resetSelection, { flush: 'sync' })
watch(() => props.kind, close)
watch(() => login.authorizationKey, (_next, previous) => { void queryClient.cancelQueries(['brand', 'finance-task-picker', previous]); void queryClient.cancelQueries(['internal', 'finance-workflows', 'brand', previous, props.kind, 'records'], { exact: true }); close() })
watch(() => props.taskId, () => { if (opened.value) close() })
watch(opened, value => { if (!value) close() })
onBeforeUnmount(close)
</script>

<template>
  <template v-if="kind === 'PAYMENT'">
    <el-table-column label="一级任务" min-width="250">
      <template #default="{ $index }">
        <div v-if="$index === 0" data-testid="brand-task-binding">
          <BrandFinanceTaskCell data-testid="brand-primary-task-cell" v-bind="primaryCell" @choose="open('primary')" @clear="clear('primary')" @view="open('view')" />
          <p v-if="disabledReason" class="brand-task-binding__note">{{ disabledReason }}</p>
        </div>
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column label="二级任务" min-width="250">
      <template #default="{ $index }">
        <BrandFinanceTaskCell v-if="$index === 0" data-testid="brand-secondary-task-cell" v-bind="secondaryCell" @choose="open('secondary')" @clear="clear('secondary')" @view="open('view')" />
        <span v-else>—</span>
      </template>
    </el-table-column>
  </template>

  <section v-else class="brand-income-task-binding" data-testid="brand-task-binding" aria-label="关联项目任务（可选）">
    <div class="prototype-detail-title prototype-detail-title-with-hint"><span>关联任务</span><small>请核对本次收款关联的任务与金额</small></div>
    <el-table :data="[{}]" class="prototype-expense-table" table-layout="fixed">
      <el-table-column label="序号" width="58"><template #default>1</template></el-table-column>
      <el-table-column label="一级任务" min-width="245">
        <template #default><BrandFinanceTaskCell data-testid="brand-primary-task-cell" v-bind="primaryCell" @choose="open('primary')" @clear="clear('primary')" @view="open('view')" /></template>
      </el-table-column>
      <el-table-column label="二级任务" min-width="300">
        <template #default><BrandFinanceTaskCell data-testid="brand-secondary-task-cell" v-bind="secondaryCell" @choose="open('secondary')" @clear="clear('secondary')" @view="open('view')" /></template>
      </el-table-column>
      <el-table-column label="项目名称" min-width="200">
        <template #default><el-input :model-value="currentPrimary?.projectName || ''" aria-label="项目名称" readonly disabled /></template>
      </el-table-column>
      <el-table-column label="收款金额（元）" width="150" align="right">
        <template #default><el-input-number v-if="taskId && receiptAmountEditable" :model-value="receiptAmount" :precision="2" :controls="false" aria-label="任务收款金额" @update:model-value="emit('update:receiptAmount', $event ?? null)" /><el-input v-else :model-value="taskId && receiptAmount != null ? amountText(receiptAmount) : '—'" aria-label="任务收款金额" readonly disabled /></template>
      </el-table-column>
    </el-table>
    <p v-if="disabledReason" class="brand-task-binding__note">{{ disabledReason }}</p>
  </section>

  <FinanceTaskPicker :append-to-body="true" width="960px" v-model="opened" v-model:keyword="keyword" :title="readOnly ? '任务详情' : secondary ? '选择财务关联节点' : '选择一级任务'" :secondary="secondary" :cases="cases" :tasks="tasks"
    :search-placeholder="secondary ? '搜索财务节点' : '一级任务编号或名称'"
    :cases-loading="primaryQuery.isLoading.value" :tasks-loading="readOnly ? linkedTask.isLoading.value : tasksQuery.isLoading.value" :refreshing="refreshing" :error="dialogError"
    hide-task-hints :pagination="readOnly ? undefined : pagination" empty-task-text="该一级任务暂无适用于当前登记方向的财务节点，可返回选择其他任务。" case-action-label="查看并选择" confirm-selection :read-only="readOnly" :hide-search="readOnly" :selected-task-id="selectedTaskId" :selection-disabled="confirming || disabled || !!detailQuery.error.value || !!tasksQuery.error.value || detailQuery.isFetching.value || tasksQuery.isFetching.value"
    @select-case="choosePrimary" @inspect-task="selectedTaskId = $event.taskId; expanded = []" @select-task="confirmTask" @back="back" @refresh="refresh" @closed="close" @page-change="page = $event" @page-size-change="pageSize = $event; page = 1">
    <template #primary-filters><el-radio-group v-model="primaryType" class="brand-task-picker-types" aria-label="一级任务类型"><el-radio-button value="">全部</el-radio-button><el-radio-button value="TENDER">投标</el-radio-button><el-radio-button value="SUPERVISION">监理</el-radio-button></el-radio-group></template>
    <template #case-columns>
      <el-table-column prop="caseName" label="一级任务名称" min-width="180" />
      <el-table-column prop="caseCode" label="一级任务编号" min-width="145" />
      <el-table-column label="类型" width="75"><template #default="{ row }">{{ statusLabel('task.primaryTaskType', row.source.primaryTaskTypeCode) }}</template></el-table-column>
      <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="statusTagMeta('task.primaryTask', row.source.primaryTaskStatus).tone">{{ statusLabel('task.primaryTask', row.source.primaryTaskStatus) }}</el-tag></template></el-table-column>
      <el-table-column label="运营中心" min-width="120"><template #default="{ row }">{{ row.source.operationsCenterNameSnapshot || '未记录' }}</template></el-table-column>
    </template>
    <template #secondary-hint>
      <div v-loading="detailQuery.isLoading.value" class="brand-task-picker-summary" data-testid="brand-task-picker-summary">
        <template v-if="summary">
          <div>
            <el-tag>{{ statusLabel('task.primaryTaskType', summary.primaryTaskTypeCode) }}</el-tag>
            <strong>{{ summary.primaryTaskName?.trim() || '未记录任务名称' }}</strong>
            <el-tag :type="statusTagMeta('task.primaryTask', summary.primaryTaskStatus).tone">{{ statusLabel('task.primaryTask', summary.primaryTaskStatus) }}</el-tag>
          </div>
          <p>一级任务编号：{{ summary.primaryTaskNumber }}　运营中心：{{ summary.operationsCenterNameSnapshot || '未记录' }}</p>
        </template>
        <p>{{ readOnly ? '以下为已关联任务资料。' : `选择适用于${kind === 'PAYMENT' ? '请款' : '收款'}登记的节点，再点击“关联此任务”。` }}</p>
      </div>
    </template>
    <template #task-columns>
      <el-table-column label="财务节点" min-width="185"><template #default="{ row }"><strong>{{ row.taskName }}</strong><small class="brand-task-picker-code">{{ row.taskCode }}</small></template></el-table-column>
      <el-table-column label="主营进度" width="100"><template #default="{ row }">{{ statusLabel('bid.tenderTask', row.source.taskStatus) }}</template></el-table-column>
      <el-table-column label="金额依据" min-width="115"><template #default="{ row }">{{ money(row.source.paymentDefaults?.amount ?? (kind === 'INCOME' && row.source.sourceIdentity.taskTypeCode === 'COMMISSION_COLLECTION' ? row.source.receiptDefaults?.amount : row.source.receiptDefaults?.amount ?? row.source.definedPrincipal)) }}</template></el-table-column>
      <el-table-column label="品牌办理" min-width="210"><template #default="{ row }">
        <el-tooltip :disabled="!!bindingFor(row.taskId)?.recordId || !row.selectionDisabledReason" :content="row.selectionDisabledReason || ''"><el-tag :type="ownProgress(row.taskId).tone">{{ ownProgress(row.taskId).label }}</el-tag></el-tooltip>
        <ActionButton v-if="availability.error.value" @click.stop="unref(availability.refetch)()">重试</ActionButton>
        <ActionButton v-else-if="row.originalRecordHref" tag="a" :href="row.originalRecordHref" target="_blank" rel="noopener noreferrer" @click.stop>{{ ownProgress(row.taskId).action }}</ActionButton>
      </template></el-table-column>
    </template>
    <template #secondary-details>
      <el-collapse v-model="expanded" class="brand-task-picker-details">
        <el-collapse-item title="主营任务其他节点与进度" name="nodes"><TaskNodeSummaryTable v-if="!detailQuery.error.value" :rows="primaryNodeSummaryRows" layout="progress" empty-text="当前一级任务尚未生成二级节点。" /><p v-else>任务进度读取失败，请刷新重试。</p></el-collapse-item>
        <el-collapse-item :title="selectedTask ? `当前节点的本方相关${kind === 'PAYMENT' ? '请款' : '收款'}单据` : '选择节点后查看本方相关单据'" name="records" :disabled="!selectedTask">
          <div data-testid="brand-task-picker-records"><el-alert v-if="relatedRecords.error.value" :title="errorText(relatedRecords.error.value, '本方单据读取失败，请重试')" type="error" :closable="false" /><el-button v-if="relatedRecords.error.value" @click="relatedRecords.refetch()">重试读取单据</el-button>
            <el-table v-else v-loading="relatedRecords.isLoading.value" :data="visibleRecords" max-height="240" empty-text="本方尚未登记此节点的相关单据。"><el-table-column label="登记人" min-width="100"><template #default="{ row }">{{ row.applicantName || '未记录' }}</template></el-table-column><el-table-column label="申请日期" min-width="110"><template #default="{ row }">{{ row.details?.applicationDate || '未记录' }}</template></el-table-column><el-table-column label="登记金额" min-width="120"><template #default="{ row }">{{ money(row.requestedAmount) }}</template></el-table-column><el-table-column label="状态" min-width="135"><template #default="{ row }">{{ statusLabel('brand.finance', financeWorkflowDisplayStatus(row.status, row.executionRole)) }}</template></el-table-column><el-table-column prop="counterpartyName" label="往来方" min-width="140" /><el-table-column label="单据" width="100" fixed="right"><template #default="{ row }"><ActionButton tag="a" class="brand-task-picker-record-link" :href="`#/finance/${kind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'}/${encodeURIComponent(row.id)}`" target="_blank" rel="noopener noreferrer">查看{{ kind === 'PAYMENT' ? '请款' : '收款' }}</ActionButton></template></el-table-column></el-table>
          </div>
        </el-collapse-item>
      </el-collapse>
    </template>
  </FinanceTaskPicker>
</template>
