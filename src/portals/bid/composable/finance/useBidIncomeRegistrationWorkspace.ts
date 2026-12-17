import { selectedBusinessDepartment } from '../../services/http/client'
import { localDateTimeInput, serverNow } from '../../../../shared/services/serverClock'
import { financeConfirmationDocumentEvidence } from '../../../../shared/mappings/financeDocumentEvidence'
import { createUuid } from '../../../../shared/createUuid'
import { isBusinessUploadCancelled } from '../../../../shared/services/documents/businessDocumentUploadCoordinator'
import { isRetiredIncomeRecord, financeBusinessType } from '../../../../shared/mappings/financeRecordPresentation'
import type { BusinessAttachmentFile } from '../../../../shared/services/documents/businessFileSelection'
import type { FinanceSubjectDictionaryItem } from '../../../../shared/types/finance/FinanceSubjects'
import { useFinanceSubjectSelection } from '../../../../shared/composable/finance/useFinanceSubjectSelection'
import { focusFirstFormError, useFormSubmitValidation, createFormRowKey, type FormFieldErrors } from '../../../../shared/composable/useFormSubmitValidation'
import { registeredBankCounterparty, financeCashConfirmationIssue, financeCashConfirmationFieldErrors, financeCashConfirmationResourceIssue } from '../../../../shared/mappings/financeCashConfirmation'
import type { IncomeReceiptAttachment } from '../../services/finance/registrations'
import type { FinanceConfirmationEvidence } from '../../../../shared/types/finance/FinancePaymentConfirmation'
import { getInternalDepartmentMaintenanceContext, listInternalSubjects, saveDepartmentBankAccount, savePartyBankAccount, type InternalPartyBankAccountDirectory } from '../../services/finance/directory'
import { maskFinanceAccountNumber } from '../../../../shared/mappings/financePayee'
import { financeBankAccountIssue, normalizeBankAccountNumber } from '../../../../shared/mappings/financeBankAccount'
import type { IncomeBankAccountCreateInput, IncomeRegistrationBankFields } from '../../../../shared/types/finance/IncomeRegistrationFormTypes'
import type { AccountSetBankAccountContext } from '../../../../shared/types/finance/AccountSetManagementTypes'
import { useBidIncomeTaskSelection } from './useBidIncomeTaskSelection'
import { useBidFinanceApplicantRepair } from './useBidFinanceApplicantRepair'
import { useBidRegistrationContext } from './useBidRegistrationContext'
import { saveFinanceRegistration } from '../../../../shared/services/finance/saveFinanceRegistration'
import { useBidIncomeRecordPresentation } from './useBidIncomeRecordPresentation'
import { useBidIncomeRules } from './useBidIncomeRules'
import type { BidIncomeAllocation, BidIncomeForm } from '../../types/finance/IncomeRegistrationTypes'
import { bidIncomeArrivalIssue } from '../../types/finance/IncomeRegistrationTypes'
import { useBidWorkspace } from '../../services/useBidWorkspace'
import { useBidIncomeAttachments } from './useBidIncomeAttachments'
import { computed, reactive, ref, toRefs, watch, unref, onBeforeUnmount, nextTick } from 'vue'
import { useQuery, useQueryClient, useMutation } from 'vue-query'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import type * as apiTypesFinanceTypes from '../../services/finance/types'
import type * as apiTypesTaskTenderTaskTypes from '../../services/task/tenderTaskTypes'
import type * as apiTypesFinanceDirectory from '../../services/finance/directory'
import { bindBidFinanceCommands, type BidFinanceFlows } from '../../services/financeWorkflowAdapter'
import { useFinanceDictionaries } from '../../services/useFinanceDictionaries'
import { getGeneralTenderTaskDefinition, type GeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi'
import { financeWorkflowStatusLabel, financeWorkflowStatusOptions, financeWorkflowStatusTone } from '../../services/financeWorkflowStatus'
import { isFinanceAccountShareRevokedError } from '../../../../shared/services/finance/accountShareError'

import { financeMappingAmountEntrySubmissionBlock, financeTaskClassificationSubmissionBlock, resolveFinanceTaskParticipant } from '../../../../shared/mappings/FinanceRelationshipMapping';
import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus/index'

/** 投标门户的表单、来源与办理编排；共享生命周期通过 flows 注入。 */
export function useBidIncomeRegistrationWorkspace(props: { flows: BidFinanceFlows }) {
  const api = bindBidFinanceCommands(props.flows)
  const dictionaries = useFinanceDictionaries()
  const financeSubjects = useFinanceSubjectSelection(dictionaries.items, computed(() => dictionaries.query.error.value ? '财务科目未加载成功，请刷新后重试' : dictionaries.query.isLoading.value ? '正在加载财务科目，请稍后重试' : ''))
  const route=useRoute(), router=useRouter(), client=useQueryClient()
  const base='/finance/income-registrations'
  const id=computed(()=>String(route.query.record||route.params.id||''))
  type IncomeActionMode='view'|'edit'|'submit'|'approve'|'return'|'income-confirm'|'external-complete'
  const incomeActionModes=new Set<IncomeActionMode>(['view','edit','submit','approve','return','income-confirm','external-complete'])
  const actionMode=computed<IncomeActionMode>(()=>{const requested=typeof route.query.action==='string'?route.query.action:'view';return incomeActionModes.has(requested as IncomeActionMode)?requested as IncomeActionMode:'view'})
  const returnFrom=computed(()=>typeof route.query.returnFrom==='string'?route.query.returnFrom:'')
  const mode=computed(()=>route.path===base+'/new'?'form':route.path===base||route.path===base+'/data'||id.value?'mine':'form')
  const isList=computed(()=>mode.value!=='form')
  const isActionDialog=computed(()=>isList.value&&Boolean(id.value)&&actionMode.value!=='edit')
  const isStandaloneAction=computed(()=>isList.value&&Boolean(id.value)&&actionMode.value==='edit')
  const recordDialogOpen=computed({get:()=>isActionDialog.value,set:(open:boolean)=>{if(!open)closeRecordDialog()}})
  const recordQuery=props.flows.INCOME.recordQuery
  const record=computed(()=>recordQuery.data.value)
  const { query: incomeContext, context: registrationContext } = useBidRegistrationContext(props.flows.INCOME.authorizationKey, computed(() => !id.value))
  const canCreateIncomeRecord = computed(() => registrationContext.value?.allowedActions?.includes('CREATE_INCOME_RECORD') === true)
  const entryTaskId=computed(()=>record.value?.taskId || (!id.value&&typeof route.query.taskId==='string'?route.query.taskId:''))
  const taskSelectionTouched=ref(false)
  function fresh():BidIncomeForm{return {subjectId:'',departmentId:'',typeCode:'OTHER_INCOME',linkedTask:false,split:false,entrusted:null,remitterName:'',remitterBankCity:'',remitterBankName:'',receiptRemark:'',remitterBankCard:'',remitterAccountReferenceId:'',remitterAccountVersion:null,remitterCustomerId:'',accountReferenceId:'',accountName:'',maskedAccountNumber:'',bankName:'',amount:null,interestAmount:null,remark:'',allocations:[]}}
  const form=reactive(fresh())
  watch([()=>financeSubjects.selection.primaryCode,()=>financeSubjects.selection.secondaryCode,()=>form.amount],()=>{if(!id.value&&!form.linkedTask&&financeSubjects.selection.primaryCode==='FINANCE_EXPENSE'&&financeSubjects.selection.secondaryCode==='FINANCE_EXPENSE_02')form.interestAmount=form.amount})

  const incomeTrustorId=ref(''), incomeTrusteeId=ref('')
  const subjects=useQuery({queryKey:['internal','finance','subjects'],queryFn:api.listInternalFinanceSubjects,enabled:api.hasInternalSession,retry:false})
  const delegationSubjects=useQuery<apiTypesFinanceTypes.InternalFinanceSubject[],Error>({queryKey:['internal','income','delegation-subjects'],queryFn:()=>listInternalSubjects(),enabled:api.hasInternalSession,retry:false})
  const selectedIncomeAgent=computed<{id:string;name:string}|undefined>(()=>{
    const selectedId=incomeTrusteeId.value
    if(!selectedId)return undefined
    const selected=[...(delegationSubjects.data.value||[]),...(subjects.data.value||[])].find(subject=>subject.subjectId===selectedId)
    const taskAgent=resolveFinanceTaskParticipant(incomeMappingTaskContext.value?.participants,'AGENT')?.party
    return {id:selectedId,name:selected?.subjectName
      ||(taskAgent?.id===selectedId?taskAgent.name:'')
      ||(record.value?.details.agentSubjectId===selectedId?String(record.value.details.agentSubjectName||''):'')||'所选品牌'}
  })
  const sourceTaskId=computed(()=>form.allocations.find(line=>line.taskId)?.taskId
    ||(taskSelectionTouched.value?'':entryTaskId.value))
  const recordTaskSelectionUnchanged=computed(()=>{
    const row=record.value
    if(!row)return true
    const storedAllocations=Array.isArray(row.details.allocations)?row.details.allocations:[]
    const storedIds=new Set<string>(storedAllocations.map((line:{taskId?:string})=>line.taskId).filter((taskId:unknown):taskId is string=>typeof taskId==='string'&&Boolean(taskId)))
    if(row.taskId)storedIds.add(row.taskId)
    const currentIds=new Set(form.allocations.map(line=>line.taskId).filter((taskId):taskId is string=>Boolean(taskId)))
    if(sourceTaskId.value)currentIds.add(sourceTaskId.value)
    return storedIds.size===currentIds.size&&[...storedIds].every(taskId=>currentIds.has(taskId))
  })
  watch([()=>route.query.taskId,id],()=>{taskSelectionTouched.value=false},{immediate:true})
  const sourceTask=useQuery({queryKey:computed(()=>['internal','tender','income-source-task',props.flows.INCOME.authorizationKey.value,sourceTaskId.value] as const),queryFn:({queryKey})=>api.getInternalTenderTask(queryKey[4]),enabled:computed(()=>api.hasInternalSession.value&&!!sourceTaskId.value),retry:false})
  const settlementSnapshot=useQuery<apiTypesFinanceTypes.InternalSettlementWorkflowSnapshot|null,Error>({
    queryKey:computed(()=>['internal','finance','settlement-current',sourceTaskId.value,props.flows.INCOME.authorizationKey.value]),
    queryFn:()=>api.getInternalCurrentSettlementSnapshot(sourceTaskId.value),
    enabled:computed(()=>api.hasInternalSession.value&&!!sourceTaskId.value&&sourceTask.data.value?.taskType==='TENDER_SETTLEMENT'),
    retry:false,
  })
  const generalDefinition=useQuery<GeneralTenderTaskDefinition,Error>({queryKey:computed(()=>['internal','tender','income-general-definition',sourceTaskId.value]),queryFn:()=>getGeneralTenderTaskDefinition(sourceTaskId.value),enabled:computed(()=>api.hasInternalSession.value&&sourceTask.data.value?.taskType==='GENERAL'),retry:false})
  const actions=computed(()=>new Set<string>(record.value?.allowedActions||[]))
  const receiptTaskLinks=computed<Array<{taskId:string;taskName:string}>>(()=>{
    const links=new Map<string,string>()
    const addTask=(taskId:string|undefined,taskName:string|undefined)=>{
      if(!taskId)return
      const name=taskName?.trim()
      if((name&&name!=='关联二级任务')||!links.has(taskId))links.set(taskId,name||'关联二级任务')
    }
    for(const line of form.allocations)addTask(line.taskId,line.taskName)
    if(sourceTaskId.value)addTask(sourceTaskId.value,sourceTask.data.value?.taskId===sourceTaskId.value?sourceTask.data.value.taskName:undefined)
    return [...links].map(([taskId,taskName])=>({taskId,taskName}))
  })
  const relationshipTaskIds=computed<string[]>(()=>receiptTaskLinks.value.map((item:{taskId:string;taskName:string})=>item.taskId))
  const incomeMappingTaskIds=computed(()=>[...new Set(receiptTaskLinks.value.map(item=>item.taskId))])
  type TaskDirectoryEntry={caseId:string;taskCode:string;taskName:string}
  const taskDirectory=ref(new Map<string,TaskDirectoryEntry>())
  function rememberCaseTasks(rows:apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow[]){rows.forEach(row=>taskDirectory.value.set(row.taskId,{caseId:row.caseId,taskCode:row.taskCode||'',taskName:row.taskName||''}))}
  const taskSerialByTaskId=computed(()=>{
    const groups=new Map<string,string[]>()
    taskDirectory.value.forEach((entry,taskId)=>{
      const key=`${entry.caseId}\u0000${entry.taskName}`
      const ids=groups.get(key)
      if(ids)ids.push(taskId);else groups.set(key,[taskId])
    })
    const serials=new Map<string,number>()
    groups.forEach(ids=>{if(ids.length>1)ids.forEach((taskId,index)=>serials.set(taskId,index+1))})
    return serials
  })
  function secondaryTaskName(taskId?:string,fallback?:string|null):string{
    const name=(taskDirectory.value.get(taskId||'')?.taskName||fallback||'').trim()
    if(!name)return ''
    const serial=taskId?taskSerialByTaskId.value.get(taskId):undefined
    return serial?`${name}（${serial}）`:name
  }
  function secondaryTaskCode(taskId?:string):string{return taskId?taskDirectory.value.get(taskId)?.taskCode||'':''}
  const allocationCaseIds=computed(()=>[...new Set(form.allocations.map(line=>line.caseId).filter((caseId):caseId is string=>Boolean(caseId)))])
  const missingAllocationCaseIds=computed(()=>allocationCaseIds.value.filter(caseId=>![...taskDirectory.value.values()].some(entry=>entry.caseId===caseId)))
  const allocationCaseTasks=useQuery<apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow[][],Error>({
    queryKey:computed(()=>['internal','income','allocation-case-tasks',missingAllocationCaseIds.value]),
    queryFn:()=>Promise.all(missingAllocationCaseIds.value.map(caseId=>api.listInternalTenderCaseTasks(caseId))),
    enabled:computed(()=>api.hasInternalSession.value&&missingAllocationCaseIds.value.length>0),
    retry:false,
  })
  watch(allocationCaseTasks.data,lists=>{if(lists)lists.forEach(rememberCaseTasks)},{immediate:true})
  const {
    receiptTaskRelationships,
    incomeBondRefundTask,
    incomeBondRefundCaseId,
    bondRefundSourceMapping,
    bondRefundSource, bondRefundSourceKey,
    bondRefundSourceBond,
    bondRefundSourceEventId,
    bondRefundNotice,
    bondRefundEntrustmentStatus,
    bondRefundPrincipalLimit,
    incomeSecondaryTaskType,
    incomeTaskContextCode,
    incomeTaskClassificationPolicy,
    incomeMappingSelector,
    defaultIncomeEntrustmentControl,
    incomeEntrustmentControl,
    incomeMappingCandidates,
    resolvedTaskEntrustment,
    inheritedIncomeEntrustment,
    incomeEntrustmentSourceLocked,
    canChooseIncomeEntrustment,
    effectiveEntrusted,
    incomeEntrustmentPayload,
    incomeMapping,
    signedSettlementAmount,
    incomeAmountSources,
    incomeMappedAmountEntry,
    incomeAmountFieldLabel,
    incomeCurrentSubjectSnapshot,
    incomeMappingTaskContext,
    incomeEffectiveParticipants,
    settlementCounterpartyParticipant,
    incomeRelationshipResolutionContext,
    incomeMappedCashPlan,
    incomeMappedRelationshipPlan,
    incomeCashEventExternal,
    incomeAmountInputMaximum,
    incomeMappedAmountReference,
    incomeMappingSubmissionBlock,
    incomeCommissionRouteIssue,
  } = useBidIncomeRules({
    api, authorizationKey: props.flows.INCOME.authorizationKey, relationshipTaskIds, sourceTaskId, incomeMappingTaskIds, recordTaskSelectionUnchanged, record, form, selectedAgent:selectedIncomeAgent,
    money: value => money(value), sources: {
      task: () => sourceTask, general: () => generalDefinition, settlement: () => settlementSnapshot,
      subjects: () => subjects, context: () => ({ ...incomeContext, data: registrationContext }), canEditMoney: () => canEditMoney.value, resolvedSubjectId: () => resolvedSubjectId.value,
    },
  })
  const applicantConfirmsIncome = computed(() => incomeCashEventExternal.value
    && (record.value?.status === 'AWAITING_EXTERNAL_INCOME' || record.value?.status === 'SUBMITTED'
      && (record.value.sourceType === 'BOND_REFUND_NOTICE' || record.value.typeCode === 'BID_COMMISSION_INCOME')))
  const externalIncomeHint = computed(() => applicantConfirmsIncome.value
    ? '登记人上传外部到账凭证，经主管审核后由原申请人确认受托方已完成收款。实际到账由受托方财务确认。'
    : '登记人上传外部到账凭证后提交财务确认。财务核实受托方已完成收款后办理确认。')
  const modeAllowed=computed(()=>{
    if(!record.value)return false
    if(actionMode.value==='view')return actions.value.has('READ')
    if(!actions.value.has('READ'))return false
    if(actionMode.value==='edit')return actions.value.has('EDIT')
    if(actionMode.value==='submit')return actions.value.has('SUBMIT')
    if(actionMode.value==='approve')return actions.value.has('INCOME_APPROVE')
    if(actionMode.value==='income-confirm')return actions.value.has('INCOME_CONFIRM')&&!incomeCashEventExternal.value
    if(actionMode.value==='external-complete')return actions.value.has('EXTERNAL_INCOME_COMPLETE')&&incomeCashEventExternal.value
    if(actionMode.value==='return')return returnFrom.value==='department-review'
      ?actions.value.has('INCOME_APPROVE')
      :returnFrom.value==='income-confirm'&&actions.value.has('INCOME_RETURN')
    return false
  })
  const modePermissionMessage=computed(()=>incomeCashEventExternal.value&&actionMode.value==='income-confirm'
    ?externalIncomeHint.value
    :actionMode.value==='view'?'当前账号没有此收款记录的查看权限。':'当前账号无权办理此功能，或记录状态已变化；请刷新工作台后重试。')
  const modeActions=computed(()=>{
    if(!modeAllowed.value)return new Set<string>()
    if(actionMode.value==='approve')return new Set(['INCOME_APPROVE'])
    if(actionMode.value==='income-confirm')return new Set(['INCOME_CONFIRM'])
    return new Set<string>()
  })
  const editable=computed(()=>id.value?actionMode.value==='edit'&&modeAllowed.value:!isList.value&&canCreateIncomeRecord.value)
  const records=props.flows.INCOME.recordsQuery
  const { applicantRepairTarget, applicantRepairVisible, applicantRepairError, applicantRepairCandidatesQuery, applicantRepairMutation, openApplicantRepair, submitApplicantRepair } = useBidFinanceApplicantRepair('INCOME', props.flows.INCOME)
  const defaults=useQuery({queryKey:['internal','income','defaults'],queryFn:api.getInternalEntrustmentDefaults,enabled:computed(()=>api.hasInternalSession.value&&!!id.value),retry:false})
  const types = computed<Record<string,string>>(() => ({ ...Object.fromEntries(dictionaries.items.value.filter(i => i.type === 'FIN_INCOME_TYPE').map(i => [i.code, i.name])), OTHER_INCOME: financeBusinessType({ typeCode: 'OTHER_INCOME' }) }))
  const authorizedDepartmentId = computed(() => {
    if (id.value) return record.value?.id === id.value ? record.value.departmentId || '' : ''
    const department = registrationContext.value?.departmentId || ''
    const task = sourceTask.data.value
    return task && task.taskId === sourceTaskId.value && task.departmentId !== department ? '' : department
  })
  const resolvedSubjectId = computed(() => id.value
    ? record.value?.id === id.value ? record.value.subjectId || '' : ''
    : registrationContext.value?.subjectId || '')
  const { keyword, status, typeFilter, appliedKeyword, appliedStatus, appliedType, page, pageSize } = toRefs(useBidWorkspace().income)
  const file=ref<BusinessAttachmentFile|null>(null), draftId=ref(''), draftRecord=ref<apiTypesFinanceTypes.InternalFinanceWorkflow|null>(null), error=ref(''), attemptedSubmit=ref(false)
  const confirm=reactive({amount:0,occurredAt:'',accountReferenceId:'',accountName:'',bankName:'',maskedAccountNumber:'',bankTransactionReference:'',counterpartyName:'',counterpartyMaskedAccountNumber:''}), decision=reactive({approved:true,reason:''})
  const confirmationEvidenceIds=ref<string[]>([])
  const history=useQuery({queryKey:computed(()=>['internal','income','history',id.value,props.flows.INCOME.authorizationKey.value,record.value?.version]),queryFn:()=>api.getIncomeWorkflowHistory(id.value),enabled:computed(()=>api.hasInternalSession.value&&!!id.value),retry:false})
  const oldBond=computed(()=>record.value?.typeCode==='BID_BOND_RETURN'&&record.value.sourceType!=='BOND_REFUND_NOTICE'&&record.value.details.taskBoundBondRefund!==true)
  const incomeArrivalIssue=computed(()=>isRetiredIncomeRecord(record.value)?'历史待认领业务已停用，本单仅可查看。':record.value?bidIncomeArrivalIssue(record.value.details||{},record.value.typeCode):'')
  const canEditTaskSelection=computed(()=>editable.value&&!oldBond.value&&!incomeArrivalIssue.value
    &&(!id.value||!bondRefundNotice.value&&record.value?.typeCode!=='OTHER_INCOME'))
  const incomeTaskRequired=financeSubjects.incomeTaskRequired
  const showIncomeTaskAssociation=computed(()=>form.linkedTask||!id.value)
  watch(()=>form.allocations.some(line=>Boolean(line.caseId||line.taskId)),linked=>{
    if(id.value||entryTaskId.value)return
    form.linkedTask=linked
    if(!linked){form.typeCode='OTHER_INCOME';form.split=false;form.entrusted=false;incomeTrustorId.value='';incomeTrusteeId.value=''}
    else if(form.typeCode==='OTHER_INCOME'){form.typeCode='BID_COMMISSION_INCOME';form.entrusted=null}
  })
  const canEditMoney=computed(()=>editable.value&&!oldBond.value)
  const incomeSplitUnavailableReason=computed(()=>incomeMapping.value?.formPolicy.multiTaskPolicy==='ONE_TASK_PER_REGISTRATION'
    ?'当前收款路线仅支持逐笔关联一个二级任务，请分别登记。':'')
  const canEditMappedAmount=computed(()=>canEditMoney.value&&incomeMappedAmountEntry.value?.inputMode!=='READ_ONLY')
  // 缓存命中会同步求值 Mapping，立即监听必须晚于权限、金额和主体依赖初始化。
  watch([incomeTaskClassificationPolicy,()=>sourceTask.data.value,()=>id.value],([classification,task,recordId])=>{
    if(recordId)return
    if(classification?.primaryCategory.control==='FIXED_BY_TASK'&&classification.primaryCategory.code){
      form.typeCode=classification.primaryCategory.code
      form.linkedTask=true
    }
    if(taskSelectionTouched.value)return
    if(!task)return
    rememberCaseTasks([task])
    form.departmentId=task.departmentId
    if(classification?.primaryCategory.control!=='FIXED_BY_TASK')form.typeCode=''
    form.linkedTask=true;form.split=false
    const sourceAllocation:BidIncomeAllocation={caseId:task.caseId,caseCode:task.caseCode||'',caseName:task.caseName||task.caseCode||'未提供',projectName:task.projectName||'',responsibleName:task.responsibleDisplayName||'一级任务负责人',amount:form.amount,interestAmount:0,taskId:task.taskId,taskName:task.taskName,taskType:task.taskType,requiredTask:task.requiredTask,obligationAmount:null}
    if(!form.allocations.length)form.allocations=[sourceAllocation]
    else if(form.allocations.length===1&&!form.allocations[0]?.taskId)Object.assign(form.allocations[0],sourceAllocation)
  },{immediate:true})
  watch([incomeTaskClassificationPolicy, dictionaries.items, record, canEditMoney] as const, ([classification, items, , editable]) => {
    if (!editable) return
    financeSubjects.normalizeEditable()
    const policy = classification?.accountingSubjectPolicy
    const fixed = policy?.control === 'FIXED_BY_TASK' ? policy.choices[0] : undefined
    if (!fixed) return
    const primary = items.find((item: FinanceSubjectDictionaryItem) => item.type === 'FIN_PAYMENT_CATEGORY' && item.code === fixed.primary && item.status === 'ACTIVE' && !item.historical)
    const secondary = items.find((item: FinanceSubjectDictionaryItem) => item.type === 'FIN_PAYMENT_SUBCATEGORY' && item.code === fixed.secondary && item.parentCode === primary?.code && item.status === 'ACTIVE' && !item.historical)
    if (primary && secondary) financeSubjects.reset({ financeCategoryCode: primary.code, financeCategoryName: primary.name, financeSubcategoryCode: secondary.code, financeSubcategoryName: secondary.name })
  }, { immediate: true, flush: 'post' })

  watch([incomeMappedAmountEntry,()=>sourceTask.data.value,()=>id.value],([entry,task,recordId])=>{
    if(recordId||!task||entry?.inputMode!=='READ_ONLY'||!entry.ready||entry.amount===null)return
    form.amount=entry.amount
    form.interestAmount=0
    form.split=false
    if(form.allocations.length===1){
      form.allocations[0]!.amount=entry.amount
      form.allocations[0]!.interestAmount=0
    }
  },{immediate:true})
  const incomeDelegationOptions=computed(()=>{
    if(bondRefundNotice.value){
      const source=bondRefundSourceBond.value
      const row=record.value
      return [
        {subjectId:source?.subjectId||row?.subjectId||'',subjectName:source?.subjectName||row?.subjectName||''},
        {subjectId:source?.counterpartySubjectId||row?.counterpartySubjectId||'',subjectName:source?.counterpartyName||row?.counterpartyName||''},
      ].filter(party=>party.subjectId&&party.subjectName)
    }
    const options=new Map<string,{subjectId:string;subjectName:string}>()
    for(const row of [...(subjects.data.value||[]),...(delegationSubjects.data.value||[])])if(row.subjectName)options.set(row.subjectId,{subjectId:row.subjectId,subjectName:row.subjectName})
    const context=incomeRelationshipResolutionContext.value
    for(const party of [context?.currentSubject,context?.agent])if(party?.id&&party.name)options.set(party.id,{subjectId:party.id,subjectName:party.name})
    const details=record.value?.details
    for(const [id,name] of [[details?.principalSubjectId,details?.principalSubjectName],[details?.agentSubjectId,details?.agentSubjectName]])if(typeof id==='string'&&typeof name==='string'&&name&&!options.has(id))options.set(id,{subjectId:id,subjectName:name})
    return [...options.values()]
  })
  const commissionAgentOptions = computed(() => {
    if (form.typeCode !== 'BID_COMMISSION_INCOME') return undefined
    const directory: apiTypesFinanceTypes.InternalFinanceSubject[] = [...(subjects.data.value || []), ...(delegationSubjects.data.value || [])]
    const candidates = new Map<string, { subjectId: string; subjectName: string; disabled?: boolean }>()
    const isBrand = (subject: apiTypesFinanceTypes.InternalFinanceSubject) => subject.status === 'ACTIVE' && ['BRAND_COMPANY', 'AGENT'].includes(subject.subjectType)
    for (const subject of directory) if (isBrand(subject) && subject.subjectId !== resolvedSubjectId.value) {
      candidates.set(subject.subjectId, { subjectId: subject.subjectId, subjectName: subject.subjectName })
    }
    const taskAgent = resolveFinanceTaskParticipant(incomeMappingTaskContext.value?.participants, 'AGENT')?.party
    if (taskAgent && taskAgent.id !== resolvedSubjectId.value && !candidates.has(taskAgent.id) &&
        !directory.some(subject => subject.subjectId === taskAgent.id && (subject.subjectType || subject.status) && !isBrand(subject))) {
      candidates.set(taskAgent.id, { subjectId: taskAgent.id, subjectName: taskAgent.name })
    }
    const details = record.value?.details
    const relationship = Array.isArray(details?.registrationRelationships) ? details.registrationRelationships.find((row: Record<string, unknown>) =>
      row.participantRole === 'AGENT' && row.counterpartyKind === 'SUBJECT' && row.counterpartySubjectId === row.counterpartyId) : undefined
    const savedId = String(details?.agentSubjectId || relationship?.counterpartySubjectId || '')
    if (savedId && savedId !== resolvedSubjectId.value && !candidates.has(savedId)) {
      const name = directory.find(subject => subject.subjectId === savedId)?.subjectName || details?.agentSubjectName || relationship?.counterpartyName
      candidates.set(savedId, { subjectId: savedId, subjectName: String(name || '原单受托品牌（名称未记录）'), disabled: true })
    }
    return [...candidates.values()]
  })
  // 默认值只读取原始任务，不能监听本笔选择生成的预览再反写表单。
  watch([record,id,sourceTaskId,()=>incomeCurrentSubjectSnapshot.value?.id,()=>resolveFinanceTaskParticipant(incomeMappingTaskContext.value?.participants,'AGENT')?.party.id,bondRefundSourceBond,bondRefundNotice,()=>form.entrusted],([row,recordId,taskId,currentSubject,defaultAgent],previous)=>{
    if(bondRefundNotice.value){
      incomeTrustorId.value=bondRefundSourceBond.value?.subjectId||row?.subjectId||''
      incomeTrusteeId.value=bondRefundSourceBond.value?.counterpartySubjectId||row?.counterpartySubjectId||''
      return
    }
    if(row){
      // 任务参与方异步返回时，不重放旧单据快照覆盖本笔已改选的主体。
      if(row===previous?.[0]&&recordId===previous?.[1]){
        if(canEditMoney.value&&incomeSecondaryTaskType.value==='COMMISSION_COLLECTION'
          &&form.entrusted===true&&!incomeTrusteeId.value&&defaultAgent)incomeTrusteeId.value=defaultAgent
        return
      }
      const relationships=row.details.registrationRelationships
      const savedAgent=Array.isArray(relationships)?relationships.find((item:Record<string,unknown>)=>item.participantRole==='AGENT'&&item.counterpartyKind==='SUBJECT'&&item.counterpartyId===item.counterpartySubjectId):undefined
      incomeTrustorId.value=row.typeCode === 'BID_COMMISSION_INCOME' ? row.subjectId : String(row.details.principalSubjectId||row.subjectId||currentSubject||'')
      incomeTrusteeId.value=String(row.details.agentSubjectId||savedAgent?.counterpartySubjectId||'')
      return
    }
    if(recordId)return
    const scopeChanged=recordId!==previous[1]||taskId!==previous[2]
    if(form.typeCode==='BID_COMMISSION_INCOME'||scopeChanged||!incomeTrustorId.value)incomeTrustorId.value=currentSubject||''
    if(scopeChanged||!incomeTrusteeId.value)incomeTrusteeId.value=defaultAgent||''
  },{immediate:true})
  const receiptSubject=computed(()=>{
    if(bondRefundNotice.value)return ''
    if(incomeCashEventExternal.value)return incomeTrusteeId.value||incomeMappedCashPlan.value?.payee?.id||''
    if(incomeSecondaryTaskType.value==='BOND_REFUND')return bondRefundSourceBond.value?.counterpartySubjectId||record.value?.subjectId||''
    if(incomeMapping.value){
      const role=incomeMappedCashPlan.value?.receiptAccountSubjectRole
      if(role==='NOT_APPLICABLE')return ''
      if(role==='FROM_REGISTRATION')return resolvedSubjectId.value
      return incomeMappedCashPlan.value?.receiptAccountSubject?.id||''
    }
    return form.typeCode==='OTHER_INCOME'||effectiveEntrusted.value===false?resolvedSubjectId.value:''
  })
  const receiptUsesAgentAccountDirectory=computed(()=>incomeCashEventExternal.value||incomeMappedCashPlan.value?.accountSubjectRole==='AGENT')
  const manualReceiptAccountAvailable=computed(()=>!bondRefundNotice.value&&(receiptUsesAgentAccountDirectory.value
    ||usesUnmappedReceiptRules.value&&effectiveEntrusted.value===true))
  const manualReceiptAccountAllowed=computed(()=>manualReceiptAccountAvailable.value&&!form.accountReferenceId)
  const ownReceiptAccountRequired=computed(()=>!incomeCashEventExternal.value&&!manualReceiptAccountAvailable.value)
  const incomeAccountRoleNames:Record<string,string>={
    CURRENT_SUBJECT:'当前投标部主体',CUSTOMER:'客户',OWNER:'业主单位',AGENT:'承揽方／品牌公司',
    SOURCE_PAYMENT_COUNTERPARTY:'原保证金付款责任方',SETTLEMENT_SOURCE_COUNTERPARTY:'结算来源责任方',
    TRUSTOR:'委托方',TRUSTEE:'受托方',EMPLOYEE:'报销员工',REGISTRATION_INPUT:'本次登记填写',
    FROM_REGISTRATION:'本次登记填写',NOT_APPLICABLE:'本次登记不采集',
  }
  const paymentAccountSubjectRole=computed(()=>incomeMappedCashPlan.value?.paymentAccountSubjectRole)
  const mappedRemitterName=computed(()=>{
    const role=paymentAccountSubjectRole.value
    if (role === 'CUSTOMER') return remitterCustomer.value?.nameSnapshot?.trim() || ''
    if (incomeSecondaryTaskType.value === 'BOND_REFUND') return form.remitterName.trim()
    if(!role||role==='FROM_REGISTRATION'||role==='NOT_APPLICABLE')return ''
    const mappedParty=incomeMappedCashPlan.value?.paymentAccountSubject
    if(mappedParty?.name)return mappedParty.name
    if(role==='CURRENT_SUBJECT')return incomeCurrentSubjectSnapshot.value?.name||''
    if(role==='SETTLEMENT_SOURCE_COUNTERPARTY')return ''
    const participant=incomeMappingTaskContext.value?.participants.find((item:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext['participants'][number])=>item.role===role)
    return participant?.nameSnapshot?.trim()||''
  })
  const remitterSubjectName=computed(()=>{
    const role=paymentAccountSubjectRole.value
    const name=mappedRemitterName.value
    if(name){
      if(role&&role!=='CURRENT_SUBJECT'&&role!=='SOURCE_PAYMENT_COUNTERPARTY'){
        const participant=incomeMappingTaskContext.value?.participants.find((item:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext['participants'][number])=>item.role===role)
        if(participant&&participant.resolutionStatus!=='RESOLVED')return `${name}（待确认）`
      }
      return name
    }
    return role?`${incomeAccountRoleNames[role]||'收款主体'}（待确认）`:'待确认'
  })
  const bondReceiptNeedsTask=computed(()=>!record.value&&incomeSecondaryTaskType.value==='BOND_REFUND'&&!incomeBondRefundTask.value?.taskId)
  const remitterAccountHint=computed(()=>{
    if(bondReceiptNeedsTask.value)return '请先选择保证金回收任务'
    if(incomeSecondaryTaskType.value === 'BOND_REFUND') return `付款方：${mappedRemitterName.value || '按实际退款凭证填写'}`
    if (customerRemitter.value) return '按本笔银行回单填写'
    return paymentAccountSubjectRole.value ? `主体：${remitterSubjectName.value}` : '按实际到账凭证填写'
  })
  const customerRemitter = computed(() => ['BID_COMMISSION_INCOME', 'BID_SERVICE_FEE_ADVANCE'].includes(form.typeCode))
  const remitterCustomer = computed(() => {
    if (!customerRemitter.value || !relationshipTaskIds.value.length) return undefined
    const contexts: apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[] = receiptTaskRelationships.data.value || []
    const customers = relationshipTaskIds.value.map(taskId => contexts.find(context => context.taskId === taskId)?.participants
      .find(party => party.role === 'CUSTOMER' && party.counterpartyKind === 'CUSTOMER' && party.resolutionStatus === 'RESOLVED' && party.counterpartyId))
    const first = customers[0]
    return first && customers.every(party => party?.counterpartyId === first.counterpartyId) ? first : undefined
  })
  const remitterCustomerId = computed(() => remitterCustomer.value?.counterpartyId || '')
  const remitterAccountsKey = computed(() => ['internal', 'income', 'remitter-accounts', props.flows.INCOME.authorizationKey.value, remitterCustomerId.value, authorizedDepartmentId.value] as const)
  const remitterAccounts = useQuery<InternalPartyBankAccountDirectory, Error>({
    queryKey: remitterAccountsKey,
    queryFn: ({ queryKey, signal }) => api.listPartyBankAccounts('CUSTOMER', String(queryKey[4]), String(queryKey[5]), 'ACTIVE', signal),
    enabled: computed(() => api.hasInternalSession.value && canEditMoney.value && !!remitterCustomerId.value && !!authorizedDepartmentId.value),
    retry: false,
  })
  const remitterBankFields = computed<IncomeRegistrationBankFields>(() => ({
    accountName: form.remitterName, maskedAccountNumber: form.remitterBankCard, bankName: form.remitterBankName,
  }))
  function updateRemitterFields(patch: Partial<IncomeRegistrationBankFields>) {
    if (patch.accountName !== undefined) form.remitterName = patch.accountName
    if (patch.maskedAccountNumber !== undefined) form.remitterBankCard = patch.maskedAccountNumber
    if (patch.bankName !== undefined) form.remitterBankName = patch.bankName
  }
  function applyRemitterAccount(account?: InternalPartyBankAccountDirectory['accounts'][number]) {
    form.remitterAccountReferenceId = account?.accountReferenceId || ''
    form.remitterAccountVersion = account?.version ?? null
    form.remitterCustomerId = account ? remitterCustomerId.value : ''
    form.remitterBankCard = maskFinanceAccountNumber(account?.maskedAccountNumber)
    form.remitterBankName = account?.bankName || ''
    form.remitterName = account?.accountName || ''
  }
  function selectRemitterAccount(referenceId?: string) {
    const candidates: InternalPartyBankAccountDirectory['accounts'] = remitterAccounts.data.value?.accounts || []
    applyRemitterAccount(candidates.find(row => row.accountReferenceId === referenceId))
  }
  watch([remitterCustomerId, customerRemitter, relationshipTaskIds, authorizedDepartmentId], ([customer, usesCustomer, tasks, department], previous) => {
    if (hydratingIncomeRecord || !form.remitterCustomerId) return
    if (!usesCustomer || customer && customer !== form.remitterCustomerId || department !== previous[3]
      || taskSelectionTouched.value && !customer && (tasks.length === 0 || receiptTaskRelationships.data.value)) applyRemitterAccount()
  })
  watch([() => relationshipTaskIds.value.join(','), authorizedDepartmentId, id], ([tasks, department, recordId], [previousTasks, previousDepartment, previousId]) => {
    if (hydratingIncomeRecord || recordId !== previousId || !canEditMoney.value) return
    if (previousDepartment && previousDepartment !== department || previousTasks !== tasks && taskSelectionTouched.value) {
      applyRemitterAccount()
      form.remitterBankCity = ''
      form.receiptRemark = ''
    }
  })
  const originalPaymentId = computed(() => !id.value && !isList.value && incomeBondRefundTask.value?.taskId === sourceTaskId.value
    && relationshipTaskIds.value.length === 1 ? bondRefundSourceBond.value?.workflowRecordId || '' : '')
  const refundPayment = useQuery({
    queryKey: computed(() => ['internal', 'income', 'refund-payment-account', props.flows.INCOME.authorizationKey.value, originalPaymentId.value]),
    queryFn: () => api.getInternalFinanceRecord('PAYMENT', originalPaymentId.value),
    enabled: computed(() => Boolean(originalPaymentId.value) && canEditMoney.value), retry: false,
  })
  const originalRefundPayee = computed(() => {
    const payment = refundPayment.data.value
    if (!originalPaymentId.value || payment?.id !== originalPaymentId.value || payment.typeCode !== 'BID_BOND') return undefined
    const account = payment.details
    const number = maskFinanceAccountNumber(account.payeeBankCard)
    return {
      name: String(account.payeeAccountName || account.payeeName || '').trim(),
      number: /^\*{4}\d{4}$/.test(number) ? number : '',
      bank: String(account.payeeBankName || ''),
      city: String(account.payeeBankCity || ''),
      receiptRemark: String(account.receiptRemark || ''),
    }
  })
  let appliedRefundPayment = ''
  watch([originalPaymentId, originalRefundPayee, canEditMoney], ([paymentId, account, editable]) => {
    if (appliedRefundPayment && appliedRefundPayment !== paymentId) {
      appliedRefundPayment = ''
      if (!id.value) Object.assign(form, { remitterName: '', remitterBankCard: '', remitterBankName: '', remitterBankCity: '', receiptRemark: '' })
    }
    if (appliedRefundPayment === paymentId || !account || !editable) return
    appliedRefundPayment = paymentId
    if (!form.remitterName) form.remitterName = account.name
    if (!form.remitterBankName) form.remitterBankName = account.bank
    if (!form.remitterBankCity) form.remitterBankCity = account.city
    if (!form.receiptRemark) form.receiptRemark = account.receiptRemark
    if (!form.remitterBankCard && form.remitterName.trim() === account.name) form.remitterBankCard = account.number
  }, { immediate: true })
  const usesUnmappedReceiptRules=computed(()=>!incomeMapping.value&&form.typeCode!=='OTHER_INCOME'&&incomeSecondaryTaskType.value!=='BOND_REFUND')
  const receiptAccountSubjectName=computed(()=>{
    if (incomeSecondaryTaskType.value === 'BOND_REFUND') return bondRefundSourceBond.value?.counterpartyName || record.value?.subjectName || '原保证金出资方（待确认）'
    if(usesUnmappedReceiptRules.value){
      if(effectiveEntrusted.value===true)return selectedIncomeAgent.value?.name||'请先选择受托方'
      if(effectiveEntrusted.value===false)return incomeCurrentSubjectSnapshot.value?.name||'当前投标部主体'
      return '请先选择是否委托'
    }
    const role=incomeMappedCashPlan.value?.receiptAccountSubjectRole
    if(role==='NOT_APPLICABLE')return '本次实际到账账户'
    if(incomeMappedCashPlan.value?.receiptAccountSubject?.name)return incomeMappedCashPlan.value.receiptAccountSubject.name
    if(role&&role!=='FROM_REGISTRATION')return `${incomeAccountRoleNames[role]||'收款主体'}（待确认）`
    if(form.typeCode!=='OTHER_INCOME'&&form.linkedTask)return '待确认'
    const subjectId=receiptSubject.value
    if(!subjectId)return '本次收款账户'
    return subjects.data.value?.find((item:apiTypesFinanceTypes.InternalFinanceSubject)=>item.subjectId===subjectId)?.subjectName||'当前选择主体'
  })
  const receiptAccountPickerPlaceholder=computed(()=>{
    if(bondReceiptNeedsTask.value)return '请在下方关联任务中选择保证金回收任务'
    if(usesUnmappedReceiptRules.value){
      if(effectiveEntrusted.value===true)return '请按实际到账凭证填写收款账户'
      if(effectiveEntrusted.value===null)return '请先选择是否委托'
    }
    return ''
  })
  const receiptAccountDisplay=computed(()=>[
    record.value?.accountName||form.accountName||'未填写',
    record.value?.bankName||form.bankName||'银行未记录',
    maskFinanceAccountNumber(record.value?.maskedAccountNumber||form.maskedAccountNumber)||'账号未记录',
  ].join(' / '))
  const receiptAccountContextReady=computed(()=>!sourceTaskId.value||sourceTask.data.value?.taskId===sourceTaskId.value)
  // 提交后返回列表，同一轮路由更新中可能仍保留原表单的部门和主体。
  const receiptAccountFormActive=computed(()=>editable.value&&(!isList.value||Boolean(id.value)))
  const receiptAccountsKey=computed(()=>['internal','income','accounts',props.flows.INCOME.authorizationKey.value,receiptSubject.value,authorizedDepartmentId.value,incomeBondRefundTask.value?.taskId||'',bondRefundSource.data.value?.bond?.balanceVersion])
  const agentAccountsKey=computed(()=>['internal','income','counterparty-accounts',props.flows.INCOME.authorizationKey.value,'AGENT',receiptSubject.value,authorizedDepartmentId.value] as const)
  const accounts=useQuery({queryKey:receiptAccountsKey,queryFn:()=>incomeSecondaryTaskType.value==='BOND_REFUND'&&incomeBondRefundTask.value?.taskId?Promise.resolve(bondRefundSource.data.value?.receiptAccounts||[]):api.listInternalFinanceAccounts(receiptSubject.value,authorizedDepartmentId.value),enabled:computed(()=>api.hasInternalSession.value&&receiptAccountFormActive.value&&receiptAccountContextReady.value&&!bondRefundNotice.value&&!receiptUsesAgentAccountDirectory.value&&!!receiptSubject.value&&!!authorizedDepartmentId.value&&(incomeSecondaryTaskType.value!=='BOND_REFUND'||Boolean(bondRefundSource.data.value&&!bondRefundSource.error.value))),retry:false})
  const agentAccounts=useQuery<apiTypesFinanceDirectory.InternalPartyBankAccountDirectory,Error>({
    queryKey:agentAccountsKey,
    queryFn:({queryKey,signal})=>api.listPartyBankAccounts('AGENT',String(queryKey[5]),String(queryKey[6]),'ACTIVE',signal),
    enabled:computed(()=>api.hasInternalSession.value&&receiptAccountFormActive.value&&receiptAccountContextReady.value&&!bondRefundNotice.value&&(incomeSecondaryTaskType.value!=='BOND_REFUND'||Boolean(bondRefundSourceBond.value))&&receiptUsesAgentAccountDirectory.value&&!!receiptSubject.value&&!!authorizedDepartmentId.value),
    retry:false,
  })
  const bankAccountContext = useQuery<AccountSetBankAccountContext, Error>({
    queryKey: computed(() => ['internal', 'accounting-context', props.flows.INCOME.authorizationKey.value, 'bankAccountScopes', selectedBusinessDepartment(), authorizedDepartmentId.value] as const),
    queryFn: ({queryKey,signal}) => getInternalDepartmentMaintenanceContext(queryKey[5],signal),
    enabled: computed(() => api.hasInternalSession.value && receiptAccountFormActive.value
      && receiptAccountContextReady.value && !bondRefundNotice.value && !receiptUsesAgentAccountDirectory.value
      && Boolean(authorizedDepartmentId.value) && receiptSubject.value === resolvedSubjectId.value && !!resolvedSubjectId.value),
    retry: false,
  })
  const confirmationAccounts=useQuery({
    queryKey:computed(()=>['internal','income','confirmation-accounts',props.flows.INCOME.authorizationKey.value,id.value,record.value?.version]),
    queryFn:()=>api.listInternalConfirmationAccounts('INCOME',id.value),
    enabled:computed(()=>api.hasInternalSession.value&&!!id.value&&actionMode.value==='income-confirm'&&modeAllowed.value),retry:false,
  })
  const receiptAccountOptions=computed<apiTypesFinanceDirectory.InternalDepartmentBankAccount[]>(()=>actionMode.value==='income-confirm'
    ?confirmationAccounts.data.value||[]
    :receiptUsesAgentAccountDirectory.value
    ?agentAccounts.data.value?.accounts||[]
    :accounts.data.value||[])
  const handledAccountShareErrors=new WeakSet<object>()
  const receiptAccountSelectionTouched=ref(false)
  let accountShareRecoveryToken=0
  function accountShareGuidance(message:string,target:'form'|'confirmation'){
    return target==='confirmation'
      ?`${message} 当前记录已进入到账确认，登记账户快照不会被自动改写；如需变更账户，请按原退回修改流程办理。`
      :message
  }
  /** 只有明确的账户共享撤销 403 才刷新当前可信 scope 的收款账户候选。 */
  async function handleAccountShareRevoked(cause:unknown,target:'form'|'confirmation'){
    if(!isFinanceAccountShareRevokedError(cause))return false
    const message=cause instanceof Error?cause.message:'账户共享已撤销或范围已变化，请刷新账户列表并重新选择银行卡'
    error.value=message
    if(typeof cause==='object'&&cause){
      if(handledAccountShareErrors.has(cause))return true
      handledAccountShareErrors.add(cause)
    }
    const token=++accountShareRecoveryToken
    const scope=props.flows.INCOME.authorizationKey.value
    const currentRecordId=id.value
    const currentActionMode=actionMode.value
    const currentRoute=route.fullPath
    const subjectId=receiptSubject.value
    const departmentId=authorizedDepartmentId.value
    const usesAgentDirectory=receiptUsesAgentAccountDirectory.value
    const query=target==='confirmation'?confirmationAccounts:usesAgentDirectory?agentAccounts:accounts
    try{
      await unref(query.refetch)()
    }catch{
      // 保留原提示；候选刷新失败时不能清空现有可能仍有效的引用。
    }
    if(token!==accountShareRecoveryToken
      ||scope!==props.flows.INCOME.authorizationKey.value
      ||currentRecordId!==id.value
      ||currentActionMode!==actionMode.value
      ||currentRoute!==route.fullPath
      ||pageDisposed
      ||subjectId!==receiptSubject.value
      ||departmentId!==authorizedDepartmentId.value
      ||usesAgentDirectory!==receiptUsesAgentAccountDirectory.value
      ||query.error.value)return true
    if(target==='form'){
      const options=usesAgentDirectory?agentAccounts.data.value?.accounts||[]:accounts.data.value||[]
      const activeIds=new Set(options.filter((item:{accountReferenceId:string;status?:string})=>!item.status||item.status==='ACTIVE').map((item:{accountReferenceId:string})=>item.accountReferenceId))
      if(form.accountReferenceId&&!activeIds.has(form.accountReferenceId)){
        receiptAccountSelectionTouched.value=true
        form.accountReferenceId=''
        form.accountName=''
        form.maskedAccountNumber=''
        form.bankName=''
      }
    }
    error.value=accountShareGuidance(message,target)
    return true
  }
  const receiptAccountOwnerId=computed(()=>receiptSubject.value||(usesUnmappedReceiptRules.value&&effectiveEntrusted.value===true?incomeTrusteeId.value:''))
  let hydratingIncomeRecord=false
  // 账户目录随 Mapping 异步就绪切换，不代表业务归属变化，不能清空已回填的账户快照。
  watch([receiptAccountOwnerId,authorizedDepartmentId,()=>incomeSecondaryTaskType.value==='BOND_REFUND'?incomeBondRefundTask.value?.taskId||'':'',()=>form.entrusted,incomeTrusteeId,()=>record.value],(current,previous)=>{
    const [subjectId,departmentId,taskId,entrusted,trustee,row]=current
    const [previousSubjectId,previousDepartmentId,previousTaskId,previousEntrusted,previousTrustee,previousRow]=previous
    // 首次装载或刷新同一记录时保留服务端的账户快照。
    if(hydratingIncomeRecord||row!==previousRow)return
    if(subjectId===previousSubjectId&&departmentId===previousDepartmentId&&taskId===previousTaskId&&entrusted===previousEntrusted&&trustee===previousTrustee)return
    if(!previousSubjectId&&!taskSelectionTouched.value&&entrusted===previousEntrusted&&trustee===previousTrustee)return
    if(subjectId!==previousSubjectId||departmentId!==previousDepartmentId)receiptAccountSelectionTouched.value=false
    form.accountReferenceId=''
    form.accountName=''
    form.maskedAccountNumber=''
    form.bankName=''
  })
  function applyReceiptAccount(selected?:apiTypesFinanceDirectory.InternalDepartmentBankAccount){
    Object.assign(form, {
      accountReferenceId: selected?.accountReferenceId || '',
      accountName: selected?.accountName || '',
      maskedAccountNumber: maskFinanceAccountNumber(selected?.maskedAccountNumber),
      bankName: selected?.bankName || '',
    })
  }
  function selectReceiptAccount(value:string|number|undefined){
    receiptAccountSelectionTouched.value=true
    const selected=receiptAccountOptions.value.find(item=>item.accountReferenceId===String(value||''))
    if(selected||form.accountReferenceId)applyReceiptAccount(selected)
  }
  const commissionReserveAccount=computed(()=>{
    const subjectId=receiptSubject.value
    if(id.value||isList.value||!canEditMoney.value||!receiptAccountContextReady.value
      ||incomeSecondaryTaskType.value!=='COMMISSION_COLLECTION'||effectiveEntrusted.value!==false
      ||receiptUsesAgentAccountDirectory.value||!subjectId||subjectId!==resolvedSubjectId.value
      ||accounts.isFetching.value||accounts.error.value)return undefined
    const candidates=(accounts.data.value||[]).filter((account:apiTypesFinanceDirectory.InternalDepartmentBankAccount)=>account.subjectId===subjectId
      &&account.accountAttribute==='PRIVATE_RESERVE'&&!financeBankAccountIssue(account))
    return candidates.length===1?candidates[0]:undefined
  })
  watch([commissionReserveAccount,()=>form.accountReferenceId],([account])=>{
    if(account&&!receiptAccountSelectionTouched.value
      &&!form.accountReferenceId&&!form.accountName&&!form.maskedAccountNumber&&!form.bankName)applyReceiptAccount(account)
  },{flush:'post'})
  function partyCanCreateAccount(directory: InternalPartyBankAccountDirectory | undefined, kind: 'CUSTOMER' | 'AGENT', partyId: string) {
    return !!directory && directory.departmentId === authorizedDepartmentId.value && directory.partyKind === kind
      && directory.partyId === partyId && directory.allowedActions?.includes('CREATE_ACCOUNT') === true
  }
  const remitterCreateUnavailableReason = computed(() => {
    if (!canEditMoney.value) return ''
    if (form.remitterAccountReferenceId) return '已选用档案中的付款账号。'
    if (bondRefundNotice.value) return '汇款账户仅随本笔退款通知保存。'
    if (!customerRemitter.value) return '汇款账户仅随本笔收款登记保存。'
    if (!remitterCustomerId.value) return '请先关联任务并确认同一付款客户。'
    if (!authorizedDepartmentId.value) return '请先确定登记部门。'
    return !remitterAccounts.error.value && partyCanCreateAccount(remitterAccounts.data.value, 'CUSTOMER', remitterCustomerId.value)
      ? '' : '当前账号没有该客户的账户档案维护权限。'
  })
  const canCreateRemitterAccount = computed(() => canEditMoney.value && !remitterCreateUnavailableReason.value)
  const receiptCreateUnavailableReason = computed(() => {
    if (!canEditMoney.value || bondRefundNotice.value) return ''
    if (form.accountReferenceId) return '已选用档案中的收款账号。'
    if (bondReceiptNeedsTask.value) return '请先关联保证金回收任务。'
    if (incomeSecondaryTaskType.value === 'BOND_REFUND' && (!bondRefundSourceBond.value || bondRefundSource.error.value)) return '请先确认原保证金支付记录和出资方。'
    if (!receiptAccountContextReady.value) return '请等关联任务加载完成再保存。'
    if (receiptAccountPickerPlaceholder.value) return usesUnmappedReceiptRules.value && effectiveEntrusted.value === true
      ? '收款账户仅随本笔收款登记保存。' : receiptAccountPickerPlaceholder.value
    if (!receiptSubject.value) return '请先确定本笔收款的账户主体。'
    if (!authorizedDepartmentId.value) return '请先确定登记部门。'
    if (receiptUsesAgentAccountDirectory.value) {
      if (form.typeCode === 'BID_COMMISSION_INCOME' && !commissionAgentOptions.value?.some(option => option.subjectId === receiptSubject.value && !option.disabled)) return '请先选择可用的受托品牌。'
      return !agentAccounts.error.value && partyCanCreateAccount(agentAccounts.data.value, 'AGENT', receiptSubject.value)
        ? '' : '当前账号没有该受托方的账户档案维护权限。'
    }
    if (receiptSubject.value !== resolvedSubjectId.value) return '本部门只能维护本方的收款账户档案。'
    const context: AccountSetBankAccountContext | undefined = bankAccountContext.data.value
    const scopedAction = !!context && context.directoryDepartmentId === authorizedDepartmentId.value
      && context.bankAccountScopes.find(row => row.departmentId === authorizedDepartmentId.value && row.financeSubjectId === receiptSubject.value)
        ?.allowedActions?.includes('CREATE_ACCOUNT') === true
    return !bankAccountContext.error.value && scopedAction ? '' : '请从上方选择本部门的收款账号。新增账号由本部门财务办理。'
  })
  const canCreateReceiptAccount = computed(() => canEditMoney.value && !bondRefundNotice.value && !receiptCreateUnavailableReason.value)
  const createReceiptAccountScope=computed(()=>JSON.stringify([
    props.flows.INCOME.authorizationKey.value,route.fullPath,authorizedDepartmentId.value,receiptSubject.value,receiptUsesAgentAccountDirectory.value,relationshipTaskIds.value, remitterCustomerId.value,
  ]))
  const createReceiptAccountEpoch=ref(0)
  watch(createReceiptAccountScope,()=>{createReceiptAccountEpoch.value+=1},{flush:'sync'})
  const createReceiptAccountMutation=useMutation(({account,kind,subject,epoch}:{
    account:apiTypesFinanceDirectory.InternalDepartmentBankAccountInput; kind:'CUSTOMER'|'AGENT'|'DEPARTMENT'; subject:string; epoch:number
  })=>{
    if(pageDisposed||epoch!==createReceiptAccountEpoch.value||!(kind==='CUSTOMER'?canCreateRemitterAccount.value:canCreateReceiptAccount.value))throw new Error('办理范围已变化，请在当前表单重新新增银行卡。')
    return kind !== 'DEPARTMENT'
      ?savePartyBankAccount(kind,subject,{...account,accountAttribute:account.accountAttribute ?? 'GENERAL'},null)
      :saveDepartmentBankAccount(account,null)
  })
  const createReceiptAccount = (input:IncomeBankAccountCreateInput) => createIncomeAccount(input, false)
  const createRemitterAccount = (input:IncomeBankAccountCreateInput) => createIncomeAccount(input, true)
  async function createIncomeAccount(input:IncomeBankAccountCreateInput, payer: boolean){
    if(!(payer ? canCreateRemitterAccount.value : canCreateReceiptAccount.value) || createReceiptAccountMutation.isLoading.value) throw new Error('当前账户归属或权限已变化，请重新核对。')
    const epoch=createReceiptAccountEpoch.value
    const kind = payer ? 'CUSTOMER' : receiptUsesAgentAccountDirectory.value ? 'AGENT' : 'DEPARTMENT'
    const subject = payer ? remitterCustomerId.value : receiptSubject.value
    const key = payer ? remitterAccountsKey.value : kind === 'AGENT' ? agentAccountsKey.value : receiptAccountsKey.value
    const refundKey = kind === 'DEPARTMENT' && incomeSecondaryTaskType.value === 'BOND_REFUND' ? bondRefundSourceKey.value : null
    const saved=await createReceiptAccountMutation.mutateAsync({account:{...input,departmentId:authorizedDepartmentId.value},kind,subject,epoch})
    const refresh=async()=>{
      if (refundKey) await client.invalidateQueries(refundKey, {exact:true})
      await client.invalidateQueries(key,{exact:true})
    }
    if(pageDisposed||epoch!==createReceiptAccountEpoch.value){
      await refresh()
      return
    }
    const option={...saved,maskedAccountNumber:maskFinanceAccountNumber(saved.maskedAccountNumber)}
    if(kind !== 'DEPARTMENT'){
      const directory = client.getQueryData<InternalPartyBankAccountDirectory>(key)
      if (directory) client.setQueryData<InternalPartyBankAccountDirectory>(key, {
        ...directory, financeSubjectId:saved.subjectId,financeSubjectMapped:true,
        accounts:[...directory.accounts.filter(account=>account.accountReferenceId!==option.accountReferenceId),option],
      })
    }else{
      client.setQueryData<apiTypesFinanceDirectory.InternalDepartmentBankAccount[]>(key,current=>[...(current||[]).filter(account=>account.accountReferenceId!==option.accountReferenceId),option])
    }
    if (payer) applyRemitterAccount(option)
    else {
      receiptAccountSelectionTouched.value = true
      applyReceiptAccount(option)
    }
    if (refundKey) {
      // 保证金来源同时提供原事件及可用收款卡；完成来源刷新后才可写单。
      await refresh()
      if (pageDisposed || epoch !== createReceiptAccountEpoch.value) return
    } else void refresh()
    pendingBankBindings.value = [...pendingBankBindings.value.filter(binding => binding.payer !== payer),
      { epoch, payer, reference: option.accountReferenceId }]
    bankBindingError.value = ''
    ElMessage.success('银行卡已保存到账户档案')
  }
  const attachments=useQuery<IncomeReceiptAttachment[],Error>({queryKey:computed(()=>['internal','income','attachments',id.value,props.flows.INCOME.authorizationKey.value,record.value?.version]),queryFn:()=>api.listIncomeReceiptAttachments(id.value),enabled:computed(()=>api.hasInternalSession.value&&!!id.value),retry:false})
  const canUploadConfirmationEvidence = computed(() => actionMode.value === 'income-confirm' && modeAllowed.value && actions.value.has('ATTACH'))
  const confirmationEvidence = computed<FinanceConfirmationEvidence[]>(() => (attachments.data.value || []).map((item: IncomeReceiptAttachment) => financeConfirmationDocumentEvidence(item, item.originalFilename, selectedBusinessDepartment())))
  let evidenceScope='', knownEvidenceIds=new Set<string>()
  watch([confirmationEvidence, id, actionMode, props.flows.INCOME.authorizationKey], () => {
    const scope=JSON.stringify([id.value,props.flows.INCOME.authorizationKey.value])
    if (scope !== evidenceScope) {
      evidenceScope = scope
      knownEvidenceIds.clear()
      confirmationEvidenceIds.value = []
    }
    // 上传会递增单据版本。等新版本的凭证到齐后更新勾选，保留手动取消的选择。
    if (actionMode.value !== 'income-confirm' || !attachments.data.value) return
    const next=confirmationEvidence.value
    const validIds=new Set(next.map(item=>item.attachmentId))
    const selected=confirmationEvidenceIds.value.filter(id=>validIds.has(id))
    confirmationEvidenceIds.value=[...new Set([...selected,...next.filter(item=>!knownEvidenceIds.has(item.attachmentId)).map(item=>item.attachmentId)])]
    knownEvidenceIds=validIds
  },{immediate:true})
  const departmentName=computed(()=>id.value
    ? String(record.value?.details.departmentName||defaults.data.value?.departments.find((d:{departmentId:string;departmentName:string})=>d.departmentId===authorizedDepartmentId.value)?.departmentName||'未选择部门')
    : registrationContext.value?.departmentName||'未选择部门')
  const displayedError=computed(()=>error.value||(isList.value&&records.error.value?.message)||(dictionaries.query.error.value?'财务字典读取失败，请刷新后重试':'')||[isList.value?null:incomeContext.error.value,recordQuery.error.value,history.error.value,subjects.error.value,defaults.error.value,receiptTaskRelationships.error.value,accounts.error.value,agentAccounts.error.value,attachments.error.value].find(Boolean)?.message||'')
  const actionModeTitle=computed(()=>({view:'查看',edit:'修改',submit:'提交',approve:'部门审核',return:'退回补充','income-confirm':'到账确认','external-complete':'确认委托收款完成'}[actionMode.value]))
  const recordDialogTitle=computed(()=>record.value?`${actionModeTitle.value} · ${incomeRecordNumber(record.value)}`:`收款登记${actionMode.value==='view'?'详情':actionModeTitle.value}`)
  const workbenchTitle='收款登记'
  const cents=(value:unknown)=>Math.round(Number(value||0)*100)
  const money=(value:unknown)=>Number(value||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
  const allocated=computed(()=>form.allocations.reduce((n,l)=>n+cents(l.amount),0))
  const interestAllocated=computed(()=>form.allocations.reduce((n,l)=>n+cents(l.interestAmount),0))
  const allocationTotalLabel=computed(()=>form.split
    ?`已分账 ¥${money(allocated.value/100)}　未分账 ¥${money((cents(form.amount)-allocated.value)/100)}`
    :`收款金额合计 ¥${money(form.amount)}`)
  const allocationInterestTotalLabel=computed(()=>form.split&&(form.interestAmount??0)>0
    ?`未分配利息 ¥${money((cents(form.interestAmount)-interestAllocated.value)/100)}`
    :'')
  const incomeTypeOptions=[
    {label:'全部收款业务类型',value:'ALL'},
    {label:'投标成本',value:'BID_COST'},
    {label:'投标保证金',value:'BID_BOND'},
    {label:'投标委托金',value:'BID_COMMISSION'},
    {label:'投标结算',value:'TENDER_SETTLEMENT'},
    {label:'普通收款',value:'OTHER_INCOME'},
    ...((records.data.value||[]).some((row:apiTypesFinanceTypes.InternalFinanceWorkflow)=>isRetiredIncomeRecord(row))?[{label:'历史待认领（已停用）',value:'UNCLAIMED'}]:[]),
  ]
  const statusOptions=computed(()=>[
    {label:'全部',value:'ALL'},
    ...financeWorkflowStatusOptions('INCOME',(records.data.value||[]).some((r:apiTypesFinanceTypes.InternalFinanceWorkflow)=>r.status==='PENDING_CLAIM')),
  ])
  const {
    incomeTypeGroup,
    incomeTypeLabel,
    incomeRecordNumber,
    incomeCaseDisplay,
    incomeProjectDisplay,
    incomeRemitterDisplay,
    incomeStatusLabel,
    incomeAmount,
    detailValue,
    incomeApplicantDisplay,
    detailDictionaryValue,
    incomeDetailSections,
    incomeDetailAttachments,
    incomeDetailEvents,
  } = useBidIncomeRecordPresentation({ record, types, departmentName, attachments: attachments.data, history: history.data,
    dictionaries, lines, secondaryTaskName })
  function hasIncomeAction(r:apiTypesFinanceTypes.InternalFinanceWorkflow,action:string):boolean{return r.allowedActions?.includes(action)===true}
  const filtered=computed(()=>(records.data.value||[]).filter((r:apiTypesFinanceTypes.InternalFinanceWorkflow)=>{
    if(mode.value!=='mine'||!r.allowedActions?.includes('READ'))return false
    if(appliedStatus.value!=='ALL'&&r.status!==appliedStatus.value)return false
    if(appliedType.value!=='ALL'&&incomeTypeGroup(r)!==appliedType.value)return false
    const linesText=lines(r).flatMap(line=>[line.caseCode,line.caseName,line.taskName,line.projectName])
    const search=[incomeRecordNumber(r),incomeRemitterDisplay(r),...linesText].join(' ').toLocaleLowerCase('zh-CN')
    return !appliedKeyword.value||search.includes(appliedKeyword.value.toLocaleLowerCase('zh-CN'))
  }))
  const rows=computed(()=>filtered.value.slice((page.value-1)*pageSize.value,page.value*pageSize.value))
  watch([appliedKeyword,appliedStatus,appliedType,pageSize],()=>page.value=1)
  watch(()=>filtered.value.length,total=>{const lastPage=Math.max(1,Math.ceil(total/pageSize.value));if(page.value>lastPage)page.value=lastPage})
  function applyFilters(){appliedKeyword.value=keyword.value.trim();appliedStatus.value=status.value;appliedType.value=typeFilter.value;page.value=1}
  function resetFilters(){keyword.value='';status.value='ALL';typeFilter.value='ALL';applyFilters()}
  watch(registrationContext,context=>{
    if(id.value)return
    form.subjectId=context?.subjectId||''
    const task = sourceTask.data.value
    form.departmentId=task&&task.taskId===sourceTaskId.value?task.departmentId:context?.departmentId||''
  },{immediate:true})
  watch(record,(r,previous)=>{
    if(!r)return
    // 更正凭证会更新版本和附件 ID；保留同一单据尚未保存的表单字段。
    if (previous?.id === r.id && previous.status === r.status
      && JSON.stringify({ ...previous, version: 0, attachmentIds: [], allowedActions: [] })
        === JSON.stringify({ ...r, version: 0, attachmentIds: [], allowedActions: [] })) return
    hydratingIncomeRecord=true
    void nextTick(()=>{hydratingIncomeRecord=false})
    const d=r.details||{}
    financeSubjects.reset(d)
    Object.assign(form,fresh(),{subjectId:r.subjectId,departmentId:r.departmentId,typeCode:r.typeCode,linkedTask:typeof d.linkedTask==='boolean'?d.linkedTask:!['OTHER_INCOME','UNCLAIMED'].includes(r.typeCode),split:d.split===true,entrusted:typeof d.entrusted==='boolean'?d.entrusted:null,amount:Number(r.requestedAmount),interestAmount:Number(d.interestAmount||0),accountReferenceId:r.accountReferenceId||String(d.accountReferenceId||''),accountName:String(r.accountName||d.accountName||''),maskedAccountNumber:normalizeBankAccountNumber(String(r.maskedAccountNumber||d.maskedAccountNumber||'')),bankName:String(r.bankName||d.bankName||''),remitterName:String(d.remitterName||(r.sourceType==='BOND_REFUND_NOTICE'?'':r.counterpartyName)||''),remark:String(d.remark||''),allocations:[]})
    form.remitterBankCity = String(d.remitterBankCity || '')
    form.remitterBankName = String(d.remitterBankName || '')
    form.receiptRemark = String(d.receiptRemark || '')
    form.remitterBankCard = normalizeBankAccountNumber(String(d.remitterBankCard || ''))
    form.remitterAccountReferenceId = String(d.remitterAccountReferenceId || '')
    form.remitterAccountVersion = typeof d.remitterAccountVersion === 'number' ? d.remitterAccountVersion : null
    form.remitterCustomerId = String(d.remitterCustomerId || '')
    form.allocations=Array.isArray(d.allocations)?d.allocations.map((l:any)=>({...l,taskId:l.taskId||r.taskId||undefined,obligationAmount:l.obligationAmount==null?null:Number(l.obligationAmount),amount:Number(l.amount),interestAmount:Number(l.interestAmount||0)})):[]
    if (r.sourceType === 'BOND_REFUND_NOTICE' && r.taskId && r.caseId && !form.allocations.length) {
      // 外部退款的任务绑定由单据表头保存，表单明细只用于回显和校验。
      form.allocations = [{
        caseId: r.caseId, caseCode: '', caseName: String(d.caseNameSnapshot || '一级任务名称待补充'),
        projectName: String(d.projectNameSnapshot || ''), responsibleName: '',
        taskId: r.taskId, taskName: String(d.taskNameSnapshot || '保证金回收'), taskType: 'BOND_REFUND',
        amount: form.amount, interestAmount: form.interestAmount,
      }]
    }
    if(!previous||previous.id!==r.id||previous.status!==r.status){
      Object.assign(confirm,{accountReferenceId:r.accountReferenceId||String(d.accountReferenceId||''),amount:Number(r.actualAmount??r.requestedAmount),
        accountName:'',bankName:'',maskedAccountNumber:'',bankTransactionReference:'',...registeredBankCounterparty('INCOME', d)})
    }
  },{immediate:true})
  watch([id, actionMode, () => record.value?.id], ([recordId, mode, loadedId]) => {
    if (recordId && recordId === loadedId && mode === 'income-confirm') {
      confirm.occurredAt = localDateTimeInput(serverNow(), 'second')
    }
  }, { immediate: true })
  watch([() => sourceTask.data.value, () => form.allocations[0]], ([task, line]) => {
    if (record.value?.sourceType === 'BOND_REFUND_NOTICE' && task && line?.taskId === task.taskId && line.caseId === task.caseId) {
      line.responsibleName = task.responsibleDisplayName || line.responsibleName
    }
  }, { immediate: true })
  watch([id, () => route.path, () => route.query.taskId], ([recordId, path]) => {
    error.value = ''; file.value = null; attemptedSubmit.value = false; decision.reason = ''
    draftId.value = ''; draftRecord.value = null
    if (recordId || path !== `${base}/new`) return
    receiptAccountSelectionTouched.value = false
    taskSelectionTouched.value = false
    financeSubjects.reset()
    Object.assign(form, fresh(), { subjectId: registrationContext.value?.subjectId || '', departmentId: registrationContext.value?.departmentId || '' })
    incomeTrustorId.value = ''; incomeTrusteeId.value = ''
  }, { flush: 'sync' })
  watch(actionMode,(next,previous)=>{if(next!==previous){file.value=null;decision.reason='';decision.approved=true;attemptedSubmit.value=false}})
  const {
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
  } = useBidIncomeTaskSelection({ api, form, taskSelectionTouched, authorizedDepartmentId, rememberCaseTasks, currentRecordId: id })
  function input(){
    if(incomeCommissionRouteIssue.value)throw new Error(incomeCommissionRouteIssue.value)
    if (form.typeCode === 'BID_COMMISSION_INCOME' && effectiveEntrusted.value && incomeTrusteeId.value &&
      !commissionAgentOptions.value?.some(option => option.subjectId === incomeTrusteeId.value)) throw new Error('请选择本笔可用的受托品牌。')
    const arrivalIssue=incomeArrivalIssue.value
    if(arrivalIssue)throw new Error(arrivalIssue)
    dictionaries.requireReady()
    if(!form.linkedTask&&!financeSubjects.unlinkedIncomeAllowed.value)throw new Error('请选择允许无任务登记的营收或利息科目；项目收款须关联财务二级任务。')
    const classificationBlock=form.linkedTask?financeTaskClassificationSubmissionBlock(incomeTaskClassificationPolicy.value,form.typeCode):undefined
    if(classificationBlock)throw new Error(classificationBlock)
    if(incomeMappedAmountEntry.value?.valueSource==='APPROVED_SETTLEMENT_NET_AMOUNT'&&(settlementSnapshot.isFetching.value||settlementSnapshot.error.value))throw new Error('已确认结算金额尚未读取成功，请重新加载后保存。')
    if(record.value&&sourceTaskId.value&&sourceTask.isFetching.value)throw new Error('来源二级任务正在加载，请稍后保存。')
    if(incomeSecondaryTaskType.value==='BOND_REFUND'&&(bondRefundSource.isFetching.value||bondRefundSource.error.value||bondRefundPrincipalLimit.value===undefined))throw new Error('保证金支付来源尚未读取成功，请重新加载后保存。')
    const context=registrationContext.value
    const noticeSource=bondRefundNotice.value?bondRefundSourceBond.value:undefined
    const subjectId=noticeSource?.subjectId||context?.subjectId||form.subjectId||record.value?.subjectId||''
    const departmentId=noticeSource?.departmentId||authorizedDepartmentId.value
    const subjectName=noticeSource?.subjectName||subjects.data.value?.find((s:apiTypesFinanceTypes.InternalFinanceSubject)=>s.subjectId===subjectId)?.subjectName
      ||(context?.subjectId===subjectId?context.subjectName:'')
      ||(record.value?.subjectId===subjectId?record.value.subjectName:'')
    if(!subjectId||!subjectName||!departmentId)throw new Error('收款归属配置尚未加载，请稍后重试')
    const amountEntryBlock=financeMappingAmountEntrySubmissionBlock(incomeMappedAmountEntry.value)
    if(amountEntryBlock)throw new Error(amountEntryBlock)
    if(form.amount==null||!Number.isFinite(form.amount)||form.amount<=0)throw new Error('登记金额必须大于0')
    if((form.interestAmount??0)<0||cents(form.interestAmount)>cents(form.amount))throw new Error('利息不能超过到款金额')
    if(!form.linkedTask&&financeSubjects.selection.primaryCode==='FINANCE_EXPENSE'&&financeSubjects.selection.secondaryCode==='FINANCE_EXPENSE_02'&&cents(form.interestAmount)!==cents(form.amount))throw new Error('独立银行利息收款的利息金额须等于到账总额，本金为零')
    if(incomeSecondaryTaskType.value==='BOND_REFUND'&&bondRefundPrincipalLimit.value!==undefined&&cents(form.amount)-cents(form.interestAmount)>cents(bondRefundPrincipalLimit.value))throw new Error(`本次回收本金不能超过可回收保证金 ¥${money(bondRefundPrincipalLimit.value)}。`)
    const allocations=form.linkedTask?form.allocations.map(l=>({...l,amount:form.split?l.amount:form.amount,interestAmount:(form.split?l.interestAmount:form.interestAmount)??0})):[]
    // Task-specific form and relationship rules are resolved by Mapping; this page keeps cash facts only.
    const incomeSchemaVersion=record.value?Number(record.value.details.incomeSchemaVersion||2):form.typeCode==='OTHER_INCOME'||form.typeCode==='BID_BOND_RETURN'?2:3
    const routeCode=incomeMappingSelector.value?.taskRelationshipRouteCode||incomeMapping.value?.selector.taskRelationshipRouteCode
    const taskRuleCode=incomeMappingSelector.value?.taskRelationshipRuleCode
    // 目录暂未返回或读取失败不等于用户清空账户；稳定引用仍交后端核验归属、状态及共享范围。
    const receiptAccountReferenceId=form.accountReferenceId.trim()
    const previousDetails={...(record.value?.details||{})}
    if(form.typeCode==='BID_COMMISSION_INCOME'){
      delete previousDetails.taskRelationshipRouteCode
      delete previousDetails.taskRelationshipRuleCode
      if(record.value&&(record.value.details.entrusted??null)!==effectiveEntrusted.value){
        for(const key of ['relationshipInputVersion','relationshipMappingCode','relationshipMaterializeAt',
          'relationshipCashEventCreation','relationshipTaskCompletionGate','relationshipPlanRequestKey',
          'relationshipSelector','registrationRelationships','taskResponsibilityPlan'])
          delete previousDetails[key]
      }
    }
    const details:Record<string,unknown>={
      ...previousDetails,...financeSubjects.details(),incomeSchemaVersion,
      ...({
        principalSubjectId:incomeTrustorId.value,agentSubjectId:incomeTrusteeId.value,
        principalSubjectName:incomeDelegationOptions.value.find(item=>item.subjectId===incomeTrustorId.value)?.subjectName||'',
        agentSubjectName:incomeDelegationOptions.value.find(item=>item.subjectId===incomeTrusteeId.value)?.subjectName||'',
      }),
      linkedTask:form.linkedTask,
      split:form.linkedTask&&form.split,allocations,
      ...(incomeEntrustmentPayload.value===undefined?{}:{entrusted:incomeEntrustmentPayload.value}),
      ...(routeCode?{taskRelationshipRouteCode:routeCode,receiptSubjectId:receiptSubject.value,ownAccount:!incomeCashEventExternal.value}:{}),
      ...(incomeSecondaryTaskType.value==='BOND_REFUND'&&bondRefundSourceEventId.value?{originalBondEventId:bondRefundSourceEventId.value,principalAmount:String((cents(form.amount)-cents(form.interestAmount))/100),taskBoundBondRefund:true}:{}),
      ...(incomeSecondaryTaskType.value==='BOND_REFUND'&&incomeMapping.value&&!bondRefundNotice.value?{
        relationshipMappingCode:incomeMapping.value.mappingCode,
        relationshipMappingMode:incomeMapping.value.relationshipPlan.mode,
        relationshipMaterializeAt:incomeMapping.value.relationshipPlan.materializeAt,
        relationshipReuseSourcePolicy:incomeMapping.value.relationshipPlan.reuseSourcePolicy,
        relationshipCashEventCreation:incomeMapping.value.cashPlan.eventCreation,
      }:{}),
      ...(taskRuleCode?{taskRelationshipRuleCode:taskRuleCode}:{}),
      interestAmount:String(form.interestAmount??0),remark:form.remark,
    }
    Object.assign(details,{remitterName:form.remitterName,accountReferenceId:receiptAccountReferenceId,
      accountName:form.accountName,maskedAccountNumber:normalizeBankAccountNumber(form.maskedAccountNumber),bankName:form.bankName})
    Object.assign(details, { remitterBankName: form.remitterBankName.trim(), remitterBankCard: normalizeBankAccountNumber(form.remitterBankCard) })
    if (incomeSecondaryTaskType.value === 'BOND_REFUND') {
      Object.assign(details, { remitterBankCity: form.remitterBankCity, receiptRemark: form.receiptRemark })
    }
    if (!bondRefundNotice.value) {
      for (const key of ['remitterAccountReferenceId', 'remitterAccountVersion', 'remitterCustomerId']) delete details[key]
      if (customerRemitter.value && form.remitterAccountReferenceId) {
        if (!remitterCustomerId.value || form.remitterCustomerId !== remitterCustomerId.value) throw new Error('付款账号须属于全部关联任务的同一客户，请核对或清除所选账号。')
        Object.assign(details, {
          remitterAccountReferenceId: form.remitterAccountReferenceId,
          remitterAccountVersion: form.remitterAccountVersion,
          remitterCustomerId: form.remitterCustomerId,
        })
        delete details.remitterBankCard
      }
    }
    if(form.typeCode==='BID_SERVICE_FEE_ADVANCE'){
      for(const key of ['principalSubjectId','principalSubjectName','agentSubjectId','agentSubjectName','taskRelationshipRouteCode','taskRelationshipRuleCode'])delete details[key]
      details.ownAccount=true
      details.receiptSubjectId=receiptSubject.value
      if(incomeMappedRelationshipPlan.value?.ready){
        details.relationshipInputVersion=3
        details.relationshipMappingCode=incomeMapping.value?.mappingCode
        details.registrationRelationships=buildIncomeRelationshipRows()
      }
    }
    if(form.typeCode==='BID_COMMISSION_INCOME'&&incomeEntrustmentPayload.value!==true){
      // 默认委托双方只供表单切换使用，直收的往来对象由任务规则解析。
      for(const key of ['principalSubjectId','principalSubjectName','agentSubjectId','agentSubjectName'])delete details[key]
    }
    if(incomeSecondaryTaskType.value==='COMMISSION_COLLECTION'&&incomeMapping.value?.cashPlan.eventCreation==='EXTERNAL_LEDGER_ONLY'){
      const savedRelationships=record.value?.details.registrationRelationships
      const savedAgent=Array.isArray(savedRelationships)?savedRelationships.find((item:Record<string,unknown>)=>item.participantRole==='AGENT'&&item.counterpartyKind==='SUBJECT'&&item.counterpartyId===item.counterpartySubjectId):undefined
      if(Number(record.value?.details.relationshipInputVersion)===3&&savedAgent?.counterpartySubjectId===incomeTrusteeId.value){
        // 同一品牌保留服务端快照；单一主体字段由后端从关系回填，避免双来源声明。
        delete details.principalSubjectId
        delete details.agentSubjectId
      }else{
        // 改选后只提交本笔表单，旧快照由独立关系确认重新生成，冻结限制仍归后端。
        for(const key of ['relationshipInputVersion','registrationRelationships','relationshipPlanRequestKey','relationshipSelector','relationshipMappingCode','relationshipMaterializeAt','relationshipCashEventCreation','relationshipTaskCompletionGate'])delete details[key]
      }
    }
    if(bondRefundNotice.value){
      if(!noticeSource||!bondRefundSourceEventId.value)throw new Error('原保证金支付来源尚未读取成功，请刷新后重试。')
      if(!Number.isInteger(noticeSource.balanceVersion)||noticeSource.balanceVersion<0)throw new Error('原保证金余额版本尚未读取成功，请刷新后重试。')
      delete details.noticeReference
      Object.assign(details,{balanceVersion:noticeSource.balanceVersion,ownAccount:false,entrusted:true})
      for(const key of ['accountReferenceId','accountName','bankName','maskedAccountNumber','taskRelationshipRouteCode','taskRelationshipRuleCode','receiptSubjectId','relationshipMappingCode','relationshipMappingMode','relationshipMaterializeAt','relationshipReuseSourcePolicy','relationshipCashEventCreation'])delete details[key]
    }
    if (!form.linkedTask) {
      details.entrusted = false
      details.ownAccount = true
      if (form.typeCode === 'OTHER_INCOME') {
        // 无任务普通收款使用本方账户；不发送表单兜底或历史草稿中的委托主体。
        for (const key of ['principalSubjectId', 'principalSubjectName', 'agentSubjectId', 'agentSubjectName']) delete details[key]
      }
    }
    delete details.arrivalType
    delete details.arrivalTypeName
    const counterpartyName=bondRefundNotice.value?noticeSource?.counterpartyName||'':form.remitterName.trim()||(incomeCashEventExternal.value?incomeMappedCashPlan.value?.payer?.name||'':'')
    const taskDerivesCounterparty=form.typeCode!=='BID_BOND_RETURN'&&sourceTask.data.value?.taskType==='COMMISSION_COLLECTION'
    return {subjectId,subjectName,departmentId,typeCode:form.typeCode,taskId:sourceTaskId.value||undefined,...(bondRefundNotice.value?{sourceType:'BOND_REFUND_NOTICE',sourceId:bondRefundSourceEventId.value,caseId:noticeSource?.caseId,projectId:noticeSource?.projectId}:{}),...(record.value?.counterpartySubjectId&&!taskDerivesCounterparty?{counterpartySubjectId:record.value.counterpartySubjectId}:{}),counterpartyName,amount:form.amount,pendingClaim:false,details}
  }
  function buildIncomeRelationshipRows(): Array<Record<string, unknown>> {
    const mapping=incomeMapping.value
    const context=(receiptTaskRelationships.data.value||[])[0]
    if(!mapping||!['MATERIALIZE','FROM_SETTLEMENT_RESULT'].includes(mapping.relationshipPlan.mode)||!context) throw new Error('待确认：当前收款尚未确定需要建立的往来。')
    const preview=incomeMappedRelationshipPlan.value
    if(!preview?.ready)throw new Error('待确认：往来主体、金额或应收应付方向尚未确定，请检查任务主体及收款金额。')
    const participant=(role:string)=>{
      if(role==='CURRENT_SUBJECT')return {
        id:form.subjectId,
        financeSubjectId:form.subjectId,
        name:subjects.data.value?.find((s:apiTypesFinanceTypes.InternalFinanceSubject)=>s.subjectId===form.subjectId)?.subjectName||'当前投标部',
        participantRole:'DEPARTMENT',
        counterpartyKind:'SUBJECT',
      }
      if(role==='SETTLEMENT_SOURCE_COUNTERPARTY'){
        const found=settlementCounterpartyParticipant.value
        if(found)return {id:found.counterpartyId,financeSubjectId:found.financeSubjectId,
          participantRole:found.role,counterpartyKind:found.counterpartyKind}
        return null
      }
      const found=resolveFinanceTaskParticipant(incomeEffectiveParticipants.value,role)
      if(!found)return null
      return {
        id:found.counterpartyId,
        financeSubjectId:found.financeSubjectId,
        name:found.party.name,
        participantRole:role,
        counterpartyKind:role==='CUSTOMER'?'CUSTOMER':'SUBJECT',
      }
    }
    const principalReferenceId = createUuid()
    const legs=[...mapping.relationshipPlan.legs,...(mapping.relationshipPlan.conditionalLegs||[]).map(rule=>rule.leg)]
    if(!legs.length) throw new Error('待确认：当前收款尚未配置往来信息。')
    return preview.obligations.map(obligation=>{
      const row=legs.find(leg=>leg.responsibilityCode===obligation.responsibilityCode)
      if(!row)throw new Error('待确认：收款对应的往来信息不完整，请检查后重试。')
      const direction=obligation.direction
      if(direction!=='INCOME'&&direction!=='OUTFLOW')throw new Error(`${row.responsibilityCode} 的责任方向尚未解析。`)
      const counterparty=participant(obligation.counterpartyRole)
      if(!counterparty) throw new Error(`${row.responsibilityCode} 对应的往来主体尚未绑定。`)
      return {
        responsibilityCode:row.responsibilityCode,
        principalReferenceId,
        trustorRole:null,
        trustorSubjectId:null,
        trusteeRole:null,
        trusteeSubjectId:null,
        recipientRole:counterparty.participantRole,
        recipientId:counterparty.id,
        responsibilitySubjectId:form.subjectId,
        participantRole:counterparty.participantRole,
        counterpartyKind:counterparty.counterpartyKind,
        counterpartyId:counterparty.id,
        counterpartySubjectId:counterparty.financeSubjectId,
        direction,
        amount:Number(obligation.amount.toFixed(2)),
        cashSubjectId:null,
        cashBearing:false,
      }
    })
  }
  const remitterRequired = computed(() => !incomeCashEventExternal.value || bondRefundNotice.value)
  const entrustmentRequired = computed(() => form.linkedTask && !bondRefundNotice.value && incomeEntrustmentControl.value.visible && canChooseIncomeEntrustment.value)
  const allocationRowKey = createFormRowKey()
  const registrationValidation = useFormSubmitValidation((): FormFieldErrors => {
    const errors: Record<string, string> = { ...financeSubjects.errors.value }
    if(!form.linkedTask&&financeSubjects.selection.primaryCode==='FINANCE_EXPENSE'&&financeSubjects.selection.secondaryCode==='FINANCE_EXPENSE_02'&&cents(form.interestAmount)!==cents(form.amount))errors.interestAmount='独立银行利息收款的利息金额须等于到账总额，本金为零'
    if(!form.linkedTask&&!financeSubjects.unlinkedIncomeAllowed.value&&!Object.keys(financeSubjects.errors.value).length)errors.financeSubcategory='当前科目须关联任务，或不允许无项目普通收款'
    if (canEditMappedAmount.value && (form.amount == null || !Number.isFinite(form.amount) || form.amount <= 0)) errors.amount = '登记金额须大于0'
    if (!Number.isFinite(form.interestAmount ?? 0) || (form.interestAmount ?? 0) < 0 || cents(form.interestAmount) > cents(form.amount)) errors.interestAmount = '利息须大于等于0且不能超过到账金额'
    if (incomeSecondaryTaskType.value === 'BOND_REFUND' && bondRefundPrincipalLimit.value !== undefined && cents(form.amount) - cents(form.interestAmount) > cents(bondRefundPrincipalLimit.value)) errors.amount = `回收本金不能超过可回收保证金 ¥${money(bondRefundPrincipalLimit.value)}`
    if (remitterRequired.value && !form.remitterName.trim()) errors.remitterName = '请填写汇款账户户名'
    const remitterBankCard = normalizeBankAccountNumber(form.remitterBankCard)
    if (!form.remitterAccountReferenceId && remitterBankCard) {
      const stored = record.value?.details || draftRecord.value?.details
      const previousName = stored ? stored.remitterName : originalRefundPayee.value?.name
      const previousNumber = stored ? maskFinanceAccountNumber(stored.remitterBankCard) : originalRefundPayee.value?.number
      const validSnapshot = /^\*{4}\d{4}$/.test(remitterBankCard) && remitterBankCard === previousNumber
        && form.remitterName.trim() === previousName
      if (!validSnapshot && !/^\d{8,30}$/.test(remitterBankCard)) errors.remitterBankCard = '请填写 8–30 位数字的完整付款账号'
    }
    if (ownReceiptAccountRequired.value && !incomeMappingSubmissionBlock.value && !form.accountReferenceId) errors.accountReferenceId = '请选择有效的本方收款账户'
    const mappedExternalAccountRequired = receiptUsesAgentAccountDirectory.value && Boolean(receiptSubject.value) && !incomeMappingSubmissionBlock.value
    const manualAccountStarted = [form.accountName, form.maskedAccountNumber, form.bankName].some(value => value.trim())
    if (manualReceiptAccountAllowed.value && (mappedExternalAccountRequired || manualAccountStarted)) {
      const number = normalizeBankAccountNumber(form.maskedAccountNumber)
      const previous = record.value || draftRecord.value
      const previousDetails = previous?.details
      const unchangedMaskedAccount = /^\*{4}\d{4}$/.test(number)
        && number === maskFinanceAccountNumber(previous?.maskedAccountNumber || previousDetails?.maskedAccountNumber)
        && !previous?.accountReferenceId && !previousDetails?.accountReferenceId
        && receiptSubject.value === previousDetails?.receiptSubjectId
        && form.accountName.trim() === (previous?.accountName || previousDetails?.accountName)
        && form.bankName.trim() === (previous?.bankName || previousDetails?.bankName)
      if (!form.accountName.trim()) errors.accountName = '请填写收款账户户名'
      if (!/^\d{8,30}$/.test(number) && !unchangedMaskedAccount) errors.maskedAccountNumber = '请填写 8–30 位数字的完整收款账号'
      if (!form.bankName.trim()) errors.bankName = '请填写收款开户银行'
    }
    if (entrustmentRequired.value && typeof effectiveEntrusted.value !== 'boolean') errors.entrusted = '请选择本笔是否委托'
    if (form.linkedTask && effectiveEntrusted.value === true) {
      if (!incomeTrustorId.value) errors.principalId = '请选择委托方'
      if (!incomeTrusteeId.value) errors.agentId = '请选择受托方'
      else if (incomeTrustorId.value === incomeTrusteeId.value) errors.agentId = '委托方和受托方须不同'
    }
    if (form.linkedTask && (!form.linkedTask || !form.allocations.length)) errors.allocations = '请选择关联财务二级任务'
    if (form.linkedTask) form.allocations.forEach((line, index) => {
      if (!line.caseId) errors[`allocations.${index}.caseId`] = '请选择一级任务'
      if (!line.taskId) errors[`allocations.${index}.taskId`] = '请选择二级任务'
      if (form.split && (line.amount == null || !Number.isFinite(line.amount) || line.amount <= 0)) errors[`allocations.${index}.amount`] = '分账金额须大于0'
      if (form.split && (!Number.isFinite(line.interestAmount ?? 0) || (line.interestAmount ?? 0) < 0 || cents(line.interestAmount) > cents(line.amount))) errors[`allocations.${index}.interestAmount`] = '利息不能为负或超过本行金额'
    })
    if (form.linkedTask && form.split && (allocated.value !== cents(form.amount) || interestAllocated.value !== cents(form.interestAmount))) errors.allocationTotal = '分账金额及利息合计须分别与到款金额一致'
    if (!file.value && !record.value?.attachmentIds.length && !draftRecord.value?.attachmentIds.length) errors.receipts = '请上传银行回单'
    return errors
  })
  const registrationError = ref('')
  const registrationRemoteFieldError = ref<{ field: 'remitterName' | 'amount'; message: string } | null>(null)
  const registrationFeedback = computed(() => registrationError.value)
  const registrationTaskLink = computed(() => registrationFeedback.value && sourceTaskId.value

    ? `/tasks/${encodeURIComponent(sourceTaskId.value)}` : '')
  const registrationFormRoot = registrationValidation.formRoot
  const registrationFieldErrors = computed<FormFieldErrors>(() => {
    const issue = registrationRemoteFieldError.value
    return issue ? { ...registrationValidation.fieldErrors.value, [issue.field]: issue.message } : registrationValidation.fieldErrors.value
  })
  function clearRegistrationFailure() {
    registrationError.value = ''
    registrationRemoteFieldError.value = null
  }
  watch(sourceTaskId, clearRegistrationFailure, { flush: 'sync' })
  watch(() => form.remitterName, () => {
    if (registrationRemoteFieldError.value?.field === 'remitterName') registrationRemoteFieldError.value = null

  }, { flush: 'sync' })
  watch([() => form.amount, () => form.interestAmount], () => {
    if (registrationRemoteFieldError.value?.field === 'amount') registrationRemoteFieldError.value = null
  }, { flush: 'sync' })
  const confirmationInput = computed(() => ({ confirmation: confirm, lines: [], firstEvidenceIds: confirmationEvidenceIds.value,
    accounts: receiptAccountOptions.value, evidence: confirmationEvidence.value, accountsLoading: confirmationAccounts.isFetching.value,
    accountsError: confirmationAccounts.error.value?.message, now: serverNow }))
  const confirmationResourceIssue = computed(() => financeCashConfirmationResourceIssue(confirmationInput.value)
    || (attachments.isFetching.value ? '正在读取到账凭证，请稍候。' : attachments.error.value ? '到账凭证读取失败，请重新读取。' : ''))
  const actionRequested = ref('')
  const actionValidation = useFormSubmitValidation((): FormFieldErrors => {
    if (actionRequested.value === 'confirm') return financeCashConfirmationFieldErrors(confirmationInput.value)
    if (actionRequested.value === 'return' && !decision.reason.trim()) return { reason: '请填写退回原因' }
    return {}
  })
  const actionFormRoot = actionValidation.formRoot, actionFieldErrors = actionValidation.fieldErrors
  watch([id, actionMode, props.flows.INCOME.authorizationKey, authorizedDepartmentId], () => {
    clearRegistrationFailure()
    registrationValidation.reset()
    actionValidation.reset()
    actionRequested.value = ''
  })
  function validateSubmit(){
    if(incomeMappingSubmissionBlock.value)throw new Error(incomeMappingSubmissionBlock.value)
    input()
    if(form.typeCode!=='OTHER_INCOME'&&!form.linkedTask)throw new Error('项目收款须关联有效财务二级任务。')
    if(form.typeCode!=='OTHER_INCOME'&&form.linkedTask&&(!form.allocations.length||form.allocations.some(line=>!line.taskId)))throw new Error('请先选择二级任务，再提交收款登记。')
    if(remitterRequired.value&&!form.remitterName.trim())throw new Error('请填写汇款账户户名。')
    if(ownReceiptAccountRequired.value&&!form.accountReferenceId)throw new Error('请选择有效的本方收款账户。')
    if(incomeSecondaryTaskType.value==='BOND_REFUND'){
      if(bondRefundSource.error.value)throw new Error('读取绑定的保证金支付记录失败，请刷新后重试。')
      if(bondRefundSource.isLoading.value||bondRefundSource.isFetching.value)throw new Error('正在读取可回收金额，请稍后提交。')
      if(bondRefundSourceBond.value?.bondTypeCode!=='BID_BOND'||bondRefundPrincipalLimit.value===undefined)throw new Error('未能读取绑定投标保证金支付记录的可回收金额，暂不能提交回收登记。')
      if(form.amount!==null&&cents(form.amount)-cents(form.interestAmount)>cents(bondRefundPrincipalLimit.value))throw new Error(`本次回收本金不能超过可回收保证金 ¥${money(bondRefundPrincipalLimit.value)}。`)
    }
    if(form.linkedTask&&!form.allocations.length)throw new Error('请选择关联一级任务')
    if(form.linkedTask&&form.split&&(allocated.value!==cents(form.amount)||interestAllocated.value!==cents(form.interestAmount)))throw new Error('分账金额及利息合计须分别与到款金额及利息金额一致')
    if(!file.value&&!record.value?.attachmentIds.length&&!draftRecord.value?.attachmentIds.length)throw new Error('提交前请上传银行回单')
  }
  const { upload, uploadFile, viewAttachment, openIncomeDetailAttachment } = useBidIncomeAttachments({ api, id, file, error, attachments: attachments.data, prefix: props.flows.INCOME.prefix })
  let mutationPageEpoch=0
  let pageDisposed=false
  const mutationPageIdentity=()=>JSON.stringify([props.flows.INCOME.authorizationKey.value,authorizedDepartmentId.value,receiptSubject.value,id.value,actionMode.value,route.fullPath,relationshipTaskIds.value])
  // 记录回填会同步清空再恢复表单字段；仅真实会话或路由切换推进代次。
  watch(()=>JSON.stringify([props.flows.INCOME.authorizationKey.value,route.fullPath]),()=>{mutationPageEpoch+=1},{flush:'sync'})
  onBeforeUnmount(()=>{pageDisposed=true})
  const mutationRequestScope=()=>`${mutationPageEpoch}:${mutationPageIdentity()}`
  const mutationRoute = ref('')
  const mutation=useMutation(async(action:string)=>{
    const requestScope=mutationRequestScope()
    const requireCurrent=()=>{if(pageDisposed||requestScope!==mutationRequestScope())throw new Error('办理页面或范围已变化，请在当前页面重新办理。')}
    error.value=''
    let r=record.value
    const binding = action === 'bind-bank'
    if(!id.value&&(action==='save'||action==='submit'||binding)&&!canCreateIncomeRecord.value)throw new Error('当前部门没有新增收款权限。')
    if(id.value&&(action==='save'||binding)&&(actionMode.value!=='edit'||!modeAllowed.value))throw new Error(modePermissionMessage.value)
    if(id.value&&action==='submit'&&(!modeAllowed.value||!(actionMode.value==='submit'||actionMode.value==='edit'&&actions.value.has('SUBMIT'))))throw new Error(modePermissionMessage.value)
    if(id.value&&action==='review'&&(actionMode.value!=='approve'||!modeAllowed.value))throw new Error(modePermissionMessage.value)
    if(id.value&&action==='return'&&(actionMode.value!=='return'||!modeAllowed.value))throw new Error(modePermissionMessage.value)
    if(id.value&&action==='confirm'&&(actionMode.value!=='income-confirm'||!modeAllowed.value))throw new Error(modePermissionMessage.value)
    if(action==='upload'&&!canUploadConfirmationEvidence.value)throw new Error('当前账号没有补传到账凭证的权限，请刷新记录后重试。')
    if(id.value&&action==='external-complete'&&(actionMode.value!=='external-complete'||!modeAllowed.value))throw new Error(modePermissionMessage.value)
    if(action==='save'||action==='submit'||binding){
      dictionaries.requireReady()
      const persistForm=binding||action==='save'||!id.value||actionMode.value==='edit'
        ||action==='submit'&&incomeSecondaryTaskType.value==='BOND_REFUND'
      if(action==='submit')validateSubmit()
      r = await saveFinanceRegistration<apiTypesFinanceTypes.InternalFinanceWorkflow>({
        saveDraft: async () => {
          if (!oldBond.value && persistForm) {
            const data = input()
            const existing = r || (draftId.value ? await api.getInternalFinanceRecord('INCOME', draftId.value) : undefined)
            r = existing ? await api.updateInternalFinanceRecord('INCOME', existing.id, existing.version, data) : await api.createInternalFinanceIncome(data)
          }
          if (!r) throw new Error('单据尚未加载')
          requireCurrent()
          if (!id.value) { draftId.value = r.id; draftRecord.value = r }
          client.setQueryData([...props.flows.INCOME.prefix.value, 'record', r.id], r)
          return r
        },
        files: file.value && !binding ? [file.value] : [],
        attachments: { upload: uploadFile, reload: row => api.getInternalFinanceRecord('INCOME', row.id) },
        prepareSubmission: async row => {
        if(incomeSecondaryTaskType.value!=='BOND_REFUND'
          &&incomeMapping.value?.registrationSubmissionPolicy==='ALLOW_CONFIRMED_PLAN'
          &&['MATERIALIZE','FROM_SETTLEMENT_RESULT'].includes(incomeMapping.value.relationshipPlan.mode)
          &&(incomeMapping.value.relationshipPlan.materializeAt==='AFTER_RECEIPT_CONFIRMATION'
            ||incomeMapping.value.relationshipPlan.materializeAt==='AFTER_RESPONSIBILITY_CONFIRMATION')) {
          row=await api.submitInternalFinanceRelationships('INCOME',row.id,{version:row.version,taskFinanceTypeCode:incomeMapping.value.selector.taskFinanceTypeCode,taskFinanceSecondaryTypeCode:incomeMapping.value.selector.taskFinanceSecondaryTypeCode,secondaryTaskType:incomeMapping.value.selector.secondaryTaskType,entrusted:effectiveEntrusted.value===true,amount:Number(form.amount),mappingCode:incomeMapping.value.mappingCode,materializeAt:incomeMapping.value.relationshipPlan.materializeAt,cashEventCreation:incomeMapping.value.cashPlan.eventCreation,...(incomeMapping.value.formPolicy.taskFlow.completionGate==='AFTER_RELATIONSHIP_PLAN_MATERIALIZATION'?{taskCompletionGate:'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION' as const}:{}),requestKey:`relationship-plan:${row.id}:${row.version}`,relationships:buildIncomeRelationshipRows()})
        }
          return row
        },
        submit: action === 'submit' ? row => api.submitInternalFinanceIncome(row.id, row.version) : undefined,
      })
      requireCurrent()
      if (!id.value) draftRecord.value = r
      client.setQueryData([...props.flows.INCOME.prefix.value, 'record', r.id], r)
    }else{
      if(!r)throw new Error('单据尚未加载')
      if(action==='review')r=await api.reviewInternalFinanceIncome(r.id,r.version,true,decision.reason)
      if(action==='return'){
        if(!decision.reason.trim())throw new Error('请填写退回原因')
        if(returnFrom.value==='department-review')r=await api.reviewInternalFinanceIncome(r.id,r.version,false,decision.reason)
        else if(returnFrom.value==='income-confirm')r=await api.returnInternalFinanceIncome(r.id,r.version,decision.reason)
        else throw new Error('退回来源节点无效或授权已变化')
      }
      if(action==='external-complete')r=await api.completeInternalDelegatedIncome(r.id,{version:r.version})
      if(action==='upload')r=await upload(r)
      if(action==='confirm'){
        if(!confirm.occurredAt)throw new Error('请选择实际到账时间')
        const confirmationIssue = financeCashConfirmationIssue({ ...confirmationInput.value,
          accountsError: confirmationInput.value.accountsError || attachments.error.value?.message })
        if(confirmationIssue)throw new Error(confirmationIssue)
        const selected=receiptAccountOptions.value.find(item=>item.accountReferenceId===confirm.accountReferenceId)
        if(!selected)throw new Error('请选择当前单据可用的已维护收款账户。')
        const {accountReferenceId,accountName,bankName,maskedAccountNumber}=selected
        const confirmation={amount:confirm.amount,accountReferenceId,accountName,bankName,maskedAccountNumber,occurredAt:new Date(confirm.occurredAt).toISOString(),
          accountSource:'OWN' as const,evidenceAttachmentIds:[...confirmationEvidenceIds.value]}
        const bankLine={...confirmation,bankTransactionReference:confirm.bankTransactionReference.trim(),counterpartyName:confirm.counterpartyName.trim(),counterpartyMaskedAccountNumber:confirm.counterpartyMaskedAccountNumber.trim()}
        r=await api.confirmInternalFinanceIncome(r.id,{...confirmation,version:r.version,idempotencyKey:`income-${r.id}`,bankTransactions:[bankLine]})
      }
    }
    return r
  },{onMutate:()=>{mutationRoute.value=route.fullPath;return mutationRequestScope()},onSuccess:async(r,action,requestScope)=>{
    if(pageDisposed||requestScope!==mutationRequestScope())return
    if(r)client.setQueryData([...props.flows.INCOME.prefix.value,'record',r.id],r)
    if(!id.value&&route.path===`${base}/new`&&r){
      draftId.value='';draftRecord.value=null
      if(action==='submit')await router.replace(base)
      else {
        const pendingFile = action === 'bind-bank' ? file.value : null
        await router.replace({path:base,query:{record:r.id,action:'edit'}})
        if (pendingFile && id.value === r.id) file.value = pendingFile
      }
    }else if(id.value&&['submit','review','return','confirm','external-complete'].includes(action))closeRecordDialog()
    else if(id.value&&action==='save'&&actionMode.value==='edit')closeRecordDialog()
    ElMessage.success(({save:'修改已保存','bind-bank':'银行卡已绑定本次收款登记',submit:'提交成功',review:'审核通过',return:'已退回',confirm:'到账确认完成',upload:'回单上传成功'} as Record<string,string>)[action]||'操作成功')
  }})
  const currentRegistrationBusy = computed(() => mutation.isLoading.value && mutationRoute.value === route.fullPath)
  const pendingBankBindings = ref<Array<{ epoch: number; payer: boolean; reference: string }>>([])
  const bankBindingError = ref('')
  const activeBankBindings = computed(() => pendingBankBindings.value.filter(binding =>
    binding.epoch === createReceiptAccountEpoch.value &&
    binding.reference === (binding.payer ? form.remitterAccountReferenceId : form.accountReferenceId)))
  watch(activeBankBindings, active => {
    if (active.length !== pendingBankBindings.value.length) {
      pendingBankBindings.value = active
      bankBindingError.value = ''
    }
  })
  const bankBindingNeeds = computed(() => {
    if (!activeBankBindings.value.length) return ''
    try { input(); return '' }
    catch (cause) { return cause instanceof Error ? cause.message : '请补全收款草稿信息' }
  })
  const bankBindingMessage = computed(() => {
    if (!activeBankBindings.value.length) return ''
    if (bankBindingError.value) return `银行卡已建档，绑定本次收款登记失败。${bankBindingError.value}`
    return bankBindingNeeds.value ? `银行卡已建档并选入本单。补全后将自动绑定：${bankBindingNeeds.value}` : ''
  })
  async function bindSavedAccount() {
    if (!activeBankBindings.value.length || bankBindingNeeds.value || actionSubmitting.value || mutation.isLoading.value) return
    const pending = activeBankBindings.value
    actionSubmitting.value = true
    bankBindingError.value = ''
    try {
      await mutation.mutateAsync('bind-bank')
      pendingBankBindings.value = pendingBankBindings.value.filter(binding => !pending.includes(binding))
    } catch (cause) {
      if (!pageDisposed && pending.some(binding => activeBankBindings.value.includes(binding))) bankBindingError.value = cause instanceof Error ? cause.message : '请重试绑定'
    } finally { actionSubmitting.value = false }
  }
  const deleteMutation=useMutation(async(r:apiTypesFinanceTypes.InternalFinanceWorkflow)=>{
    error.value=''
    if(!hasIncomeAction(r,'DELETE'))throw new Error('当前账号没有删除此收款登记的权限，请刷新列表后重试')
    await api.deleteInternalFinanceIncome(r.id,r.version)
    return r
  },{onSuccess:async(r)=>{
    if(r){
      client.removeQueries([...props.flows.INCOME.prefix.value,'record',r.id])
      client.removeQueries(['internal','income','attachments',r.id])
      client.removeQueries(['internal','income','history',r.id])
    }
    ElMessage.success('收款登记已删除')
  },onError:e=>{error.value=e instanceof Error?e.message:'删除失败，请重试'}})
  function removeIncomeRecord(r:apiTypesFinanceTypes.InternalFinanceWorkflow){
    if(deleteMutation.isLoading.value)return
    void ElMessageBox.confirm(`确定删除收款登记“${incomeRecordNumber(r)}”吗？删除后将无法在收款列表中恢复。`,'删除收款登记',{type:'warning',confirmButtonText:'删除',cancelButtonText:'取消'})
      .then(()=>deleteMutation.mutateAsync(r)).catch(()=>undefined)
  }
  const actionSubmitting = ref(false)
  watch([activeBankBindings, bankBindingNeeds, actionSubmitting], () => {
    if (!bankBindingError.value) void bindSavedAccount()
  }, { flush: 'post' })
  function pickConfirmationEvidence(selectedFile: BusinessAttachmentFile) {
    if (!canUploadConfirmationEvidence.value || actionSubmitting.value || mutation.isLoading.value) return
    file.value = selectedFile
    void act('upload')
  }
  async function act(action: string) {
    if (actionSubmitting.value || mutation.isLoading.value || createReceiptAccountMutation.isLoading.value) return
    actionSubmitting.value = true
    const target = id.value, mode = actionMode.value, scope = props.flows.INCOME.authorizationKey.value, department = authorizedDepartmentId.value
    const requestScope = mutationRequestScope()
    const task = sourceTaskId.value
    const usesRegistrationForm = Boolean(registrationFormRoot.value) && (action === 'save' || action === 'submit')
    const submittedRemitter = form.remitterName
    const submittedAmount = form.amount
    const submittedInterest = form.interestAmount
    try {
      clearRegistrationFailure()
      if (action === 'submit') { attemptedSubmit.value = true; if (!await registrationValidation.validate()) return }
      actionRequested.value = action
      if (action === 'confirm' && confirmationResourceIssue.value || !await actionValidation.validate()) return
      if (pageDisposed || requestScope !== mutationRequestScope() || target !== id.value || mode !== actionMode.value || scope !== props.flows.INCOME.authorizationKey.value || department !== authorizedDepartmentId.value) return
      await mutation.mutateAsync(action)
    } catch (cause) {
      if (isBusinessUploadCancelled(cause)) return
      if (pageDisposed || requestScope !== mutationRequestScope() || task !== sourceTaskId.value) return
      const message = cause instanceof Error ? cause.message : '操作失败，请重试'
      if (usesRegistrationForm && /汇款账户户名/.test(message)) {
        if (form.remitterName !== submittedRemitter) return
        registrationRemoteFieldError.value = { field: 'remitterName', message }

        await focusFirstFormError(registrationFormRoot.value, '[data-validation-field="remitterName"]')
        return
      }
      if (usesRegistrationForm && bondRefundNotice.value && /退款本金超过|回收本金不能超过/.test(message)) {
        if (form.amount !== submittedAmount || form.interestAmount !== submittedInterest) return
        registrationRemoteFieldError.value = { field: 'amount', message }
        await focusFirstFormError(registrationFormRoot.value, '[data-validation-field="amount"]')
        return
      }
      if (isFinanceAccountShareRevokedError(cause)) {
        await handleAccountShareRevoked(cause, mode === 'income-confirm' ? 'confirmation' : 'form')
        if (pageDisposed || requestScope !== mutationRequestScope()) return
      }
      registrationError.value = isFinanceAccountShareRevokedError(cause) ? error.value || message : message
      error.value = ''
      await focusFirstFormError(usesRegistrationForm ? registrationFormRoot.value : actionFormRoot.value, '[data-income-operation-error]')
    }
    finally { actionSubmitting.value = false }
  }
  function lines(r:apiTypesFinanceTypes.InternalFinanceWorkflow):BidIncomeAllocation[]{return Array.isArray(r.details.allocations)?r.details.allocations as BidIncomeAllocation[]:[]}
  function open(r:apiTypesFinanceTypes.InternalFinanceWorkflow,mode:IncomeActionMode='view',source=''){
    const query:LocationQueryRaw={...route.query,record:r.id,action:mode}
    delete query.new
    delete query.taskId
    delete query.edit
    delete query.returnFrom
    if(mode==='return'&&source)query.returnFrom=source
    void router.push({path:typeof route.params.id==='string'||route.path===`${base}/new`?base:route.path,query})
  }
  function closeRecordDialog(){
    const query:LocationQueryRaw={...route.query}
    delete query.record
    delete query.action
    delete query.returnFrom
    delete query.edit
    delete query.new
    delete query.taskId
    if(typeof route.params.id==='string'||route.path===`${base}/new`){void router.replace({path:base});return}
    void router.replace({path:route.path,query})
  }

  return {
    financeSubjects,
    registrationFormRoot, registrationFieldErrors, registrationFeedback, registrationTaskLink,
    remitterRequired, entrustmentRequired,

    actionFormRoot, actionFieldErrors, confirmationResourceIssue, allocationRowKey,
    oldBond,
    isList,
    record,
    history,
    decision,
    confirm,
    api,
    isStandaloneAction,
    displayedError,
    keyword,
    appliedKeyword,
    appliedStatus,
    appliedType,
    status,
    statusOptions,
    typeFilter,
    incomeTypeOptions,
    applyFilters,
    resetFilters,
    canCreateIncomeRecord,
    registrationContextLoading: incomeContext.isLoading,
    router,
    base,
    records,
    filtered,
    rows,
    workbenchTitle,
    hasIncomeAction,
    open,
    incomeRecordNumber,
    incomeCaseDisplay,
    incomeProjectDisplay,
    incomeTypeLabel,
    incomeRemitterDisplay,
    entrustmentStatusLabel,
    incomeAmount,
    incomeApplicantDisplay,
    financeWorkflowStatusTone,
    incomeStatusLabel,
    deleteMutation,
    removeIncomeRecord,
    openApplicantRepair,
    page,
    pageSize,
    id,
    recordDialogOpen,
    isActionDialog,
    actionMode,
    recordDialogTitle,
    recordQuery,
    modeAllowed,
    incomeDetailSections,
    incomeDetailAttachments,
    attachments,
    incomeDetailEvents,
    openIncomeDetailAttachment,
    modePermissionMessage,
    lines,
    secondaryTaskName,
    viewAttachment,
    error,
    closeRecordDialog,
    mutation,
    act,
    editable,
    financeWorkflowStatusLabel,
    receiptTaskLinks,
    departmentName,
    sourceTaskId,
    form,
    sourceTask,
    canEditTaskSelection,
    incomeArrivalIssue,
    incomeTaskRequired, showIncomeTaskAssociation,
    dictionaries,
    incomeTaskClassificationPolicy,
    types,
    incomeEntrustmentControl,
    incomeTrustorId,incomeTrusteeId,incomeDelegationOptions, commissionAgentOptions,
    effectiveEntrusted,
    canChooseIncomeEntrustment,
    changeSplit,
    remitterAccountHint,
    currentRegistrationBusy, customerRemitter, remitterCustomer, remitterAccounts, selectRemitterAccount, remitterBankFields, updateRemitterFields,
    canCreateRemitterAccount, remitterCreateUnavailableReason, createRemitterAccount, receiptUsesAgentAccountDirectory, bankBindingMessage, bankBindingError, bindSavedAccount,
    incomeSplitUnavailableReason,
    incomePartyMapping: incomeMapping,
    incomePartyCases: computed(() => {
      const contexts: apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[] = receiptTaskRelationships.data.value || []
      return [...new Set(contexts.filter(context => relationshipTaskIds.value.includes(context.taskId)).map(context => context.caseId).filter(Boolean))]
    }),
    authorizedDepartmentId, canEditMoney,
    incomeAmountFieldLabel,
    canEditMappedAmount,
    incomeAmountInputMaximum,
    money,
    cents,
    incomeMappedAmountReference,
    chooseTask,
    clearAllocationTask,
    secondaryTaskCode,
    removeAllocation,
    allocationTotalLabel,
    allocationInterestTotalLabel,
    incomeCashEventExternal,
    applicantConfirmsIncome,
    externalIncomeHint,
    bondRefundNotice,
    receiptAccountSubjectName,
    receiptAccountPickerPlaceholder,
    bondReceiptNeedsTask,
    accounts,
    agentAccounts,
    selectReceiptAccount,
    receiptAccountOptions,
    confirmationAccounts,
    confirmationEvidence,
    confirmationEvidenceIds,
    canUploadConfirmationEvidence,
    pickConfirmationEvidence,
    receiptAccountDisplay,
    manualReceiptAccountAllowed,
    manualReceiptAccountAvailable,
    ownReceiptAccountRequired,
    canCreateReceiptAccount,
    receiptCreateUnavailableReason,
    createReceiptAccount,
    createReceiptAccountScope,
    actions,
    file,
    modeActions,
    incomeSecondaryTaskType,
    bondRefundSource,
    applicantRepairVisible,
    applicantRepairTarget,
    applicantRepairCandidatesQuery,
    applicantRepairMutation,
    applicantRepairError,
    submitApplicantRepair,
    chooser,
    taskFilter,
    selectedCase,
    candidates,
    filteredSelectableChildTasks,
    cases,
    childTasksLoading,
    childTasks,
    selectCase,
    selectTask,
    backToCases,
    refreshTaskChooser,
    duplicatedChildTaskNames,
    unresolvedChildTaskContextCount,
  }
}
