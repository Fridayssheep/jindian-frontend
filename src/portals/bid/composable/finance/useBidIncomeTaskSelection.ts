import type { TaskRegistrationAvailability } from '../../../../shared/types/finance/TaskRegistrationBinding'
import { getTaskRegistrationAvailability } from '../../services/finance/taskRegistration'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { computed, ref, unref, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { ElMessage, ElMessageBox } from 'element-plus'
import type * as apiTypesTaskTenderTaskTypes from '../../services/task/tenderTaskTypes'
import type { bindBidFinanceCommands } from '../../services/financeWorkflowAdapter'
import type { BidIncomeForm, BidIncomeAllocation } from '../../types/finance/IncomeRegistrationTypes'
import { getGeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi'
import { financeTaskRegistrationContextRequired, isFinanceTaskSelectableForRegistration } from '../../../../shared/mappings/FinanceRelationshipMapping'

/** 投标收款任务与分账选择。与共享任务选择 UI 分开维护门户适用规则。 */
export function useBidIncomeTaskSelection(options: {
  api: Pick<ReturnType<typeof bindBidFinanceCommands>, 'getInternalTaskFinanceRelationships' | 'hasInternalSession' | 'listInternalTenderCaseTasks' | 'listInternalTenderCases'>
  currentRecordId: Readonly<Ref<string>>; form: BidIncomeForm; taskSelectionTouched: Ref<boolean>; authorizedDepartmentId: Readonly<Ref<string>>
  rememberCaseTasks: (rows: apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow[]) => void
}) {
  const { api, form, taskSelectionTouched, authorizedDepartmentId, rememberCaseTasks } = options
  async function changeSplit(value:boolean){
    if(!value&&form.allocations.length>1){try{await ElMessageBox.confirm('取消分账将清空当前分账明细，请重新选择单个任务。','取消分账',{type:'warning'})}catch{return}taskSelectionTouched.value=true;form.allocations=[]}
    form.split=value
  }
  type TaskLevel='PRIMARY'|'SECONDARY'
  const chooser=ref(false), replacing=ref(-1), taskFilter=ref(''), chooserLevel=ref<TaskLevel>('PRIMARY')
  const selectedCase=ref<apiTypesTaskTenderTaskTypes.InternalTenderCaseOverview|null>(null)
  const childTasks=ref<apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow[]>([])
  const childTaskListLoading=ref(false)
  const duplicatedChildTaskNames=computed(()=>{
    const counts=new Map<string,number>()
    childTasks.value.forEach(task=>{const name=(task.taskName||'').trim();if(name)counts.set(name,(counts.get(name)||0)+1)})
    return [...counts.entries()].filter(([,count])=>count>1).map(([name])=>name)
  })
  const cases=useQuery({queryKey:['internal','income','case-options'],queryFn:async()=>{
    const all:apiTypesTaskTenderTaskTypes.InternalTenderCaseOverview[]=[];let current=1
    while(true){const result=await api.listInternalTenderCases({page:current,pageSize:100});all.push(...result.items);if(all.length>=result.total||!result.items.length)break;current++}return all
  },enabled:computed(()=>api.hasInternalSession.value&&chooser.value),retry:false})
  const childTaskFinanceContextsQuery=useQuery<Record<string,string|undefined>,Error>({
    queryKey:computed(()=>['internal','tender','finance-selectable-task-contexts','RECEIPT',childTasks.value.map(task=>task.taskId)]),
    queryFn:async()=>Object.fromEntries(await Promise.all(childTasks.value.map(async task=>{
      if(!financeTaskRegistrationContextRequired({secondaryTaskType:task.taskType,registrationKind:'RECEIPT'}))return [task.taskId,undefined] as const
      try{
        if(task.taskType==='BOND_PAYMENT'){
          const context=await api.getInternalTaskFinanceRelationships(task.taskId)
          return [task.taskId,context.bondTypeCode||undefined] as const
        }
        if(task.taskType==='GENERAL'){
          const definition=await getGeneralTenderTaskDefinition(task.taskId)
          return [task.taskId,definition.financeRequirement==='INCOME'?definition.financeScenarioCode||undefined:undefined] as const
        }
      }catch{
        // 场景读取失败时不把任务错误地当作可绑定任务。
      }
      return [task.taskId,undefined] as const
    }))),
    enabled:computed(()=>api.hasInternalSession.value&&chooser.value&&Boolean(selectedCase.value?.caseId)&&childTasks.value.length>0),retry:false,
  })
  const availability = useQuery<TaskRegistrationAvailability[], Error>({
    queryKey: computed(() => ['internal', 'finance', 'task-registration-availability', authorizedDepartmentId.value, options.currentRecordId.value, childTasks.value.map(task => task.taskId), internalAuthorizationKey()]),
    queryFn: () => getTaskRegistrationAvailability(childTasks.value.map(task => task.taskId), authorizedDepartmentId.value, options.currentRecordId.value),
    enabled: computed(() => api.hasInternalSession.value && chooser.value && childTasks.value.length > 0), retry: false,
  })
  function originalRecordHref(taskId: string): string | undefined {
    const row = availability.data.value?.find((item: TaskRegistrationAvailability) => item.taskId === taskId)
    return row?.recordId && row.recordKind ? `#/finance/${row.recordKind === 'INCOME' ? 'income-registrations' : 'payment-requests'}/${encodeURIComponent(row.recordId)}` : undefined
  }
  function occupiedReason(taskId: string): string | undefined {
    const row = availability.data.value?.find((item: TaskRegistrationAvailability) => item.taskId === taskId)
    return row?.selectable ? undefined : row?.disabledReason || (availability.error.value ? '任务占用状态读取失败，请刷新后重试' : '正在核对任务占用状态')
  }
  const childTaskFinanceContexts=computed(()=>childTaskFinanceContextsQuery.data.value||{})
  const childTasksLoading=computed(()=>childTaskListLoading.value||childTaskFinanceContextsQuery.isLoading.value||childTaskFinanceContextsQuery.isFetching.value)
  const candidates=computed(()=>(cases.data.value||[]).filter((c:apiTypesTaskTenderTaskTypes.InternalTenderCaseOverview)=>
    (!authorizedDepartmentId.value || !c.departmentId || c.departmentId===authorizedDepartmentId.value) &&
    (!taskFilter.value||`${c.caseName} ${c.caseCode} ${c.projectName||''}`.toLowerCase().includes(taskFilter.value.trim().toLowerCase()))))
  const selectableChildTasks=computed(()=>childTasksLoading.value?[]:childTasks.value.filter(task=>isFinanceTaskSelectableForRegistration({
    secondaryTaskType:task.taskType,
    taskContextCode:childTaskFinanceContexts.value[task.taskId],
    registrationKind:'RECEIPT',
    blocked:task.blocked,
    taskStatus:task.status,
  })).map(task => ({ ...task, selectionDisabledReason: occupiedReason(task.taskId), originalRecordHref: originalRecordHref(task.taskId) })))
  const filteredSelectableChildTasks=computed(()=>selectableChildTasks.value.filter(task=>
    !taskFilter.value||`${task.taskCode} ${task.taskName} ${task.projectName||''}`.toLowerCase().includes(taskFilter.value.trim().toLowerCase()),
  ))
  const unresolvedChildTaskContextCount=computed(()=>{
    if(childTaskFinanceContextsQuery.isLoading.value||childTaskFinanceContextsQuery.isFetching.value)return 0
    return childTasks.value.filter(task=>
      financeTaskRegistrationContextRequired({secondaryTaskType:task.taskType,registrationKind:'RECEIPT'})
      &&!childTaskFinanceContexts.value[task.taskId],
    ).length
  })
  function chooseTask(index=-1,level:TaskLevel='PRIMARY'){
    replacing.value=index;chooserLevel.value=level;taskFilter.value='';selectedCase.value=null;childTasks.value=[];chooser.value=true
    if(level==='SECONDARY')void openRowCase(index)
  }
  async function openRowCase(index:number){
    const row=form.allocations[index]
    // 还没有一级任务时，二级任务选择回到“先选一级任务”的同一入口。
    if(!row?.caseId){chooserLevel.value='PRIMARY';return}
    try{
      const loaded=cases.data.value?.length?cases.data.value:(await unref(cases.refetch)()).data||[]
      const current=loaded.find((item:apiTypesTaskTenderTaskTypes.InternalTenderCaseOverview)=>item.caseId===row.caseId)
      if(!current){chooserLevel.value='PRIMARY';return}
      await selectCase(current)
    }catch(cause){ElMessage.error(cause instanceof Error?cause.message:'二级任务读取失败，请重试')}
  }
  async function selectCase(c:apiTypesTaskTenderTaskTypes.InternalTenderCaseOverview){
    selectedCase.value=c
    childTasks.value=[]
    childTaskListLoading.value=true
    try { childTasks.value=await api.listInternalTenderCaseTasks(c.caseId); rememberCaseTasks(childTasks.value) }
    catch (cause) { ElMessage.error(cause instanceof Error?cause.message:'二级任务读取失败，请重试') }
    finally { childTaskListLoading.value=false }
  }
  function refreshTaskChooser(){
    void unref(availability.refetch)()
    if(selectedCase.value)void selectCase(selectedCase.value)
    else void unref(cases.refetch)()
  }
  function selectTask(task:apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow){
    if (occupiedReason(task.taskId)) { ElMessage.warning(occupiedReason(task.taskId)!); return }
    const c=selectedCase.value
    if(!c)return
    if(!isFinanceTaskSelectableForRegistration({secondaryTaskType:task.taskType,taskContextCode:childTaskFinanceContexts.value[task.taskId],registrationKind:'RECEIPT',blocked:task.blocked,taskStatus:task.status}))return
    if(form.allocations.some((l,i)=>l.taskId===task.taskId&&i!==replacing.value)){ElMessage.warning('该二级任务已关联');return}
    taskSelectionTouched.value=true
    const existing=replacing.value>=0?form.allocations[replacing.value]:undefined
    if(chooserLevel.value==='SECONDARY'&&existing){
      // 只替换二级任务，保留该行已选的一级任务归属。
      existing.taskId=task.taskId;existing.taskName=task.taskName;existing.taskType=task.taskType;existing.requiredTask=task.requiredTask
    }else{
      const line:BidIncomeAllocation={caseId:c.caseId,caseCode:c.caseCode,caseName:c.caseName||c.caseCode,projectName:c.projectName||task.projectName||'',responsibleName:c.responsibleDisplayName||'未提供',amount:form.split?null:form.amount,interestAmount:form.split?null:form.interestAmount,taskId:task.taskId,taskName:task.taskName,taskType:task.taskType,requiredTask:task.requiredTask}
      if(replacing.value>=0)form.allocations.splice(replacing.value,1,line);else if(form.split)form.allocations.push(line);else form.allocations=[line]
    }
    chooser.value=false; selectedCase.value=null; childTasks.value=[]
  }
  function backToCases(){selectedCase.value=null;childTasks.value=[]}
  function clearAllocationTask(index:number,level:TaskLevel){
    const row=form.allocations[index]
    if(!row)return
    taskSelectionTouched.value=true
    if(level==='PRIMARY'){row.caseId='';row.caseCode='';row.caseName='';row.projectName='';row.responsibleName='';row.taskId='';row.taskName='';row.taskType=''}
    else{row.taskId='';row.taskName='';row.taskType=''}
  }
  function removeAllocation(index:number){ if(index>=0 && index<form.allocations.length){taskSelectionTouched.value=true;form.allocations.splice(index,1)} }
  return {
    changeSplit,
    chooser,
    selectedCase,
    childTasks,
    childTaskListLoading,
    duplicatedChildTaskNames,
    cases,
    childTaskFinanceContextsQuery,
    childTaskFinanceContexts,
    childTasksLoading,
    candidates,
    selectableChildTasks,
    filteredSelectableChildTasks,
    unresolvedChildTaskContextCount,
    chooseTask,
    openRowCase,
    selectCase,
    refreshTaskChooser,
    selectTask,
    backToCases,
    clearAllocationTask,
    removeAllocation,
    taskFilter,
  }
}
