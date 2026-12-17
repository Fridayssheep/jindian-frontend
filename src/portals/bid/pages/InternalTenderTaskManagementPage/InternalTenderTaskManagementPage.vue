<script setup lang="ts">
import { ListSearchPanel, type SearchField, type SearchValue } from '../../../../shared/search'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { referenceQueryKeys } from '../../services/referenceQueryPolicy'
import { useBidWorkspace } from '../../services/useBidWorkspace'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { tenderTaskStatusTag } from '../../../../shared/labels/statusCatalog'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../../shared/types/ui/TableRowActions'
import { computed, ref, toRefs, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage, ElMessageBox } from 'element-plus'
import { assignInternalTenderTask, batchAssignInternalTenderTasks, planInternalTenderTask, transferInternalTenderTask } from '../../services/task/tenderTasks'
import { hasInternalSession, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { internalAuthorizationKey, sortTenderTasksByProcess, useInternalTenderManagedTasksQuery, mapInternalTenderTaskOverview, type InternalTenderTaskListItem } from '../../services/internalTenderQueries'
import { listOrganizationPersons, type OrganizationPerson, type OrganizationPersonPage } from '../../services/organizationApi'
import { useTenderTaskDeadlines, tenderTaskDeadline, taskDeadlineError } from '../../services/tenderTaskDeadline'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const router = useRouter()
const queryClient = useQueryClient()
const { page, pageSize, status, caseId, executorFilter, assignmentStatus } = toRefs(useBidWorkspace().management)
const params = computed(() => ({ page: page.value, pageSize: pageSize.value, ...(status.value ? { status: status.value } : {}), ...(caseId.value.trim() ? { caseId: caseId.value.trim() } : {}), ...(executorFilter.value.trim() ? { executorAccountId: executorFilter.value.trim() } : {}), ...(assignmentStatus.value ? { assignmentStatus: assignmentStatus.value } : {}) }))
const query = useInternalTenderManagedTasksQuery(params)
const rows = computed<InternalTenderTaskListItem[]>(() => sortTenderTasksByProcess<InternalTenderTaskListItem>((query.data.value?.items ?? []).map(mapInternalTenderTaskOverview)))
const deadlines = useTenderTaskDeadlines(computed(() => rows.value.map(row => row.caseId)))
function businessDeadline(row: InternalTenderTaskListItem) { return tenderTaskDeadline(row.type, deadlines.data.value?.[row.caseId]) }
function validateDeadline(row: InternalTenderTaskListItem, end: string) {
  if (deadlines.isFetching.value || deadlines.error.value || !deadlines.data.value?.[row.caseId]) throw new Error('业务截止日期尚未读取成功，请刷新后再设置时间。')
  const error = taskDeadlineError(end, businessDeadline(row))
  if (error) throw new Error(`${row.name}：${error}`)
}
const total = computed(() => query.data.value?.total ?? 0)
const loading = computed(() => hasInternalSession.value && query.isFetching.value)
const errorMessage = computed(() => query.error.value instanceof Error ? query.error.value.message : '')
const caseOptions = computed(() => {
  const seen = new Set<string>()
  return rows.value.filter((row: InternalTenderTaskListItem) => row.caseId && !seen.has(row.caseId) && seen.add(row.caseId)).map((row: InternalTenderTaskListItem) => ({ caseId: row.caseId, label: `${row.caseCode || row.caseId} · ${row.projectName || row.caseName || '未提供'}` }))
})
const statusOptions = [
  { value: '', label: '全部状态' }, { value: 'PENDING', label: '待分配或待办理' }, { value: 'IN_PROGRESS', label: '进行中' },
  { value: 'SUBMITTED', label: '待审核' }, { value: 'COMPLETED', label: '已完成' }, { value: 'RETURNED', label: '退回补充' }, { value: 'PAUSED', label: '已暂停' },
]

const fields = computed<SearchField[]>(() => [
  { key: 'caseId', type: 'custom', label: '投标任务',
    format: value => caseOptions.value.find(item => item.caseId === value)?.label ?? String(value) },
  { key: 'status', type: 'select', label: '任务状态', placeholder: '全部状态',
    options: statusOptions.filter(option => option.value) },

  { key: 'assignmentStatus', type: 'select', label: '分配状态', options: [
    { value: 'ASSIGNED', label: '已分配' }, { value: 'UNASSIGNED', label: '未分配' },
  ] },
  { key: 'executorFilter', type: 'text', label: '执行人', placeholder: '按执行人筛选', advanced: true },
])
const searchInputs = { caseId, status, executorFilter, assignmentStatus }
const searchValues = computed(() => Object.fromEntries(
  Object.entries(searchInputs).map(([key, field]) => [key, field.value || undefined]),
))
function editFilter(key: string, value: SearchValue | undefined) {
  if (key in searchInputs) searchInputs[key as keyof typeof searchInputs].value = typeof value === 'string' ? value : ''
}
function resetFilters() {
  for (const field of Object.values(searchInputs)) field.value = ''
  page.value = 1
}
const assignmentDialogVisible = ref(false)
const batchDialogVisible = ref(false)
const taskTable = ref<{ clearSelection: () => void } | null>(null)
const selectedTaskId = ref('')
const selectedTask = computed(() => rows.value.find((row: InternalTenderTaskListItem) => row.id === selectedTaskId.value) ?? null)
const selectedTaskIds = ref<string[]>([])
const selectedTasks = computed(() => rows.value.filter((row: InternalTenderTaskListItem) => selectedTaskIds.value.includes(row.id)))
const executorAccountId = ref('')
const startAt = ref('')
const endAt = ref('')
const batchApplyExecutor = ref(true)
const batchApplySchedule = ref(false)
const batchExecutorAccountId = ref('')
const batchStartAt = ref('')
const batchEndAt = ref('')
const actionError = ref('')
const canChangeAssignment = computed(() => Boolean(selectedTask.value && selectedTask.value.statusCode === 'PENDING' && canManageTask(selectedTask.value)))
const canChangeTimeNodes = computed(() => selectedTask.value?.allowedActions.includes('PLAN') === true)

function canManageTask(row: InternalTenderTaskListItem): boolean {
  if (row.applicability === 'NOT_APPLICABLE') return false
  return row.allowedActions.some(action => ['ASSIGN', 'TRANSFER', 'PLAN'].includes(action))
}

function canManageUnstartedTask(row: InternalTenderTaskListItem): boolean {
  return row.applicability !== 'NOT_APPLICABLE' && !row.deleted && row.statusCode === 'PENDING' && canManageTask(row)
}
const peopleDepartmentId = computed(() => batchDialogVisible.value ? (selectedTasks.value[0]?.departmentId || '') : (selectedTask.value?.departmentId || ''))

const peopleQuery = useQuery<OrganizationPersonPage, Error>({
  queryKey: computed(() => referenceQueryKeys.organizationPersons(internalAuthorizationKey(), peopleDepartmentId.value, '', 1, 100)),
  queryFn: () => listOrganizationPersons(peopleDepartmentId.value, '', 1, 100),
  enabled: computed(() => hasInternalSession.value && (assignmentDialogVisible.value || batchDialogVisible.value) && Boolean(peopleDepartmentId.value)),
  retry: false,
})
const eligiblePeople = computed(() => (peopleQuery.data.value?.results.items ?? []).filter((person: OrganizationPerson) => person.status === 'ACTIVE' && person.departmentId === peopleDepartmentId.value && person.accountId))

const assignmentMutation = useMutation(async (input: { taskId: string; executorAccountId: string }) => {
  const row = rows.value.find((item: InternalTenderTaskListItem) => item.id === input.taskId)
  if (!row) throw new Error('任务列表已更新，请刷新后重新选择。')
  if (!canManageTask(row)) throw new Error('当前账号无权分配此任务。')
  if (row.statusCode !== 'PENDING') throw new Error('任务开始后不能从此处调整分配。')
  if (!input.executorAccountId) throw new Error('请选择执行人。')
  if (row.executorAccountId) return transferInternalTenderTask(row.id, row.version, input.executorAccountId)
  return assignInternalTenderTask(row.id, row.version, { executorAccountId: input.executorAccountId })
}, {
  retry: false,
  onSuccess: async (_result, input) => {
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', input.taskId]),
    ])
    ElMessage.success('执行人已更新。')
  },
})

const timeNodeMutation = useMutation(async (input: { taskId: string; startAt: string; endAt: string }) => {
  const row = rows.value.find((item: InternalTenderTaskListItem) => item.id === input.taskId)
  if (!row) throw new Error('任务列表已更新，请刷新后重新选择。')
  if (!canManageTask(row)) throw new Error('当前账号无权调整时间节点。')
  if (row.statusCode !== 'PENDING') throw new Error('任务开始后不能从此处调整时间节点。')
  if (!input.startAt || !input.endAt) throw new Error('请填写开始时间和结束时间。')
  const start = new Date(input.startAt)
  const end = new Date(input.endAt)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() < start.getTime()) throw new Error('结束时间不能早于开始时间。')
  validateDeadline(row, input.endAt)
  return planInternalTenderTask(row.id, row.version, { startAt: start.toISOString(), endAt: end.toISOString() })
}, {
  retry: false,
  onSuccess: async (_result, input) => {
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', input.taskId]),
    ])
    ElMessage.success('开始和结束时间已更新。')
  },
})

const batchAssignmentMutation = useMutation(async (input: { tasks: Array<{ taskId: string; version: number }>; assignExecutor: boolean; executorAccountId?: string; updateSchedule: boolean; startAt?: string; endAt?: string }) => {
  if (input.updateSchedule) {
    for (const selected of input.tasks) {
      const row = rows.value.find(row => row.id === selected.taskId)
      if (!row || !row.allowedActions.includes('PLAN')) throw new Error('所选任务已变化或无权调整时间，请刷新后重试。')
      validateDeadline(row, input.endAt || '')
    }
  }
  return batchAssignInternalTenderTasks(input)
}, {
  retry: false,
  onSuccess: async (_result, input) => {
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'task-management']),
      queryClient.invalidateQueries(['internal', 'tender', 'tasks']),
      queryClient.invalidateQueries(['internal', 'tender', 'cases']),
      ...input.tasks.map(row => queryClient.invalidateQueries(['internal', 'tender', 'task-read-model', row.taskId])),
    ])
    batchDialogVisible.value = false
    selectedTaskIds.value = []
    ElMessage.success(`已批量更新 ${input.tasks.length} 项任务。`)
  },
})

function clearBatchSelection() {
  selectedTaskIds.value = []
  taskTable.value?.clearSelection()
}
watch([status, caseId, executorFilter, assignmentStatus, pageSize], () => {
  page.value = 1
  clearBatchSelection()
})
watch(page, clearBatchSelection)
function safeText(value: string | null | undefined) { return (value || '未提供').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '内部编号') }
function displayDate(value: string | null | undefined) {
  if (!value) return '未设置'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '未设置' : date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}
function toLocalInput(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
function openTask(row: InternalTenderTaskListItem) { void router.push({ path: `/tenders/${encodeURIComponent(row.caseId)}`, query: { taskId: row.id } }) }
type TaskManagementActionKey = 'assign' | 'details'
function taskManagementRowActions(row: InternalTenderTaskListItem): Array<TableRowActionItem & { key: TaskManagementActionKey }> {
  const actions: Array<TableRowActionItem & { key: TaskManagementActionKey }> = []
  actions.push({ key: 'details', label: '详情', emphasis: 'secondary' })
  if (canManageUnstartedTask(row)) actions.push({ key: 'assign', label: row.executorAccountId ? '调整分配' : '分配', emphasis: 'outline' })
  return actions
}
function runTaskManagementRowAction(row: InternalTenderTaskListItem, action: TableRowActionItem & { key: TaskManagementActionKey }) {
  if (action.key === 'assign') return openAssignment(row)
  openTask(row)
}
function openAssignment(row: InternalTenderTaskListItem) {
  selectedTaskId.value = row.id
  executorAccountId.value = row.executorAccountId || ''
  startAt.value = toLocalInput(row.plannedStartAt)
  endAt.value = toLocalInput(row.plannedEndAt || businessDeadline(row))
  actionError.value = ''
  assignmentDialogVisible.value = true
}
watch(deadlines.data, () => {
  if (assignmentDialogVisible.value && selectedTask.value && !endAt.value) endAt.value = toLocalInput(businessDeadline(selectedTask.value))
})
function canSelectForBatch(row: InternalTenderTaskListItem) {
  if (!canManageUnstartedTask(row)) return false
  const first = selectedTasks.value[0]
  return !first || first.caseId === row.caseId && first.departmentId === row.departmentId
}
function handleSelectionChange(rows: InternalTenderTaskListItem[]) {
  selectedTaskIds.value = rows.map(row => row.id)
}
function openBatchAssignment() {
  if (!selectedTasks.value.length) return
  const first = selectedTasks.value[0]
  const sameExecutor = selectedTasks.value.every(row => row.executorAccountId === first.executorAccountId)
  const sameStart = selectedTasks.value.every(row => row.plannedStartAt === first.plannedStartAt)
  const sameEnd = selectedTasks.value.every(row => row.plannedEndAt === first.plannedEndAt)
  batchApplyExecutor.value = true
  batchApplySchedule.value = false
  batchExecutorAccountId.value = sameExecutor ? first.executorAccountId || '' : ''
  batchStartAt.value = sameStart ? toLocalInput(first.plannedStartAt) : ''
  batchEndAt.value = sameEnd ? toLocalInput(first.plannedEndAt) : ''
  actionError.value = ''
  batchDialogVisible.value = true
}
async function saveBatchAssignment() {
  const selected = selectedTasks.value
  actionError.value = ''
  if (!selected.length || selected.some(row => !canManageUnstartedTask(row))) { actionError.value = '所选任务已变化或当前账号无权管理，请刷新后重新选择。'; return }
  if (!batchApplyExecutor.value && !batchApplySchedule.value) { actionError.value = '请选择要批量更新的内容。'; return }
  if (batchApplyExecutor.value && !batchExecutorAccountId.value) { actionError.value = '请选择统一执行人。'; return }
  if (batchApplySchedule.value) {
    if (!batchStartAt.value || !batchEndAt.value) { actionError.value = '请填写统一的开始和结束时间。'; return }
    const start = new Date(batchStartAt.value)
    const end = new Date(batchEndAt.value)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() < start.getTime()) { actionError.value = '结束时间不能早于开始时间。'; return }
  }
  try {
    await batchAssignmentMutation.mutateAsync({
      tasks: selected.map(row => ({ taskId: row.id, version: row.version })),
      assignExecutor: batchApplyExecutor.value,
      ...(batchApplyExecutor.value ? { executorAccountId: batchExecutorAccountId.value } : {}),
      updateSchedule: batchApplySchedule.value,
      ...(batchApplySchedule.value ? { startAt: new Date(batchStartAt.value).toISOString(), endAt: new Date(batchEndAt.value).toISOString() } : {}),
    })
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '批量分配失败，请刷新后重试。'
    await query.refetch()
  }
}
function closeAssignment() { assignmentDialogVisible.value = false }
function retry() { void query.refetch() }
async function changeExecutor(nextExecutorAccountId: string) {
  const row = selectedTask.value
  if (!row || !nextExecutorAccountId || nextExecutorAccountId === row.executorAccountId || assignmentMutation.isLoading.value) return
  actionError.value = ''
  try {
    if (row.executorAccountId) {
      const nextExecutorName = eligiblePeople.value.find((person: OrganizationPerson) => person.accountId === nextExecutorAccountId)?.displayName || '新执行人'
      const currentExecutorName = row.executorName || '当前执行人'
      await ElMessageBox.confirm(`${currentExecutorName} → ${nextExecutorName}。任务尚未提交，新执行人可直接办理。`, '确认调整执行人？', {
        type: 'warning', confirmButtonText: '确认更换', cancelButtonText: '取消',
      })
    }
    await assignmentMutation.mutateAsync({ taskId: row.id, executorAccountId: nextExecutorAccountId })
    executorAccountId.value = nextExecutorAccountId
  } catch (error) {
    executorAccountId.value = row.executorAccountId || ''
    if (error === 'cancel' || error === 'close') return
    actionError.value = error instanceof Error ? error.message : '执行人更新失败，请刷新后重试。'
    await query.refetch()
  }
}
async function saveTimeNodes() {
  const row = selectedTask.value
  if (!row) return
  actionError.value = ''
  try {
    await timeNodeMutation.mutateAsync({ taskId: row.id, startAt: startAt.value, endAt: endAt.value })
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '时间节点更新失败，请刷新后重试。'
    await query.refetch()
  }
}
</script>

<template>
  <div class="task-management-page" data-testid="internal-task-management">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <template v-else>
      <header class="task-management-heading"><div><h1>任务分配</h1><p>在此分配执行人和调整开始、结束时间；执行人可在任务详情中直接办理并提交成果。</p></div><span v-if="hasInternalSession && !loading && !errorMessage">{{ total }} 项任务</span></header>
      <ListSearchPanel namespace="task-management" :fields="fields"
        :draft="searchValues" :applied="searchValues" :errors="{}" :loading="loading"
        @edit="editFilter" @query="retry" @reset="resetFilters" @clear="key => editFilter(key, undefined)">
        <template #field-caseId="{ id, value, update }">
          <div class="task-case-picker">
            <el-input :id="id" :model-value="String(value ?? '')" clearable placeholder="输入投标任务编号" aria-label="投标任务编号" @update:model-value="update" />
            <el-select v-if="caseOptions.length" :model-value="value" clearable filterable aria-label="投标任务选择" placeholder="选择投标任务" @update:model-value="update">
              <el-option v-for="item in caseOptions" :key="item.caseId" :label="item.label" :value="item.caseId" />
            </el-select>
          </div>
        </template>
      </ListSearchPanel>
      <section v-if="!hasInternalSession" class="panel task-state-panel"><el-result icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '登录后才能查询授权范围内的任务。'" /></section>
      <section v-else-if="loading" class="panel task-state-panel"><el-skeleton :rows="7" animated /></section>
      <section v-else-if="errorMessage" class="panel task-state-panel"><el-result icon="error" title="任务分配查询失败" :sub-title="errorMessage"><template #extra><el-button type="primary" @click="retry">重新加载</el-button></template></el-result></section>
      <section v-else-if="rows.length === 0" class="panel task-state-panel"><el-empty description="当前授权范围内暂无任务" /></section>
      <section v-else class="panel task-management-table">
        <el-alert v-if="deadlines.error.value" type="error" title="业务截止日期读取失败，暂不能设置计划时间；执行人仍可单独分配。" :closable="false"><ActionButton @click="deadlines.refetch()">重新读取截止日期</ActionButton></el-alert>
        <div class="task-batch-toolbar"><el-button type="primary" :disabled="selectedTasks.length === 0" @click="openBatchAssignment">批量分配 / 设置时间</el-button><span>仅能选择有管理权限、尚未开始且属于同一部门的任务。</span></div>
        <el-table ref="taskTable" :data="rows" row-key="id" border stripe @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="48" :selectable="canSelectForBatch" />
        <el-table-column label="二级任务" min-width="220"><template #default="{ row }"><el-button link type="primary" @click="openTask(row)">{{ safeText(row.name) }}</el-button><div class="task-caption">{{ row.code }} · {{ safeText(row.type) }}</div></template></el-table-column>
        <el-table-column label="所属投标任务" min-width="220"><template #default="{ row }">{{ safeText(row.caseCode || row.caseId) }}<div class="task-caption">{{ safeText(row.caseName || row.projectName) }}</div></template></el-table-column>
        <el-table-column label="执行人" min-width="130"><template #default="{ row }">{{ safeText(row.executorName || '未分配') }}</template></el-table-column>
        <el-table-column label="开始时间" min-width="155"><template #default="{ row }">{{ displayDate(row.plannedStartAt) }}</template></el-table-column>
        <el-table-column label="结束时间" min-width="155"><template #default="{ row }">{{ displayDate(row.plannedEndAt) }}</template></el-table-column>
        <el-table-column label="业务截止" min-width="155"><template #default="{ row }">{{ displayDate(businessDeadline(row)) }}</template></el-table-column>
        <el-table-column label="负责人" min-width="130"><template #default="{ row }">{{ safeText(row.responsibleName) }}</template></el-table-column>
        <el-table-column label="状态" width="110"><template #default="{ row }"><el-tag size="small" :type="tenderTaskStatusTag(row.statusCode, Boolean(row.executorAccountId), row.deleted, row.applicability).tone">{{ row.statusLabel }}</el-tag></template></el-table-column>
        <el-table-column label="操作" width="200" fixed="right"><template #default="{ row }"><TableRowActions :actions="taskManagementRowActions(row)" @select="action => runTaskManagementRowAction(row, action)" /></template></el-table-column>
      </el-table><el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[10,20,50]" :total="total" layout="total, sizes, prev, pager, next, jumper" small /></section>

      <el-dialog v-model="assignmentDialogVisible" title="任务分配" width="min(720px, 92vw)" :close-on-click-modal="true">
        <template v-if="selectedTask">
          <p class="task-assignment-description">{{ safeText(selectedTask.name) }} · {{ selectedTask.code }}。任务尚未开始时可调整执行人和计划时间。</p>
          <el-alert v-if="actionError" type="error" :title="actionError" :closable="false" show-icon />
          <el-alert v-if="peopleQuery.error.value" type="warning" :title="peopleQuery.error.value.message" :closable="false" show-icon />
          <p v-if="businessDeadline(selectedTask)" class="task-caption">业务截止：{{ displayDate(businessDeadline(selectedTask)) }}。结束时间可提前，不能晚于业务截止；默认值保存后才生效。</p>
          <el-form label-position="top">
            <el-form-item label="执行人">
              <el-select v-model="executorAccountId" filterable placeholder="选择本部门人员" :loading="peopleQuery.isFetching.value" :disabled="!canChangeAssignment || assignmentMutation.isLoading.value" @change="changeExecutor">
                <el-option v-for="person in eligiblePeople" :key="person.accountId!" :label="person.displayName" :value="person.accountId!" />
              </el-select>
              <p class="task-caption">选择后立即保存。更换执行人后由新执行人直接办理；已提交或已完成任务不能从此处更换。</p>
            </el-form-item>
            <div class="task-time-node-grid">
              <el-form-item label="开始时间"><el-date-picker v-model="startAt" type="datetime" value-format="YYYY-MM-DDTHH:mm" placeholder="选择开始时间" :disabled="!canChangeTimeNodes || timeNodeMutation.isLoading.value" /></el-form-item>
              <el-form-item label="结束时间"><el-date-picker v-model="endAt" type="datetime" value-format="YYYY-MM-DDTHH:mm" placeholder="选择结束时间" :disabled="!canChangeTimeNodes || timeNodeMutation.isLoading.value" /></el-form-item>
            </div>
          </el-form>
          <el-button type="primary" :loading="timeNodeMutation.isLoading.value" :disabled="!canChangeTimeNodes || assignmentMutation.isLoading.value || !startAt || !endAt" @click="saveTimeNodes">保存时间节点</el-button>
        </template>
        <template #footer><el-button @click="closeAssignment">关闭</el-button></template>
      </el-dialog>
      <el-dialog v-model="batchDialogVisible" title="批量分配二级任务" width="min(760px, 92vw)" :close-on-click-modal="true">
        <p class="task-assignment-description">已选择 {{ selectedTasks.length }} 项任务。执行人和计划时间将应用到全部所选任务；提交在同一事务中完成。统一结束时间不得晚于任一所选任务的业务截止。</p>
        <el-alert v-if="actionError" type="error" :title="actionError" :closable="false" show-icon />
        <el-alert v-if="peopleQuery.error.value" type="warning" :title="peopleQuery.error.value.message" :closable="false" show-icon />
        <el-form label-position="top">
          <el-form-item>
            <el-checkbox v-model="batchApplyExecutor">统一分配执行人</el-checkbox>
            <el-select v-model="batchExecutorAccountId" filterable placeholder="选择本部门执行人" :loading="peopleQuery.isFetching.value" :disabled="!batchApplyExecutor || batchAssignmentMutation.isLoading.value">
              <el-option v-for="person in eligiblePeople" :key="person.accountId!" :label="person.displayName" :value="person.accountId!" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-checkbox v-model="batchApplySchedule">统一设置开始和结束时间</el-checkbox>
            <div class="task-time-node-grid">
              <el-date-picker v-model="batchStartAt" type="datetime" value-format="YYYY-MM-DDTHH:mm" placeholder="选择开始时间" :disabled="!batchApplySchedule || batchAssignmentMutation.isLoading.value" />
              <el-date-picker v-model="batchEndAt" type="datetime" value-format="YYYY-MM-DDTHH:mm" placeholder="选择结束时间" :disabled="!batchApplySchedule || batchAssignmentMutation.isLoading.value" />
            </div>
          </el-form-item>
        </el-form>
        <template #footer><el-button @click="batchDialogVisible = false">取消</el-button><el-button type="primary" :loading="batchAssignmentMutation.isLoading.value" :disabled="!selectedTasks.length" @click="saveBatchAssignment">确认批量更新</el-button></template>
      </el-dialog>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./InternalTenderTaskManagementPage.scss"></style>
