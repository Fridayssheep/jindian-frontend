<script setup lang="ts" generic="CaseRow extends FinanceTaskPickerCase, TaskRow extends FinanceTaskPickerTask">
import TableRowActions from '../../TableRowActions/TableRowActions.vue'
import ActionButton from '../../ActionButton/ActionButton.vue'
import TaskNodeSummaryTable from '../../tasks/TaskNodeSummaryTable/TaskNodeSummaryTable.vue'
import { computed, ref, watch } from 'vue'
import { statusLabel, statusTagMeta } from '../../../labels/statusCatalog'
import type { FinanceTaskPickerCase, FinanceTaskPickerTask, FinanceTaskPickerPagination } from '../../../types/finance/FinanceTaskPicker/FinanceTaskPickerTypes'
import './FinanceTaskPicker.scss'

const props = defineProps<{
  appendToBody?: boolean
  modelValue: boolean
  keyword: string
  secondary: boolean
  cases: CaseRow[]
  tasks: TaskRow[]
  casesLoading: boolean
  tasksLoading: boolean
  refreshing: boolean
  error?: string
  showCaseResponsible?: boolean
  hideTaskHints?: boolean
  emptyTaskText: string
  pagination?: FinanceTaskPickerPagination
  selectionDisabled?: boolean
  title?: string
  caseActionLabel?: string
  confirmSelection?: boolean
  readOnly?: boolean
  selectedTaskId?: string
  hideSearch?: boolean
  searchPlaceholder?: string
  width?: string
  projectLayout?: boolean
  activeCase?: CaseRow | null
  projectTasks?: TaskRow[]
}>()
const page = ref(1)
const pageSize = ref(20)
const localTotal = computed(() => props.secondary ? props.tasks.length : props.cases.length)
const localPagination = computed(() => props.projectLayout && !props.pagination
  ? { page: page.value, pageSize: pageSize.value, total: localTotal.value }
  : undefined)
const visibleCases = computed(() => localPagination.value
  ? props.cases.slice((page.value - 1) * pageSize.value, page.value * pageSize.value)
  : props.cases)
const visibleTasks = computed(() => localPagination.value
  ? props.tasks.slice((page.value - 1) * pageSize.value, page.value * pageSize.value)
  : props.tasks)
const pagination = computed(() => props.pagination || localPagination.value)
const showFooter = computed(() => pagination.value || props.confirmSelection || props.projectLayout)
const caseActionLabel = computed(() => props.caseActionLabel || (props.projectLayout ? '查看并选择' : '选择'))
const projectTaskId = ref('')
const expanded = ref<string[]>([])
const confirmTaskSelection = computed(() => props.confirmSelection || props.projectLayout)
const activeTaskId = computed(() => props.projectLayout ? projectTaskId.value : props.selectedTaskId)
const projectTaskSummaryRows = computed(() => (props.projectTasks || []).map(row => ({
  id: row.taskId,
  code: row.taskCode,
  name: row.taskDisplayName || row.taskName,
  statusLabel: statusLabel('bid.tenderTask', row.status),
})))
watch([() => props.keyword, () => props.modelValue, () => props.secondary, () => props.activeCase?.caseId], () => {
  page.value = 1
  projectTaskId.value = ''
  expanded.value = []
})
watch(localTotal, total => {
  page.value = Math.min(page.value, Math.max(1, Math.ceil(total / pageSize.value)))
})
function changePage(value: number) {
  if (localPagination.value) page.value = value
  else emit('pageChange', value)
}
function changePageSize(value: number) {
  if (localPagination.value) { pageSize.value = value; page.value = 1 }
  else emit('pageSizeChange', value)
}
const selectedTask = computed(() => props.tasks.find(row => row.taskId === activeTaskId.value))
const associationDisabled = computed(() => props.selectionDisabled
  || (props.projectLayout && (props.refreshing || props.tasksLoading))
  || !selectedTask.value || Boolean(selectedTask.value.selectionDisabledReason))
function associateTask() {
  if (!associationDisabled.value && selectedTask.value) emit('selectTask', selectedTask.value)
}
function inspectTask(row: TaskRow) {
  if (props.projectLayout) {
    projectTaskId.value = row.taskId
    expanded.value = expanded.value.filter(key => key !== 'record')
  } else if (props.confirmSelection) emit('inspectTask', row)
}

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:keyword': [value: string]
  selectCase: [row: CaseRow]
  selectTask: [row: TaskRow]
  inspectTask: [row: TaskRow]
  back: []
  refresh: []
  closed: []
  pageChange: [page: number]
  pageSizeChange: [pageSize: number]
}>()
</script>

<template>
  <el-dialog :append-to-body="appendToBody" class="finance-task-picker-dialog" :class="{ 'finance-task-picker-dialog--confirm': confirmTaskSelection }" :align-center="confirmTaskSelection" :model-value="modelValue" :title="title || (secondary ? (projectLayout ? '选择财务关联节点' : '选择二级任务') : projectLayout ? '选择项目任务' : '选择一级任务')" :width="width || (projectLayout ? '960px' : '850px')" @update:model-value="emit('update:modelValue', $event)" @closed="emit('closed')">
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <slot v-if="!secondary" name="primary-filters" />
    <el-button v-if="hideSearch" :loading="refreshing" @click="emit('refresh')">刷新任务资料</el-button>
    <div v-if="!hideSearch" class="real-finance-toolbar finance-task-picker-toolbar">
      <el-input :model-value="keyword" :placeholder="searchPlaceholder || '任务编号、任务名称或项目名称'" clearable @update:model-value="emit('update:keyword', $event)" />
      <el-button :loading="refreshing" @click="emit('refresh')">刷新</el-button>
    </div>
    <el-table v-if="!secondary" data-testid="finance-task-picker-primary" v-loading="casesLoading" :data="visibleCases" row-key="caseId" max-height="400" empty-text="暂无可选一级任务">
      <slot name="case-columns">
      <template v-if="projectLayout">
        <el-table-column label="项目" min-width="180"><template #default="{ row }">
          <span>{{ row.projectName || row.caseName || '—' }}</span>
          <small v-if="row.caseName && row.projectName && row.caseName !== row.projectName" class="finance-task-picker-case-name">{{ row.caseName }}</small>
        </template></el-table-column>
        <el-table-column prop="caseCode" label="一级任务编号" min-width="145" />
        <el-table-column label="类型" width="75"><template #default>投标</template></el-table-column>
        <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag v-if="row.status" :type="statusTagMeta('bid.case', row.status).tone">{{ statusLabel('bid.case', row.status) }}</el-tag><span v-else>—</span></template></el-table-column>
        <el-table-column prop="responsibleDisplayName" label="一级任务负责人" min-width="130" />
      </template>
      <template v-else>
      <el-table-column prop="caseCode" label="一级任务编号" min-width="140" />
      <el-table-column prop="caseName" label="一级任务名称" min-width="170" />
      <el-table-column prop="projectName" label="项目名称" min-width="150" />
      <el-table-column v-if="showCaseResponsible" prop="responsibleDisplayName" label="一级任务负责人" width="130" />
      </template>
      </slot>
      <el-table-column label="操作" :width="caseActionLabel === '选择' ? 96 : 136" fixed="right"><template #default="{ row }"><TableRowActions><ActionButton :disabled="selectionDisabled" @click="emit('selectCase', row)">{{ caseActionLabel }}</ActionButton></TableRowActions></template></el-table-column>
    </el-table>
    <template v-else>
      <ActionButton v-if="!readOnly"   @click="emit('back')">返回一级任务</ActionButton>
      <div v-if="projectLayout && activeCase" class="finance-task-picker-summary">
        <div><el-tag size="small">投标</el-tag><strong>{{ activeCase.projectName || activeCase.caseName }}</strong><el-tag v-if="activeCase.status" size="small" :type="statusTagMeta('bid.case', activeCase.status).tone">{{ statusLabel('bid.case', activeCase.status) }}</el-tag></div>
        <p>一级任务：{{ activeCase.caseCode }}<template v-if="activeCase.responsibleDisplayName">　负责人：{{ activeCase.responsibleDisplayName }}</template></p>
      </div>
      <slot name="secondary-hint" />
      <el-table data-testid="finance-task-picker-secondary" v-loading="tasksLoading" :data="visibleTasks" row-key="taskId" :current-row-key="activeTaskId" :highlight-current-row="confirmTaskSelection" max-height="400" :empty-text="emptyTaskText" @row-click="inspectTask">
        <el-table-column v-if="confirmTaskSelection && !readOnly" label="选择" width="65"><template #default="{ row }"><el-radio :model-value="activeTaskId" :value="row.taskId" :aria-label="`查看节点：${row.taskName}`" @change="inspectTask(row)"><span /></el-radio></template></el-table-column>
        <slot name="task-columns">
        <template v-if="projectLayout">
          <el-table-column label="财务节点" min-width="210"><template #default="{ row }">
            <strong><slot name="task-name" :row="row">{{ row.taskDisplayName || row.taskName }}</slot></strong>
            <small class="finance-task-picker-case-name">{{ row.taskCode }}</small>
          </template></el-table-column>
          <el-table-column label="主营进度" width="120"><template #default="{ row }">{{ statusLabel('bid.tenderTask', row.status) }}</template></el-table-column>
          <el-table-column label="负责人" min-width="125"><template #default="{ row }">{{ row.responsibleDisplayName || '—' }}</template></el-table-column>
          <el-table-column label="关联条件" min-width="230"><template #default="{ row }">
            {{ row.selectionDisabledReason || '可关联' }}
            <ActionButton tag="a" v-if="row.originalRecordHref" :href="row.originalRecordHref">查看原单</ActionButton>
          </template></el-table-column>
        </template>
        <template v-else>
        <el-table-column prop="taskCode" label="二级任务编号" min-width="140" />
        <el-table-column label="二级任务名称" min-width="220"><template #default="{ row }"><slot name="task-name" :row="row">{{ row.taskDisplayName || row.taskName }}</slot></template></el-table-column>
        <el-table-column prop="projectName" label="项目名称" min-width="170" />
        <el-table-column prop="responsibleDisplayName" label="负责人" :width="showCaseResponsible ? 130 : undefined" :min-width="showCaseResponsible ? undefined : 130" />
        </template>
        </slot>
        <el-table-column v-if="!hideTaskHints && !projectLayout && tasks.some(row => row.selectionDisabledReason)" label="办理提示" min-width="240"><template #default="{ row }"><span>{{ row.selectionDisabledReason }}</span><ActionButton tag="a" v-if="row.originalRecordHref" :href="row.originalRecordHref">查看原单</ActionButton></template></el-table-column>
        <el-table-column v-if="!confirmTaskSelection" label="操作" width="96" fixed="right"><template #default="{ row }"><TableRowActions><ActionButton :disabled="selectionDisabled || !!row.selectionDisabledReason" @click="emit('selectTask', row)">选择</ActionButton></TableRowActions></template></el-table-column>
      </el-table>
      <el-collapse v-if="projectLayout" v-model="expanded" class="finance-task-picker-details">
        <el-collapse-item title="主营任务节点与进度" name="progress">
          <TaskNodeSummaryTable v-loading="tasksLoading" :rows="projectTaskSummaryRows" layout="progress" empty-text="暂无任务节点" />
        </el-collapse-item>
        <el-collapse-item :title="selectedTask ? '当前节点的关联单据' : '选择节点后查看关联单据'" name="record" :disabled="!selectedTask">
          <ActionButton tag="a" v-if="selectedTask?.originalRecordHref" :href="selectedTask.originalRecordHref">打开已关联单据</ActionButton>
          <span v-else>{{ selectedTask?.selectionDisabledReason || '当前节点暂无占用单据' }}</span>
        </el-collapse-item>
      </el-collapse>
      <slot name="secondary-details" />
    </template>
    <template v-if="showFooter" #footer>
      <el-pagination v-if="pagination && !readOnly" :current-page="pagination.page" :page-size="pagination.pageSize" :total="pagination.total"
        :page-sizes="[20, 50, 100]" :disabled="refreshing" layout="total, sizes, prev, pager, next"
        @update:current-page="!refreshing && changePage($event)" @update:page-size="!refreshing && changePageSize($event)" />
      <div v-if="confirmSelection || projectLayout" class="finance-task-picker-actions button-group">
        <el-button @click="emit('update:modelValue', false)">{{ readOnly ? '关闭' : '取消' }}</el-button>
        <el-button v-if="confirmTaskSelection && secondary && !readOnly" type="primary" :loading="selectionDisabled" :disabled="associationDisabled" @click="associateTask">关联此任务</el-button>
      </div>
    </template>
  </el-dialog>
</template>
