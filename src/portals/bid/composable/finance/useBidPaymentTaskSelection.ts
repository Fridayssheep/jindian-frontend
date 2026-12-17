import type { TaskRegistrationAvailability } from '../../../../shared/types/finance/TaskRegistrationBinding'
import { getTaskRegistrationAvailability } from '../../services/finance/taskRegistration'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { computed, ref, unref, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from 'vue-query'
import { ElMessage } from 'element-plus'
import { getInternalTaskFinanceRelationships } from '../../services/finance/taskContext'
import { listInternalTenderCases, listInternalTenderCaseTasks } from '../../services/task/tenderTasks'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { type InternalFinanceSubject, type InternalFinanceWorkflow } from '../../services/finance/types'
import { type InternalTenderCaseOverview, type InternalTenderWorkTaskRow } from '../../services/task/tenderTaskTypes'
import { getGeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi'
import { financeTaskRegistrationContextRequired, isFinanceTaskSelectableForRegistration } from '../../../../shared/mappings/FinanceRelationshipMapping'
import type { BoundFeeLine } from '../../types/finance/PaymentRequestCreationTypes'

export function useBidPaymentTaskSelection(options: {
  kind: Readonly<Ref<'PAYMENT' | 'INCOME'>>
  departmentId: Readonly<Ref<string>>
  editable: Readonly<Ref<boolean>>
  clearClaimBinding(line: BoundFeeLine): void
  canSelect: Readonly<Ref<boolean>>
  creating: Readonly<Ref<boolean>>
  touched: Ref<boolean>
  record: Readonly<Ref<InternalFinanceWorkflow | undefined>>
  subjects: () => InternalFinanceSubject[] | undefined
  form: { departmentId: string; subjectId: string; financeCategory: string; financeSubcategory: string; feeLines: BoundFeeLine[] }
}) {
  const route = useRoute()
  const { kind, departmentId: authorizedDepartmentId, editable: isEditableForm, canSelect: canEditPaymentTaskSelection,
    creating, touched: paymentTaskSelectionTouched, record, subjects, form } = options
  const chooser = ref(false)
  const selectableTasksQuery = useQuery({ queryKey: computed(() => ['internal', 'tender', 'finance-selectable-cases', authorizedDepartmentId.value]), queryFn: () => listInternalTenderCases({ page: 1, pageSize: 100 }), enabled: computed(() => isEditableForm.value && chooser.value && Boolean(authorizedDepartmentId.value)), retry: false })
  const selectedCase = ref<InternalTenderCaseOverview | null>(null)
  const childTasks = ref<InternalTenderWorkTaskRow[]>([])
  const childTaskListLoading = ref(false)
  const replacingLine = ref<any>(null)
  let childLoadVersion = 0
  const taskFilter = ref('')
  const taskRegistrationKind = computed(() => kind.value === 'PAYMENT' ? 'PAYMENT' as const : 'RECEIPT' as const)
  const childTaskFinanceContextsQuery = useQuery<Record<string, string | undefined>, Error>({
    queryKey: computed(() => ['internal', 'tender', 'finance-selectable-task-contexts', taskRegistrationKind.value, childTasks.value.map(task => task.taskId)]),
    queryFn: async () => Object.fromEntries(await Promise.all(childTasks.value.map(async task => {
      if (!financeTaskRegistrationContextRequired({ secondaryTaskType: task.taskType, registrationKind: taskRegistrationKind.value }))
        return [task.taskId, undefined] as const
      try {
        if (task.taskType === 'BOND_PAYMENT') {
          const context = await getInternalTaskFinanceRelationships(task.taskId)
          return [task.taskId, context.bondTypeCode || undefined] as const
        }
        if (task.taskType === 'GENERAL') {
          const definition = await getGeneralTenderTaskDefinition(task.taskId)
          const expectedRequirement = taskRegistrationKind.value === 'PAYMENT' ? 'PAYMENT' : 'INCOME'
          return [task.taskId, definition.financeRequirement === expectedRequirement ? definition.financeScenarioCode || undefined : undefined] as const
        }
      } catch {
        // 场景读取失败时不把任务错误地当作可绑定任务。
      }
      return [task.taskId, undefined] as const
    }))),
    enabled: computed(() => hasInternalSession.value && chooser.value && Boolean(selectedCase.value?.caseId) && childTasks.value.length > 0),
    retry: false,
  })
  const availability = useQuery<TaskRegistrationAvailability[], Error>({
    queryKey: computed(() => ['internal', 'finance', 'task-registration-availability', authorizedDepartmentId.value, record.value?.id || '', childTasks.value.map(task => task.taskId), internalAuthorizationKey()]),
    queryFn: () => getTaskRegistrationAvailability(childTasks.value.map(task => task.taskId), authorizedDepartmentId.value, record.value?.id),
    enabled: computed(() => hasInternalSession.value && chooser.value && childTasks.value.length > 0), retry: false,
  })
  function originalRecordHref(taskId: string): string | undefined {
    const row = availability.data.value?.find((item: TaskRegistrationAvailability) => item.taskId === taskId)
    return row?.recordId && row.recordKind ? `#/finance/${row.recordKind === 'INCOME' ? 'income-registrations' : 'payment-requests'}/${encodeURIComponent(row.recordId)}` : undefined
  }
  function occupiedReason(taskId: string): string | undefined {
    const row = availability.data.value?.find((item: TaskRegistrationAvailability) => item.taskId === taskId)
    return row?.selectable ? undefined : row?.disabledReason || (availability.error.value ? '任务占用状态读取失败，请刷新后重试' : '正在核对任务占用状态')
  }
  const childTaskFinanceContexts = computed(() => childTaskFinanceContextsQuery.data.value || {})
  const childTasksLoading = computed(() => childTaskListLoading.value || childTaskFinanceContextsQuery.isLoading.value || childTaskFinanceContextsQuery.isFetching.value)
  const selectableChildTasks = computed(() => childTasksLoading.value ? [] : childTasks.value.filter(task =>
    (!authorizedDepartmentId.value || task.departmentId === authorizedDepartmentId.value)
    && isFinanceTaskSelectableForRegistration({
      secondaryTaskType: task.taskType,
      taskContextCode: childTaskFinanceContexts.value[task.taskId],
      registrationKind: taskRegistrationKind.value,
      blocked: task.blocked,
      taskStatus: task.status,
    })).map(task => ({ ...task, selectionDisabledReason: occupiedReason(task.taskId), originalRecordHref: originalRecordHref(task.taskId) })))
  const filteredSelectableChildTasks = computed(() => selectableChildTasks.value.filter(task =>
    !taskFilter.value || `${task.taskCode} ${task.taskName} ${task.projectName || ''}`.toLowerCase().includes(taskFilter.value.trim().toLowerCase()),
  ))
  const unresolvedChildTaskContextCount = computed(() => {
    if (childTaskFinanceContextsQuery.isLoading.value || childTaskFinanceContextsQuery.isFetching.value) return 0
    return childTasks.value.filter(task =>
      financeTaskRegistrationContextRequired({ secondaryTaskType: task.taskType, registrationKind: taskRegistrationKind.value })
      && !childTaskFinanceContexts.value[task.taskId],
    ).length
  })
  const selectableCases = computed(() => (selectableTasksQuery.data.value?.items || [])
    .filter((item: InternalTenderCaseOverview) => !authorizedDepartmentId.value || item.departmentId === authorizedDepartmentId.value)
    .filter((item: InternalTenderCaseOverview) => !taskFilter.value || `${item.caseCode} ${item.caseName || ''} ${item.projectName || ''}`.toLowerCase().includes(taskFilter.value.trim().toLowerCase())))
  function selectFeeTask(line: any, id: string) {
    const task = selectableChildTasks.value.find(item => item.taskId === id)
    if (!task) return
    if (occupiedReason(task.taskId)) { ElMessage.warning(occupiedReason(task.taskId)!); return }
    if (authorizedDepartmentId.value && task.departmentId !== authorizedDepartmentId.value) return
    if (line.taskId !== task.taskId) options.clearClaimBinding(line)
    line.caseId = task.caseId
    line.caseName = task.caseName || ''
    line.taskId = task.taskId
    line.taskType = task.taskType
    line.taskName = task.taskName || task.taskCode
    line.projectName = task.projectName || ''
    if (kind.value === 'PAYMENT' && creating.value) paymentTaskSelectionTouched.value = true
    // 任务只回填与顶部目标一致的部门；不得因任务所属部门静默切换表单/请求范围。
    form.departmentId = authorizedDepartmentId.value || form.departmentId
    if (!form.subjectId) {
      const payer = (subjects() || []).find((subject: InternalFinanceSubject) => subject.subjectType === 'TENDER_COMPANY') || subjects()?.[0]
      if (payer) form.subjectId = payer.subjectId
    }
  }
  async function loadSelectableChildTasks(caseId: string) {
    const version = ++childLoadVersion
    childTaskListLoading.value = true
    childTasks.value = []
    try {
      const rows = await listInternalTenderCaseTasks(caseId)
      if (version === childLoadVersion && chooser.value && selectedCase.value?.caseId === caseId) {
        childTasks.value = rows.filter(task => task.caseId === caseId)
      }
    } catch (cause) {
      if (version === childLoadVersion && chooser.value && selectedCase.value?.caseId === caseId) {
        ElMessage.error(cause instanceof Error ? cause.message : '二级任务读取失败，请重试')
      }
    } finally {
      if (version === childLoadVersion) childTaskListLoading.value = false
    }
  }
  async function openTaskChooser(line: any, mode: 'PRIMARY' | 'SECONDARY') {
    if (kind.value === 'PAYMENT') {
      if (!canEditPaymentTaskSelection.value) return
    } else if (route.query.taskId || record.value?.taskId) return
    replacingLine.value = line
    const version = ++childLoadVersion
    childTaskListLoading.value = false
    taskFilter.value = ''
    selectedCase.value = null
    childTasks.value = []
    chooser.value = true
    if (mode === 'SECONDARY' && line.caseId) {
      const currentCases = selectableTasksQuery.data.value?.items || (await unref(selectableTasksQuery.refetch)()).data?.items || []
      const currentCase = currentCases.find((item: InternalTenderCaseOverview) => item.caseId === line.caseId)
      if (currentCase && chooser.value && version === childLoadVersion) await chooseCase(currentCase)
    }
  }
  function clearFeeTask(line: BoundFeeLine, level: 'PRIMARY' | 'SECONDARY' = 'PRIMARY') {
    options.clearClaimBinding(line)
    if (level === 'PRIMARY') {
      line.caseId = undefined
      line.caseName = ''
      line.taskId = ''
      line.taskName = ''
      line.taskType = ''
      line.projectName = ''
      if (kind.value === 'PAYMENT' && creating.value) paymentTaskSelectionTouched.value = true
      return
    }
    line.taskId = ''
    line.taskName = ''
    line.taskType = ''
    if (kind.value === 'PAYMENT' && creating.value) paymentTaskSelectionTouched.value = true
  }
  async function chooseCase(item: InternalTenderCaseOverview) {
    if (!chooser.value || !replacingLine.value
      || (authorizedDepartmentId.value && item.departmentId !== authorizedDepartmentId.value)) return
    taskFilter.value = ''
    selectedCase.value = item
    await loadSelectableChildTasks(item.caseId)
  }
  function refreshTaskChooser() {
    void unref(availability.refetch)()
    if (selectedCase.value) void loadSelectableChildTasks(selectedCase.value.caseId)
    else void unref(selectableTasksQuery.refetch)()
  }
  function chooseChildTask(task: InternalTenderWorkTaskRow) {
    if (!chooser.value || task.caseId !== selectedCase.value?.caseId) return
    if (occupiedReason(task.taskId)) { ElMessage.warning(occupiedReason(task.taskId)!); return }
    if (!selectableChildTasks.value.some(item => item.taskId === task.taskId)) return
    if (replacingLine.value) selectFeeTask(replacingLine.value, task.taskId)
    chooser.value = false
    selectedCase.value = null
  }
  return { chooser, selectedCase, childTasks, taskFilter, selectableTasksQuery, childTasksLoading, selectableCases,
    filteredSelectableChildTasks, unresolvedChildTaskContextCount, openTaskChooser, clearFeeTask, chooseCase, refreshTaskChooser, chooseChildTask }
}
