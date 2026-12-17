<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import type { InternalTenderWorkTaskRow } from '../../../services/task/tenderTaskTypes'
import type { TenderTaskExecutorChange } from '../../../services/task/tenderTasks'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
  rows: Array<{ task: InternalTenderWorkTaskRow; statusLabel: string; disabledReason: string }>
  initialTaskId: string
  people: Array<{ accountId: string; displayName: string }>
  peopleLoading: boolean
  peopleError: string
  saving: boolean
  saveError: string
}>()
const emit = defineEmits<{
  save: [changes: TenderTaskExecutorChange[]]
  retryPeople: []
}>()

// 每次打开重新挂载。草稿和版本均绑定打开时的任务 ID。
const drafts = reactive(new Map(props.rows.map(({ task, disabledReason }) => [
  task.taskId, {
    selected: !disabledReason && task.taskId === props.initialTaskId,
    executorAccountId: task.executorAccountId || '',
  },
])))
const rows = props.rows.map(row => ({ ...row, draft: drafts.get(row.task.taskId)! }))
const selectableRows = rows.filter(row => !row.disabledReason)
const selectedRows = computed(() => selectableRows.filter(row => row.draft.selected))
const allSelected = computed(() => selectableRows.length > 0 && selectedRows.value.length === selectableRows.length)
const eligibleExecutors = computed(() => new Set(props.people.map(person => person.accountId)))
const changeRows = computed(() => selectedRows.value.filter(({ task, draft }) =>
  eligibleExecutors.value.has(draft.executorAccountId) && draft.executorAccountId !== (task.executorAccountId || ''),
))
const peopleUnavailable = computed(() => props.peopleLoading || !!props.peopleError)
const commonExecutor = ref('')
const applyHint = ref('')
const submitHint = ref('')
const showRowErrors = ref(false)
const tableRegion = ref<HTMLElement>()

function revealInitialTask() {
  tableRegion.value?.querySelector('[data-initial-task]')?.scrollIntoView({ block: 'nearest' })
}

function setAll(value: unknown) {
  for (const { draft } of selectableRows) draft.selected = value === true
  applyHint.value = ''
  submitHint.value = ''
}

function setSelected(draft: { selected: boolean }, value: unknown) {
  draft.selected = value === true
  applyHint.value = ''
  submitHint.value = ''
}

function setExecutor(taskId: string, value: string | undefined) {
  const draft = drafts.get(taskId)
  if (!draft || draft.executorAccountId === (value || '')) return
  draft.executorAccountId = value || ''
  setSelected(draft, true)
}

function applyCommonExecutor() {
  if (!selectedRows.value.length) {
    applyHint.value = '请先勾选需要分配的任务。'
    return
  }
  if (!eligibleExecutors.value.has(commonExecutor.value)) {
    applyHint.value = '请选择要统一设置的执行人。'
    return
  }
  for (const { draft } of selectedRows.value) draft.executorAccountId = commonExecutor.value
  applyHint.value = ''
  submitHint.value = ''
}

function executorError(accountId: string) {
  if (!accountId) return '请选择执行人'
  return eligibleExecutors.value.has(accountId) ? '' : '该执行人当前不可选，请重新选择'
}

async function submit() {
  if (props.saving || peopleUnavailable.value) return
  submitHint.value = ''
  if (!selectedRows.value.length) {
    submitHint.value = '请先勾选需要分配的任务。'
    return
  }
  showRowErrors.value = true
  if (selectedRows.value.some(({ draft }) => executorError(draft.executorAccountId))) {
    submitHint.value = '请检查表中标出的任务，为每个已选任务指定有效执行人。'
    await nextTick()
    tableRegion.value?.querySelector('.batch-assignment-row-error')?.scrollIntoView({ block: 'nearest' })
    return
  }
  if (!changeRows.value.length) {
    submitHint.value = '所选任务的执行人均未变化，没有需要提交的分配或调整。'
    return
  }
  emit('save', changeRows.value.map(({ task, draft }) => ({
    taskId: task.taskId,
    version: task.version,
    executorAccountId: draft.executorAccountId,
  })))
}
</script>

<template>
  <el-dialog
    v-model="open"
    title="批量分配二级任务"
    width="min(960px, 95vw)"
    top="min(8vh, 72px)"
    :show-close="!saving"
    :close-on-click-modal="!saving"
    :close-on-press-escape="!saving"
    @opened="revealInitialTask"
  >
    <div class="batch-assignment-toolbar">
      <el-select
        v-model="commonExecutor"
        aria-label="统一分配执行人"
        placeholder="选择统一执行人"
        filterable
        clearable
        :loading="peopleLoading"
        :disabled="saving || peopleUnavailable"
        @change="applyHint = ''"
      >
        <el-option v-for="person in people" :key="person.accountId" :label="person.displayName" :value="person.accountId" />
      </el-select>
      <el-button :disabled="saving || peopleUnavailable" @click="applyCommonExecutor">应用到已选任务</el-button>
      <span v-if="applyHint" role="status" class="batch-assignment-message">{{ applyHint }}</span>
    </div>
    <div v-if="peopleError" class="batch-assignment-message" role="alert">
      部门人员读取失败。{{ peopleError }}
      <ActionButton :loading="peopleLoading" @click="emit('retryPeople')">重试</ActionButton>
    </div>
    <div ref="tableRegion" class="batch-assignment-table-region" tabindex="0" aria-label="任务分配明细">
      <table class="batch-assignment-table" aria-label="任务分配明细">
        <thead>
          <tr>
            <th scope="col">
              <el-checkbox
                aria-label="全选可分配任务"
                :model-value="allSelected"
                :indeterminate="selectedRows.length > 0 && !allSelected"
                :disabled="saving || !selectableRows.length"
                @change="setAll"
              />
            </th>
            <th scope="col">二级任务</th>
            <th scope="col">当前状态</th>
            <th scope="col">当前执行人</th>
            <th scope="col">分配给</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ task, statusLabel, disabledReason, draft } in rows" :key="task.taskId" :data-initial-task="task.taskId === initialTaskId ? '' : null">
            <td>
              <el-checkbox
                :aria-label="`选择${task.taskName}`"
                :model-value="draft.selected"
                :disabled="saving || !!disabledReason"
                @change="setSelected(draft, $event)"
              />
            </td>
            <th scope="row">
              {{ task.taskName }}
              <span class="batch-assignment-code">{{ task.taskCode }}</span>
            </th>
            <td>{{ statusLabel }}</td>
            <td>{{ task.executorDisplayName || (task.executorAccountId ? '姓名待确认' : '未分配') }}</td>
            <td class="batch-assignment-target">
              <el-select
                :model-value="draft.executorAccountId"
                :aria-label="`${task.taskName}分配给`"
                placeholder="选择执行人"
                filterable
                clearable
                :disabled="saving || peopleUnavailable || !!disabledReason"
                :aria-invalid="showRowErrors && draft.selected && !!executorError(draft.executorAccountId)"
                @update:model-value="setExecutor(task.taskId, $event)"
              >
                <el-option
                  v-if="task.executorAccountId && !eligibleExecutors.has(task.executorAccountId)"
                  :label="task.executorDisplayName || '当前执行人'"
                  :value="task.executorAccountId"
                  disabled
                />
                <el-option v-for="person in people" :key="person.accountId" :label="person.displayName" :value="person.accountId" />
              </el-select>
              <span v-if="disabledReason" class="batch-assignment-reason">{{ disabledReason }}</span>
              <span v-else-if="showRowErrors && draft.selected && executorError(draft.executorAccountId)" class="batch-assignment-row-error">
                {{ executorError(draft.executorAccountId) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template #footer>
      <p v-if="submitHint || saveError" role="alert" class="batch-assignment-message batch-assignment-submit-error">{{ submitHint || saveError }}</p>
      <div class="batch-assignment-footer">
        <span aria-live="polite">已选 {{ selectedRows.length }} 项，本次将分配或调整 <strong>{{ changeRows.length }}</strong> 项</span>
        <div class="batch-assignment-actions button-group">
          <el-button :disabled="saving" @click="open = false">取消</el-button>
          <el-button type="primary" :loading="saving" :disabled="peopleUnavailable" @click="submit">确认批量分配</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./BatchTaskAssignmentDialog.scss"></style>
