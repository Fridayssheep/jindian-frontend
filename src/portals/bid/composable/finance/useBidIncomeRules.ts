import { resolveSettlementCounterparty } from './settlementCounterparty'
import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import type * as apiTypesFinanceTypes from '../../services/finance/types'
import type * as apiTypesTaskTenderTaskTypes from '../../services/task/tenderTaskTypes'
import type * as apiTypesFinanceDirectory from '../../services/finance/directory'
import type { bindBidFinanceCommands } from '../../services/financeWorkflowAdapter'
import type { GeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi'
import type { BidIncomeForm } from '../../types/finance/IncomeRegistrationTypes'
import { financeMappingAmountEntrySubmissionBlock, financeRelationshipMappingSubmissionBlock, financeTaskClassificationSubmissionBlock, financeTaskRegistrationContextRequired, getFinanceRelationshipEntrustmentPolicy, getFinanceRelationshipMapping, getFinanceRelationshipMappings, getFinanceTaskClassificationPolicy, isFinanceTaskSelectableForRegistration, resolveFinanceCashPlan, resolveFinanceEntrustmentValue, resolveFinanceMappingAmountEntry, resolveFinanceSourceFieldValue, resolveFinanceTaskParticipant, type FinanceRegistrationFormPolicy, type FinanceRelationshipResolutionContext, resolveFinanceRelationshipPlan } from '../../../../shared/mappings/FinanceRelationshipMapping'

type QuerySource<T> = { data: Readonly<Ref<T | undefined>>; isFetching: Readonly<Ref<boolean>>; error: Readonly<Ref<Error | null>> }
type CommissionRouteResolution = { routeCode?: string; ruleCode?: string; issue?: string }
function sourceQuery<T>(get: () => QuerySource<T>): QuerySource<T> {
  return { data: computed(() => get().data.value), error: computed(() => get().error.value), isFetching: computed(() => get().isFetching.value) }
}

/** 投标收款来源、保证金原支付和关系预览，不决定公共登记生命周期。 */
export function useBidIncomeRules(options: {
  api: Pick<ReturnType<typeof bindBidFinanceCommands>, 'hasInternalSession' | 'getInternalTaskFinanceRelationships' | 'getInternalTaskBondContext'>
  authorizationKey: Readonly<Ref<string>>; relationshipTaskIds: Readonly<Ref<string[]>>; sourceTaskId: Readonly<Ref<string>>
  incomeMappingTaskIds: Readonly<Ref<string[]>>; recordTaskSelectionUnchanged: Readonly<Ref<boolean>>
  record: Readonly<Ref<apiTypesFinanceTypes.InternalFinanceWorkflow | undefined>>; form: BidIncomeForm
  selectedAgent: Readonly<Ref<FinanceRelationshipResolutionContext['agent']>>
  money: (value: unknown) => string
  sources: {
    task: () => QuerySource<apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow>
    general: () => QuerySource<GeneralTenderTaskDefinition>
    settlement: () => QuerySource<apiTypesFinanceTypes.InternalSettlementWorkflowSnapshot | null>
    subjects: () => QuerySource<apiTypesFinanceTypes.InternalFinanceSubject[]>
    context: () => QuerySource<apiTypesFinanceDirectory.InternalFinanceContext>
    canEditMoney: () => boolean; resolvedSubjectId: () => string
  }
}) {
  const { api, authorizationKey, relationshipTaskIds, sourceTaskId, incomeMappingTaskIds, recordTaskSelectionUnchanged, record, form, money, sources } = options
  const sourceTask = sourceQuery(sources.task), generalDefinition = sourceQuery(sources.general), settlementSnapshot = sourceQuery(sources.settlement)
  const subjects = sourceQuery(sources.subjects), incomeContext = sourceQuery(sources.context)
  const canEditMoney = computed(sources.canEditMoney), resolvedSubjectId = computed(sources.resolvedSubjectId)
  const receiptTaskRelationships=useQuery<apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[],Error>({
    queryKey:computed(()=>['internal','tender','task-finance-relationships',relationshipTaskIds.value,authorizationKey.value]),
    queryFn:()=>Promise.all(relationshipTaskIds.value.map(taskId=>api.getInternalTaskFinanceRelationships(taskId))),
    enabled:computed(()=>api.hasInternalSession.value&&relationshipTaskIds.value.length>0),retry:false,
  })
  const incomeBondRefundTask=computed(()=>sourceTask.data.value?.taskType==='BOND_REFUND'
    ?sourceTask.data.value
    :form.allocations.find(line=>line.taskType==='BOND_REFUND'))
  const incomeBondRefundCaseId=computed(()=>incomeBondRefundTask.value?.caseId||'')
  const bondRefundSourceMapping=computed(()=>getFinanceRelationshipMappings({
    taskFinanceTypeCode:'BID_BOND_RETURN',taskFinanceSecondaryTypeCode:'COLLECTION',secondaryTaskType:'BOND_REFUND',registrationKind:'RECEIPT',
  }).find(mapping=>mapping.mappingCode.startsWith('BID_BOND.BOND_REFUND.INHERITED.')))
  const bondRefundSourceKey = computed(()=>['internal','income','bond-refund-source',authorizationKey.value,incomeBondRefundTask.value?.taskId||'',incomeBondRefundCaseId.value])
  const bondRefundSource=useQuery<{paymentEventId:string|null;bond?:apiTypesFinanceTypes.InternalFinanceBond;receiptAccounts:apiTypesFinanceTypes.InternalTaskBondContext['receiptAccounts']},Error>({
    queryKey:bondRefundSourceKey,
    queryFn:async()=>{
      const task=incomeBondRefundTask.value
      if(!task?.taskId||!task.caseId)return {paymentEventId:null,receiptAccounts:[]}
      const context=await api.getInternalTaskBondContext(task.taskId)
      return {paymentEventId:context.source?.paymentEventId||null,bond:context.source||undefined,receiptAccounts:context.receiptAccounts}
    },
    enabled:computed(()=>api.hasInternalSession.value&&incomeBondRefundTask.value?.taskType==='BOND_REFUND'&&!!incomeBondRefundTask.value?.taskId&&!!incomeBondRefundCaseId.value),retry:false,
  })
  const bondRefundSourceBond=computed(()=>bondRefundSource.data.value?.bond)
  const bondRefundSourceEventId=computed(()=>bondRefundSource.data.value?.paymentEventId||'')
  // 委托退款通知绑定原支付；既有品牌本方实际到账单继续使用原现金流程。
  const bondRefundNotice=computed(()=>record.value
    ?record.value.sourceType==='BOND_REFUND_NOTICE'
    :incomeBondRefundTask.value?.taskType==='BOND_REFUND'&&bondRefundSourceBond.value?.entrusted===true
      &&Boolean(bondRefundSourceBond.value.subjectId&&bondRefundSourceBond.value.counterpartySubjectId
        &&bondRefundSourceBond.value.subjectId!==bondRefundSourceBond.value.counterpartySubjectId))
  const bondRefundEntrustmentStatus=computed(()=>receiptTaskRelationships.data.value?.find((context:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext)=>context.taskId===incomeBondRefundTask.value?.taskId)?.bondEntrustmentStatus)
  const bondRefundPrincipalLimit=computed(()=>{
    if(bondRefundNotice.value){
      const amount=bondRefundSourceBond.value?.tenderOutstandingPrincipalAmount
      return typeof amount==='number'&&Number.isFinite(amount)&&amount>=0?amount:undefined
    }
    const sourceRule=bondRefundSourceMapping.value?.formPolicy.sourceFields.find(item=>item.field==='primaryTask.refundableBondPrincipalAmount')
    const amount=sourceRule&&bondRefundSourceBond.value?resolveFinanceSourceFieldValue(sourceRule,{originalBondPaymentEvent:bondRefundSourceBond.value}):undefined
    return typeof amount==='number'&&Number.isFinite(amount)&&amount>=0?amount:undefined
  })
  const incomeSecondaryTaskType=computed(()=>{
    const contexts:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[]=receiptTaskRelationships.data.value||[]
    const contextTypes=[...new Set(contexts.map(context=>context.taskType))]
    const allocationTypes=[...new Set(form.allocations.map(line=>line.taskType).filter((value):value is string=>Boolean(value)))]
    return (allocationTypes.length===1?allocationTypes[0]:undefined)
      ||(contextTypes.length===1?contextTypes[0]:undefined)
      ||sourceTask.data.value?.taskType
      ||(form.typeCode==='BID_BOND_RETURN'?'BOND_REFUND':'')
  })
  const incomeTaskContextCode=computed(()=>generalDefinition.data.value?.financeScenarioCode||undefined)
  const newCommissionIncome=computed(()=>incomeSecondaryTaskType.value==='COMMISSION_COLLECTION'&&!record.value)
  const canEditCommissionEntrustment=computed(()=>incomeSecondaryTaskType.value==='COMMISSION_COLLECTION'
    &&canEditMoney.value&&record.value?.details.incomePlanPrepared!==true)
  const incomeTaskClassificationPolicy=computed(()=>incomeSecondaryTaskType.value?getFinanceTaskClassificationPolicy({
    secondaryTaskType:incomeSecondaryTaskType.value,
    registrationKind:'RECEIPT',
    taskContextCode:incomeTaskContextCode.value,
  }):undefined)
  const incomeTaskContextsResolved=computed(()=>{
    const contexts:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[]=receiptTaskRelationships.data.value||[]
    const taskIds=relationshipTaskIds.value
    return taskIds.length>0&&new Set(taskIds).size===taskIds.length
      &&contexts.length===taskIds.length
      &&taskIds.every(taskId=>contexts.filter(context=>context.taskId===taskId).length===1)
  })
  const incomeCommissionRoute=computed<CommissionRouteResolution>(()=>{
    if(form.typeCode!=='BID_COMMISSION_INCOME'||!form.linkedTask||!relationshipTaskIds.value.length)return {}
    const resourceIssue=receiptTaskRelationships.error.value
      ?`读取关联二级任务财务参与方失败：${receiptTaskRelationships.error.value.message}`
      :receiptTaskRelationships.isLoading.value||receiptTaskRelationships.isFetching.value
        ?'正在读取关联二级任务的收付款主体与账号规则，请稍后保存或提交。':undefined
    // 同一组任务刷新失败时保留已解析的展示事实，资源错误只阻止写入。
    const resolve=(result:CommissionRouteResolution):CommissionRouteResolution=>({...result,issue:resourceIssue||result.issue})
    if(!incomeTaskContextsResolved.value)
      return resolve({issue:'关联二级任务的财务上下文不完整，请刷新后重试。'})
    const contexts:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[]=receiptTaskRelationships.data.value||[]
    const selectedEntrustment=canEditCommissionEntrustment.value?form.entrusted:null
    if(record.value&&recordTaskSelectionUnchanged.value
      &&(typeof selectedEntrustment!=='boolean'||selectedEntrustment===record.value.details.entrusted)){
      const routeCode=record.value.details.taskRelationshipRouteCode
      const ruleCode=record.value.details.taskRelationshipRuleCode
      if(typeof routeCode!=='string'||!routeCode.trim()||typeof ruleCode!=='string'||!ruleCode.trim()
        ||contexts.some(context=>context.options.filter(option=>option.routeCode===routeCode&&option.ruleCode===ruleCode).length!==1))
        return resolve({issue:'已保存的委托金路线与发布规则不匹配，请联系管理员检查后再修改。'})
      return resolve({routeCode,ruleCode})
    }
    const selectedRules=contexts.map(context=>{
      const matches=context.options.filter(option=>option.ruleCode===context.selectedRuleCode)
      return matches.length===1?matches[0]:undefined
    })
    const selectedRoutes=[...new Set(selectedRules.map(rule=>rule?.routeCode))]
    const routeCode=typeof selectedEntrustment==='boolean'
      ?(selectedEntrustment?'AGENT_COLLECTS':'CUSTOMER_DIRECT')
      :selectedRoutes.length===1?selectedRoutes[0]:undefined
    if(!routeCode)return resolve({issue:'请先选择本笔收款是否委托。'})
    const routeOptions=contexts.map(context=>context.options.filter(option=>option.routeCode===routeCode))
    if(routeOptions.some(matches=>!matches.length||!matches[0].ruleCode.trim()))
      return resolve({routeCode,issue:'所选委托金路线在关联任务中缺少有效发布规则，请核对任务和收款路线。'})
    if(routeOptions.some(matches=>matches.length!==1))
      return resolve({routeCode,issue:'所选委托金路线存在多条发布规则，请联系管理员检查后重试。'})
    const ruleCodes=[...new Set(routeOptions.map(matches=>matches[0].ruleCode))]
    if(ruleCodes.length!==1)
      return resolve({routeCode,issue:'分账任务的委托金发布规则码不一致，请拆分登记。'})
    return resolve({routeCode,ruleCode:ruleCodes[0]})
  })
  // 保存只核对来源与路线完整性，不套用金额、回单和责任计划等提交条件。
  const incomeCommissionRouteIssue=computed(()=>incomeCommissionRoute.value.issue)
  const incomeMappingSelector=computed(()=>{
    const contexts:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[]=receiptTaskRelationships.data.value||[]
    const secondaryTaskType=incomeSecondaryTaskType.value
    if(!form.typeCode||!secondaryTaskType)return undefined
    if(secondaryTaskType==='COMMISSION_COLLECTION'&&form.typeCode==='BID_COMMISSION_INCOME'){
      const {routeCode,ruleCode}=incomeCommissionRoute.value
      return {taskFinanceTypeCode:incomeTaskClassificationPolicy.value?.taskFinanceTypeCode||form.typeCode,
        taskFinanceSecondaryTypeCode:'COLLECTION',secondaryTaskType,registrationKind:'RECEIPT',
        ...(routeCode?{taskRelationshipRouteCode:routeCode}:{}),...(ruleCode?{taskRelationshipRuleCode:ruleCode}:{})} as const
    }
    const storedRoute=recordTaskSelectionUnchanged.value?record.value?.details.taskRelationshipRouteCode:undefined
    const storedRouteCode=typeof storedRoute==='string'?storedRoute:undefined
    const storedRule=recordTaskSelectionUnchanged.value?record.value?.details.taskRelationshipRuleCode:undefined
    const storedRuleCode=typeof storedRule==='string'?storedRule:undefined
    const selectedRules=contexts.map((context:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext)=>context.options.find((option:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext['options'][number])=>option.ruleCode===context.selectedRuleCode))
    const selectedRoutes=[...new Set(selectedRules.map((rule:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext['options'][number]|undefined)=>rule?.routeCode).filter((route:string|undefined):route is string=>Boolean(route)))]
    const taskContextsResolved=contexts.length===relationshipTaskIds.value.length
      &&contexts.every((context:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext)=>relationshipTaskIds.value.includes(context.taskId))
    const taskRoutesResolved=taskContextsResolved&&contexts.length>0&&selectedRules.every(rule=>Boolean(rule?.routeCode))
    const storedRouteOptions=storedRouteCode&&storedRuleCode&&taskContextsResolved&&contexts.length===1
      ?contexts[0].options.filter(option=>option.routeCode===storedRouteCode&&option.ruleCode===storedRuleCode)
      :[]
    const storedCommissionRoute=secondaryTaskType==='COMMISSION_COLLECTION'&&recordTaskSelectionUnchanged.value&&Boolean(record.value)
    const storedRoutePairInvalid=storedCommissionRoute
      &&(!taskContextsResolved||contexts.length!==1||storedRouteOptions.length!==1)
    const sourceRouteCode=storedCommissionRoute
      ?storedRoutePairInvalid?undefined:storedRouteOptions[0]?.routeCode
      :storedRouteCode||((taskRoutesResolved&&selectedRoutes.length===1)?selectedRoutes[0]:undefined)
    const sourceRuleCode=storedCommissionRoute
      ?storedRoutePairInvalid?undefined:storedRouteOptions[0]?.ruleCode
      :taskContextsResolved&&selectedRules.length===1?selectedRules[0]?.ruleCode:undefined
    const taskRelationshipRouteCode=newCommissionIncome.value&&typeof form.entrusted==='boolean'
      ?(form.entrusted?'AGENT_COLLECTS':'CUSTOMER_DIRECT'):sourceRouteCode
    const taskRelationshipRuleCode=taskContextsResolved&&selectedRules.length===1
      ?(newCommissionIncome.value
        ?contexts[0]?.options.find(option=>option.routeCode===taskRelationshipRouteCode)?.ruleCode
        :sourceRuleCode):undefined
    return { taskFinanceTypeCode:incomeTaskClassificationPolicy.value?.taskFinanceTypeCode||form.typeCode, taskFinanceSecondaryTypeCode:'COLLECTION', secondaryTaskType, registrationKind:'RECEIPT', ...(incomeTaskContextCode.value?{taskContextCode:incomeTaskContextCode.value}:{}), ...(taskRelationshipRouteCode?{taskRelationshipRouteCode}:{}), ...(taskRelationshipRuleCode?{taskRelationshipRuleCode}:{}) } as const
  })
  const defaultIncomeEntrustmentControl:FinanceRegistrationFormPolicy['entrustment']={control:'USER_SELECTABLE',visible:true,note:'尚未解析到财务二级任务往来路线，由登记人逐笔选择本笔是否委托；选择“待确定”时保留为未记录，待任务路线或后续登记确认。'}
  const incomeEntrustmentControl=computed<NonNullable<ReturnType<typeof getFinanceRelationshipEntrustmentPolicy>>>(()=>{
    const policy=incomeMappingSelector.value
      ?getFinanceRelationshipEntrustmentPolicy(incomeMappingSelector.value)||defaultIncomeEntrustmentControl
      :defaultIncomeEntrustmentControl
    return canEditCommissionEntrustment.value
      ?{...policy,lockWhenValueSourcePresent:false,note:'选「否」由当前主体收款，选「是」由所选品牌代收。'}
      :policy
  })
  const incomeMappingCandidates=computed(()=>incomeMappingSelector.value?getFinanceRelationshipMappings(incomeMappingSelector.value):[])
  const resolvedTaskEntrustment=computed(()=>resolveFinanceEntrustmentValue(incomeEntrustmentControl.value,{
    primaryTaskExtension:{bondEntrustmentStatus:bondRefundEntrustmentStatus.value},
    secondaryTask:{taskFinanceRelationshipRoute:{routeCode:incomeMappingSelector.value?.taskRelationshipRouteCode}},
  }))
  const inheritedIncomeEntrustment=computed<boolean|null>(()=>{
    if(incomeEntrustmentControl.value.fixedValue!==undefined)return incomeEntrustmentControl.value.fixedValue
    return typeof resolvedTaskEntrustment.value==='boolean'?resolvedTaskEntrustment.value:null
  })
  const incomeEntrustmentSourceLocked=computed(()=>incomeEntrustmentControl.value.lockWhenValueSourcePresent===true
    &&typeof resolvedTaskEntrustment.value==='boolean')
  const canChooseIncomeEntrustment=computed(()=>canEditMoney.value
    &&incomeEntrustmentControl.value.control==='USER_SELECTABLE'
    &&(incomeSecondaryTaskType.value!=='COMMISSION_COLLECTION'||canEditCommissionEntrustment.value)
    &&!incomeEntrustmentSourceLocked.value)
  const effectiveEntrusted=computed<boolean|null>(()=>{
    if(bondRefundNotice.value)return true
    if(canChooseIncomeEntrustment.value)return form.entrusted??(newCommissionIncome.value?inheritedIncomeEntrustment.value:null)
    if(incomeEntrustmentSourceLocked.value)return resolvedTaskEntrustment.value ?? null
    if(recordTaskSelectionUnchanged.value&&record.value&&typeof record.value.details.entrusted==='boolean')return record.value.details.entrusted
    return inheritedIncomeEntrustment.value ?? null
  })
  const incomeEntrustmentPayload=computed<boolean|null|undefined>(()=>{
    if(canChooseIncomeEntrustment.value)return effectiveEntrusted.value
    return typeof effectiveEntrusted.value==='boolean'?effectiveEntrusted.value:undefined
  })
  const incomeMapping=computed(()=>{
    if(!incomeMappingSelector.value)return undefined
    const entrusted=effectiveEntrusted.value
    return getFinanceRelationshipMapping({...incomeMappingSelector.value,...(typeof entrusted==='boolean'?{entrusted}:{})})
  })
  const signedSettlementAmount=computed(()=>{
    const snapshot=settlementSnapshot.data.value
    if(!snapshot||snapshot.status!=='CONFIRMED')return null
    const amount=snapshot.preview.calculations[snapshot.formulaCode]?.settlementAmount
    return typeof amount==='number'&&Number.isFinite(amount)?amount:null
  })
  const incomeAmountSources=computed(()=>({
    ...(signedSettlementAmount.value===null?{}:{APPROVED_SETTLEMENT_NET_AMOUNT:signedSettlementAmount.value}),
    ...(incomeSecondaryTaskType.value==='BOND_REFUND'
      ?{REGISTRATION_PRINCIPAL_AMOUNT:Math.max(0,Number(form.amount||0)-Number(form.interestAmount||0))}
      :{}),
  }))
  const incomeMappedAmountEntry=computed(()=>incomeMapping.value?resolveFinanceMappingAmountEntry(incomeMapping.value,{
    registrationAmount:Number(form.amount||0),amountBySource:incomeAmountSources.value,settlementStatus:settlementSnapshot.data.value?.status,
  }):undefined)
  const incomeAmountFieldLabel=computed(()=>{
    const label=incomeMapping.value?.formPolicy.amountEntry?.label
    return label&&label!=='登记金额'?`${label}（元）`:'到款金额（元，含利息）'
  })
  const incomeCurrentSubjectSnapshot=computed(()=>{
    const subjectId=resolvedSubjectId.value
    if(!subjectId)return undefined
    const name=subjects.data.value?.find((item:apiTypesFinanceTypes.InternalFinanceSubject)=>item.subjectId===subjectId)?.subjectName
      ||incomeContext.data.value?.subjectName||'当前投标部'
    return {id:subjectId,name}
  })
  const incomeMappingTaskContext=computed(()=>{
    const contexts=receiptTaskRelationships.data.value||[]
    return contexts.find((context:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext)=>context.taskId===sourceTaskId.value)
      ||(!sourceTaskId.value&&contexts.length===1?contexts[0]:undefined)
  })
  const incomeEffectiveParticipants=computed(()=>{
    const participants:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext['participants']=incomeMappingTaskContext.value?.participants||[]
    const selected=options.selectedAgent.value
    if(!selected||incomeSecondaryTaskType.value!=='COMMISSION_COLLECTION'
      ||incomeMapping.value?.cashPlan.eventCreation!=='EXTERNAL_LEDGER_ONLY')return participants
    return participants.map(participant=>participant.role==='AGENT'
      ?{...participant,counterpartyKind:'SUBJECT',counterpartyId:selected.id,financeSubjectId:selected.id,nameSnapshot:selected.name,resolutionStatus:'RESOLVED'}
      :participant)
  })
  const settlementCounterpartyParticipant = computed(() => resolveSettlementCounterparty(
    settlementSnapshot.data.value?.preview, incomeEffectiveParticipants.value, subjects.data.value))
  const settlementCounterparty = computed(() => settlementCounterpartyParticipant.value?.party)
  const incomeRelationshipResolutionContext=computed<FinanceRelationshipResolutionContext|undefined>(()=>{
    const mapping=incomeMapping.value
    const sourceBond=bondRefundSourceBond.value
    const refundReceipt = incomeSecondaryTaskType.value === 'BOND_REFUND' && !bondRefundNotice.value
    const refundSubjectId = record.value?.subjectId || sourceBond?.counterpartySubjectId
    const currentSubject = refundReceipt && refundSubjectId ? {
      id: refundSubjectId,
      name: record.value?.subjectName || sourceBond?.counterpartyName || '',
    } : incomeCurrentSubjectSnapshot.value
    if(!mapping||!currentSubject)return undefined
    const participants=incomeEffectiveParticipants.value
    const resolveParticipant=(role:string)=>resolveFinanceTaskParticipant(participants,role)?.party
    const payerName = form.remitterName.trim()
    const registrationPayer=mapping.cashPlan.payerRole==='REGISTRATION_INPUT'&&payerName
      ?{id:'REGISTRATION_PAYER',name:payerName}:undefined
    const registrationPayee=mapping.cashPlan.payeeRole==='REGISTRATION_INPUT'
      ?currentSubject:undefined
    const sourcePaymentCounterparty=sourceBond?.counterpartySubjectId
      ?{ id:sourceBond.counterpartySubjectId, name:sourceBond.counterpartyName || resolveParticipant('SOURCE_PAYMENT_COUNTERPARTY')?.name || '' }
      :resolveParticipant('SOURCE_PAYMENT_COUNTERPARTY')
    return {
      currentSubject,
      customer:resolveParticipant('CUSTOMER'),
      owner:resolveParticipant('OWNER'),
      agent:resolveParticipant('AGENT'),
      settlementCounterparty: settlementCounterparty.value,
      sourcePaymentCounterparty,
      amount:Number(form.amount||0),
      amountBySource:{...incomeAmountSources.value},
      registrationPayer,
      registrationPayee,
      registrationAccountSubject:refundReceipt ? registrationPayer : currentSubject,
    }
  })
  const incomeMappedCashPlan=computed(()=>incomeMapping.value&&incomeRelationshipResolutionContext.value
    ?resolveFinanceCashPlan(incomeMapping.value,incomeRelationshipResolutionContext.value):undefined)
  const incomeMappedRelationshipPlan=computed(()=>incomeMapping.value&&incomeRelationshipResolutionContext.value
    ?resolveFinanceRelationshipPlan(incomeMapping.value,incomeRelationshipResolutionContext.value):undefined)
  const incomeCashEventExternal=computed(()=>bondRefundNotice.value||(incomeMapping.value
    ?incomeMapping.value.cashPlan.eventCreation==='EXTERNAL_LEDGER_ONLY'
    :recordTaskSelectionUnchanged.value&&record.value?.details.relationshipCashEventCreation==='EXTERNAL_LEDGER_ONLY'))
  const incomeAmountInputMaximum=computed(()=>incomeSecondaryTaskType.value==='BOND_REFUND'
    ?bondRefundPrincipalLimit.value===undefined?undefined:bondRefundPrincipalLimit.value+(form.interestAmount??0)
    :999999999999.99)
  const incomeMappedAmountReference=computed(()=>{
    if(incomeSecondaryTaskType.value==='BOND_REFUND'){
      if(bondRefundSource.error.value)return '未能读取绑定的保证金支付记录。'
      if(bondRefundSource.isLoading.value||bondRefundSource.isFetching.value)return '正在读取可回收金额。'
      if(bondRefundSourceBond.value?.bondTypeCode!=='BID_BOND'||bondRefundPrincipalLimit.value===undefined)return '未读取到可回收金额，暂不能提交。'
      return `本次回收本金不得超过可回收保证金 ¥${money(bondRefundPrincipalLimit.value)}。`
    }
    return ''
  })
  const incomeMappingSubmissionBlock=computed(()=>{
    if(form.typeCode==='OTHER_INCOME'&&!form.linkedTask)return undefined
    if(bondRefundNotice.value){
      if(incomeMappingTaskIds.value.length!==1||form.split)return '委托保证金退款通知必须逐笔绑定一个保证金回收任务，不能合并分账。'
      return undefined
    }
    if(incomeCommissionRouteIssue.value)return incomeCommissionRouteIssue.value
    if(relationshipTaskIds.value.length&&receiptTaskRelationships.error.value)
      return `读取关联二级任务财务参与方失败：${receiptTaskRelationships.error.value.message}`
    if(relationshipTaskIds.value.length&&(receiptTaskRelationships.isLoading.value||receiptTaskRelationships.isFetching.value
      ||(receiptTaskRelationships.data.value?.length||0)!==relationshipTaskIds.value.length))
      return '正在读取关联二级任务的收付款主体与账号规则，请稍后提交。'
    if(!incomeMappingSelector.value)return '待确认：请先选择财务二级任务并确认收款业务类型。'
    const classificationBlock=financeTaskClassificationSubmissionBlock(incomeTaskClassificationPolicy.value,form.typeCode)
    if(classificationBlock)return classificationBlock
    if(!incomeMapping.value){
      if(!incomeMappingCandidates.value.length)return '待确认：当前任务和收款业务类型尚未配置完整办理规则，只能保存草稿。'
      if(incomeEntrustmentControl.value.control==='USER_SELECTABLE'&&effectiveEntrusted.value===null)return '请先选择本笔收款是否委托。'
      return '待确认：当前任务信息不足以确定办理方式，请核对任务路线和委托选项。'
    }
    if(incomeSecondaryTaskType.value==='BOND_REFUND'&&effectiveEntrusted.value===null){
      return bondRefundEntrustmentStatus.value==='CONFLICT'
        ?'关联投标任务拓展中的保证金委托状态存在冲突，暂不能提交回收登记。'
        :'关联投标任务拓展尚未记录保证金是否委托，暂不能提交回收登记。'
    }
    const amountEntry=incomeMappedAmountEntry.value
    if(amountEntry?.valueSource==='APPROVED_SETTLEMENT_NET_AMOUNT'&&settlementSnapshot.isFetching.value)
      return '正在核对已确认结算金额，请稍后提交。'
    if(amountEntry?.valueSource==='APPROVED_SETTLEMENT_NET_AMOUNT'&&settlementSnapshot.error.value)
      return `读取已生成结算金额失败：${settlementSnapshot.error.value.message}`
    const amountEntryBlock=financeMappingAmountEntrySubmissionBlock(amountEntry)
    if(amountEntryBlock)return amountEntryBlock
    const mappedCash=incomeMappedCashPlan.value
    if(!mappedCash)return '待确认：本次收款的汇款方、收款方或账号归属主体尚未确定，请检查任务信息。'
    if(incomeMapping.value.cashPlan.eventCreation!=='EXTERNAL_LEDGER_ONLY'&&!mappedCash.payer)
      return '待确认：汇款方尚未从任务资料中确定。'
    if(incomeMapping.value.cashPlan.eventCreation!=='EXTERNAL_LEDGER_ONLY'&&!mappedCash.payee)
      return '待确认：收款方尚未从任务资料中确定。'
    if(mappedCash.accountSubjectRole!=='NOT_APPLICABLE'&&!mappedCash.accountSubject)
      return '待确认：收款账号归属主体尚未确定，请检查任务绑定的主体信息。'
    if(form.split&&incomeMapping.value.formPolicy.multiTaskPolicy==='ONE_TASK_PER_REGISTRATION')
      return '当前收款路线不支持分账，请取消分账后逐笔登记。'
    if(incomeMappingTaskIds.value.length>1){
      if(!form.split)return '同一收款登记关联多个二级任务时必须选择分账。'
      if(incomeMapping.value.formPolicy.multiTaskPolicy!=='SPLIT_ONLY_SAME_RECEIVING_SUBJECT')return '当前收款类型不支持关联多个二级任务，请拆分登记。'
      const contexts:apiTypesFinanceTypes.InternalTaskFinanceRelationshipContext[]=receiptTaskRelationships.data.value||[]
      if(contexts.length!==incomeMappingTaskIds.value.length)return '正在读取分账任务的收款责任主体，请稍后再提交。'
      if(incomeSecondaryTaskType.value==='COMMISSION_COLLECTION'){
        const defaultRoutes=contexts.map(context=>context.options.find(option=>option.ruleCode===context.selectedRuleCode)?.routeCode)
        if(new Set(defaultRoutes).size!==1)
          return '分账任务的委托路线不一致，请先统一修改各任务财务设定，或拆分登记。'
      }
      const signatures:string[]=[]
      for(const context of contexts){
        if(context.taskType!==incomeSecondaryTaskType.value)return '分账任务的类型或收款科目不同，不能合并在一张登记中。'
        const classification=getFinanceTaskClassificationPolicy({secondaryTaskType:context.taskType,registrationKind:'RECEIPT',taskContextCode:incomeTaskContextCode.value})
        if(!classification||financeTaskClassificationSubmissionBlock(classification,form.typeCode))
          return '分账任务的类型或收款科目不同，不能合并在一张登记中。'
        const taskRoute=context.taskType==='COMMISSION_COLLECTION'?incomeMappingSelector.value.taskRelationshipRouteCode
          :context.options.find(option=>option.ruleCode===context.selectedRuleCode)?.routeCode
        const mapping=getFinanceRelationshipMapping({...incomeMappingSelector.value,secondaryTaskType:context.taskType,
          taskFinanceTypeCode:classification.taskFinanceTypeCode,taskRelationshipRouteCode:taskRoute,
          ...(typeof effectiveEntrusted.value==='boolean'?{entrusted:effectiveEntrusted.value}:{})})
        if(!mapping||mapping.mappingCode!==incomeMapping.value.mappingCode||mapping.formPolicy.multiTaskPolicy!=='SPLIT_ONLY_SAME_RECEIVING_SUBJECT')
          return '分账任务的本笔收款路线或办理规则不同，请拆分登记。'
        const participantIdentity=(role:string):string|undefined=>{
          if(role==='CURRENT_SUBJECT'||role==='REGISTRATION_INPUT'||role==='FROM_REGISTRATION')return resolvedSubjectId.value||undefined
          if(role==='NOT_APPLICABLE')return role
          if(role==='AGENT'&&context.taskType==='COMMISSION_COLLECTION'&&options.selectedAgent.value)
            return JSON.stringify(['SUBJECT',options.selectedAgent.value.id,options.selectedAgent.value.id])
          const participant=resolveFinanceTaskParticipant(context.participants,role)
          return participant?JSON.stringify([participant.counterpartyKind,participant.counterpartyId,participant.financeSubjectId]):undefined
        }
        const receivingSubject=participantIdentity(mapping.cashPlan.payeeRole)
        const accountSubject=participantIdentity(mapping.formPolicy.accounts.receiptAccountSubject)
        const responsibilityParties=mapping.relationshipPlan.legs.map(leg=>({code:leg.responsibilityCode,
          creditor:participantIdentity(leg.creditorRole),debtor:participantIdentity(leg.debtorRole)}))
        if(!receivingSubject||!accountSubject||responsibilityParties.some(party=>!party.creditor||!party.debtor))
          return '待确认：分账任务的收款责任主体或往来对象尚未确定，暂不能合并登记。'
        signatures.push(JSON.stringify({receivingSubject,accountSubject,responsibilityParties}))
      }
      if(new Set(signatures).size!==1)return '分账任务的收款责任主体、账户归属或往来对象不同，请拆分登记。'
    }
    // 新建表单尚未填写本次金额时，不展示由零金额推导出的内部责任校验；提交时仍由表单金额校验拦截。
    if(amountEntry?.inputMode==='EDITABLE'&&(form.amount==null||form.amount<=0))return undefined
    if(incomeMapping.value.relationshipPlan.mode==='FROM_SETTLEMENT_RESULT'){
      const relationshipPlan=incomeMappedRelationshipPlan.value
      if(!relationshipPlan?.ready)return '待确认：尚未取得已确认结算结果对应的往来信息。'
      if(relationshipPlan.obligations.length!==1)return '待确认：结算登记必须对应一条已确认的结算往来。'
    }
    if(incomeMapping.value.relationshipPlan.mode==='MATERIALIZE') {
      const relationshipPlan=incomeMappedRelationshipPlan.value
      if(!relationshipPlan?.ready)return '待确认：往来主体、金额或应收应付方向尚未确定，请检查任务主体及收款金额。'
    }
    return financeRelationshipMappingSubmissionBlock(incomeMapping.value)
  })
  return {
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
  }
}
