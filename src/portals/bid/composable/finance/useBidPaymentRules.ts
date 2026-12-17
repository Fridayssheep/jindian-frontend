import { resolveSettlementCounterparty } from './settlementCounterparty'
import { createUuid } from '../../../../shared/createUuid'
import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import type { ExpenseClaim } from '../../services/expenseClaimApi'
import { hasInternalSession, internalIdentity } from '../../services/identityaccess/sessionScope'
import { listExpenseClaims } from '../../services/expenseClaimApi'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import type { GeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi'
import type { InternalTenderWorkTaskRow, InternalTenderCaseSnapshotResponse } from '../../services/task/tenderTaskTypes'
import type { InternalTaskFinanceRelationshipContext, InternalFinanceSubject, InternalFinanceWorkflow, InternalSettlementWorkflowSnapshot } from '../../services/finance/types'
import type { InternalFinanceContext } from '../../services/finance/directory'
import type { FinanceRegistrationRelationshipInput } from '../../services/finance/registrations'
import type { PaymentRequestCreationForm } from '../../types/finance/PaymentRequestCreationTypes'
import { FINANCE_TASK_CLASSIFICATION_MAPPING, financeMappingAmountEntrySubmissionBlock, financeRelationshipMappingSubmissionBlock, financeTaskClassificationSubmissionBlock, getFinanceRelationshipCommonFormPolicyValue, getFinanceRelationshipEntrustmentPolicy, getFinanceRelationshipMapping, getFinanceRelationshipMappings, getFinanceTaskClassificationPolicy, resolveFinanceCashPlan, resolveFinanceMappingAmountEntry, resolveFinanceMappingValueSource, resolveFinanceObligations, resolveFinanceRelationshipPlan, resolveFinanceSourceFieldValue, resolveFinanceTaskParticipant, type FinanceRelationshipResolutionContext, type FinanceResolvedTaskParticipant, type FinanceRegistrationFormPolicy } from '../../../../shared/mappings/FinanceRelationshipMapping'
import { entrustmentChoiceFromStatus, type EntrustmentChoice } from '../../../../shared/mappings/FinanceEntrustmentStatus'
import { financePayeeDisplayName, financePayeeMissingItems } from '../../../../shared/mappings/financePayee'
import { canonicalFinanceSubject } from '../../../../shared/mappings/financeSubjects'

type QuerySource<T> = { data: Readonly<Ref<T | undefined>>; isFetching: Readonly<Ref<boolean>>; error: Readonly<Ref<Error | null>> }
export type TaskFinanceParticipant = InternalTaskFinanceRelationshipContext['participants'][number]
export interface BidPaymentRuleForm extends PaymentRequestCreationForm {
  subjectId: string; departmentId: string; typeCode: string; originalBondEventId: string; departmentExpense: boolean
  principalAmount: number; interestAmount: number; entrusted: boolean | null
  registrationTrustorChoice: 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null
  registrationTrusteeChoice: 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null
  registrationTrusteeBrandId: string
  registrationFirstDirection: '' | 'INCOME' | 'OUTFLOW'
}

function sourceQuery<T>(get: () => QuerySource<T>): QuerySource<T> {
  return { data: computed(() => get().data.value), error: computed(() => get().error.value), isFetching: computed(() => get().isFetching.value) }
}

/** 投标来源与关系模型。不创建登记、现金或往来事实，不持有路由和 UI 办理。 */
export function useBidPaymentRules(options: {
  kind: Readonly<Ref<'PAYMENT' | 'INCOME'>>; recordId: Readonly<Ref<string>>; draftId: Readonly<Ref<string>>; taskId: Readonly<Ref<string>>
  creating: Readonly<Ref<boolean>>; isListMode: Readonly<Ref<boolean>>; isEditableForm: Readonly<Ref<boolean>>
  form: BidPaymentRuleForm
  feeLineClassificationTasks: Readonly<Ref<{ taskId: string; taskType: string }[]>>
  sources: {
    task: () => QuerySource<InternalTenderWorkTaskRow>
    relationships: () => QuerySource<InternalTaskFinanceRelationshipContext>
    classificationContexts: () => QuerySource<{ taskId: string; taskType: string; taskContextCode?: string; participants: TaskFinanceParticipant[] }[]>
    snapshot: () => QuerySource<InternalTenderCaseSnapshotResponse>
    context: () => QuerySource<InternalFinanceContext>
    general: () => QuerySource<GeneralTenderTaskDefinition>
    settlement: () => QuerySource<InternalSettlementWorkflowSnapshot | null>
    subjects: () => QuerySource<InternalFinanceSubject[]>
    bondBrands: () => QuerySource<{ id: string; name: string }[]>
    record: () => InternalFinanceWorkflow | undefined
    activeSubject: () => Pick<InternalFinanceSubject, 'subjectId' | 'subjectName'> | undefined
    classificationCodes: () => { primary: string; secondary: string }
  }
}) {
  const { kind, recordId, taskId, creating, isListMode, isEditableForm, form, feeLineClassificationTasks, sources } = options
  const taskQuery = sourceQuery(sources.task)
  const taskRelationshipsQuery = sourceQuery(sources.relationships)
  const feeLineClassificationContextQuery = sourceQuery(sources.classificationContexts)
  const snapshotQuery = sourceQuery(sources.snapshot)
  const paymentContextQuery = sourceQuery(sources.context)
  const generalDefinitionQuery = sourceQuery(sources.general)
  const settlementSnapshotQuery = sourceQuery(sources.settlement)
  const subjectsQuery = sourceQuery(sources.subjects)
  const bondBrandsQuery = sourceQuery(sources.bondBrands)
  const activeSubject = computed(sources.activeSubject)
  const record = computed(sources.record)
  const isNewForm = computed(() => !recordId.value && (creating.value || !isListMode.value))
  function hasRegistrationRelationshipInputVersion(value: unknown): boolean {
    return [1, 2, 3].includes(Number(value))
  }
  const registrationRelationshipTask = computed(() => kind.value === 'PAYMENT' && bondPrincipalTask.value
    && (isNewForm.value || bondPaymentTypeNeedsUpdate.value
      || hasRegistrationRelationshipInputVersion(record.value?.details?.relationshipInputVersion)))
  const bondPrincipalTask = computed(() => taskQuery.data.value?.taskType === 'BOND_PAYMENT' && taskRelationshipsQuery.data.value?.bondTypeCode === 'BID_BOND')
  const bondGuaranteeFeeTask = computed(() => taskQuery.data.value?.taskType === 'BOND_PAYMENT' && taskRelationshipsQuery.data.value?.bondTypeCode === 'BID_GUARANTEE_FEE')
  const singleBondPaymentTask = computed(() => bondPrincipalTask.value || bondGuaranteeFeeTask.value)
  const bondPaymentTypeNeedsUpdate = computed(() => {
    const row = record.value
    return Boolean(row && singleBondPaymentTask.value
      && (row.typeCode === 'BID_BOND') !== bondPrincipalTask.value)
  })
  const taskOwnerParticipant = computed(() => taskRelationshipsQuery.data.value?.participants.find((participant: InternalTaskFinanceRelationshipContext['participants'][number]) => participant.role === 'OWNER'))
  const mappingTaskParticipants = computed<TaskFinanceParticipant[]>(() => taskRelationshipsQuery.data.value?.participants
    || feeLineClassificationContextQuery.data.value?.[0]?.participants || [])
  function caseFinanceParticipant(role: string): FinanceResolvedTaskParticipant<TaskFinanceParticipant> | undefined {
    return resolveFinanceTaskParticipant<InternalTaskFinanceRelationshipContext['participants'][number]>(mappingTaskParticipants.value, role)
  }
  const boundBondBrand = computed(() => caseFinanceParticipant('AGENT'))
  const bondTrusteeOptions = computed(() => {
    const bound = boundBondBrand.value?.party
    const alternatives = (bondBrandsQuery.data.value || []).filter(option => option.id !== bound?.id)
    return bound ? [bound, ...alternatives] : alternatives
  })
  const bondTrusteeBrand = computed(() => {
    const id = form.registrationTrusteeBrandId
    if (!id || id === boundBondBrand.value?.financeSubjectId) return boundBondBrand.value
    const party = bondTrusteeOptions.value.find(option => option.id === id)
    const savedName = record.value?.relationshipResponsibilities?.find(row => row.trusteeSubjectId === id)?.trusteeName
    const nameSnapshot = party?.name || savedName || '所选品牌'
    return resolveFinanceTaskParticipant([{
      role: 'AGENT', counterpartyKind: 'SUBJECT', counterpartyId: id, financeSubjectId: id,
      nameSnapshot, resolutionStatus: 'RESOLVED',
    }], 'AGENT')
  })
  function caseFinanceParty(role: string): { id: string; name: string } | undefined {
    const participantParty = caseFinanceParticipant(role)?.party
    if (participantParty) return participantParty
    const snapshotParty = snapshotQuery.data.value?.counterparties.find((party: { role: string }) => party.role === role)
    const financeSubjectId = snapshotParty?.financeSubjectId?.trim()
    if (!financeSubjectId) return undefined
    return { id: financeSubjectId, name: snapshotParty?.partyName?.trim() || role }
  }
  function caseOwnerParty(): { id: string; name: string } | undefined {
    const owner = taskOwnerParticipant.value
    const name = owner?.nameSnapshot?.trim()
    if (!name || name === '未提供') return undefined
    // 这里只给 Mapping 识别实际业务收款对象并展示名称，不代表业主是财务主体。
    return { id: owner?.counterpartyId?.trim() || `OWNER:${taskId.value}`, name }
  }
  const registrationRelationshipPrerequisiteError = computed(() => {
    if (!taskRelationshipsQuery.data.value) return '来源任务财务参与方尚未加载，请稍后重试。'
    if (!form.subjectId) return '当前部门核算主体尚未加载，请稍后重试。'
    if (isNewForm.value && (!paymentContextQuery.data.value || paymentContextQuery.data.value.subjectId !== form.subjectId
      || paymentContextQuery.data.value.departmentId !== form.departmentId)) return '当前办理主体尚未与该部门核算范围匹配，请等待部门财务上下文加载完成。'
    if (!caseFinanceParticipant('CUSTOMER')) return '案卷客户尚未绑定有效财务主体，请先补齐案卷财务参与方。'
    if (form.registrationEntrusted === false) return ''
    if (form.registrationTrustorChoice === 'BOUND_AGENT' && !boundBondBrand.value)
      return '案卷承揽方／品牌公司尚未绑定有效财务主体，请先补齐案卷财务参与方。'
    if (form.registrationTrusteeChoice === 'BOUND_AGENT' && !bondTrusteeBrand.value)
      return '请选择本笔受托品牌。'
    return ''
  })
  type RegistrationPartyChoice = 'CURRENT_SUBJECT' | 'BOUND_AGENT'
  type MappingParticipant = Pick<FinanceResolvedTaskParticipant,
    'role' | 'counterpartyKind' | 'counterpartyId' | 'financeSubjectId' | 'nameSnapshot'>
  function participantForMappingRole(role: string): MappingParticipant | undefined {
    if (role === 'CURRENT_SUBJECT') {
      return {
        role: 'DEPARTMENT',
        counterpartyKind: 'SUBJECT',
        counterpartyId: form.subjectId,
        financeSubjectId: form.subjectId,
        nameSnapshot: activeSubject.value?.subjectName || '当前投标部',
      }
    }
    if (role === 'SETTLEMENT_SOURCE_COUNTERPARTY') return settlementParticipant.value
    if (role === 'CUSTOMER' || role === 'OWNER' || role === 'AGENT') return caseFinanceParticipant(role)
    if (role === 'TRUSTOR') return form.registrationTrustorChoice === 'BOUND_AGENT'
      ? caseFinanceParticipant('AGENT')
      : form.registrationTrustorChoice === 'CURRENT_SUBJECT' ? participantForMappingRole('CURRENT_SUBJECT') : undefined
    if (role === 'TRUSTEE') return form.registrationTrusteeChoice === 'BOUND_AGENT'
      ? bondTrusteeBrand.value
      : form.registrationTrusteeChoice === 'CURRENT_SUBJECT' ? participantForMappingRole('CURRENT_SUBJECT') : undefined
    return undefined
  }
  function participantRoleForMappingChoice(choice: RegistrationPartyChoice | null) {
    return choice === 'CURRENT_SUBJECT' ? 'DEPARTMENT' : choice === 'BOUND_AGENT' ? 'AGENT' : null
  }
  function buildBondRegistrationRelationships(): FinanceRegistrationRelationshipInput[] {
    const mapping = paymentMappingSelector.value
      ? getFinanceRelationshipMapping({ ...paymentMappingSelector.value, entrusted: form.registrationEntrusted === true })
      : undefined
    if (!mapping || mapping.status !== 'CONFIRMED') throw new Error('保证金业务规则待确认，不能生成往来信息。')
    if (registrationRelationshipPrerequisiteError.value) throw new Error(registrationRelationshipPrerequisiteError.value)
    const principalAmount = form.feeLines.reduce((sum, line) => sum + Number(line.amount || 0), 0)
    if (!Number.isFinite(principalAmount) || principalAmount <= 0)
      throw new Error('绑定任务尚未提供有效的保证金本金 P，不能生成往来责任。')
    const customer = caseFinanceParticipant('CUSTOMER')
    const agent = caseFinanceParticipant('AGENT')
    const trustor = participantForMappingRole('TRUSTOR')
    const trustee = participantForMappingRole('TRUSTEE')
    const obligations = resolveFinanceObligations(mapping, {
      currentSubject: { id: form.subjectId, name: activeSubject.value?.subjectName || '当前投标部' },
      customer: customer ? { id: customer.financeSubjectId!, name: customer.nameSnapshot } : undefined,
      agent: agent ? { id: agent.financeSubjectId!, name: agent.nameSnapshot } : undefined,
      trustor: trustor ? { id: trustor.financeSubjectId, name: trustor.nameSnapshot } : undefined,
      trustee: trustee ? { id: trustee.financeSubjectId, name: trustee.nameSnapshot } : undefined,
      amount: principalAmount,
      amountBySource: { LINKED_TASK_BOND_PRINCIPAL: principalAmount },
    })
    if (!obligations.length || obligations.some(row => row.direction === 'PENDING' || !(row.amount > 0))) throw new Error('待确认：保证金对应的往来主体、金额或应收应付方向尚未确定。')
    const principalReferenceId = form.registrationRelationships.find(row => row.principalReferenceId)?.principalReferenceId
      || createUuid()
    const trustorRole = participantRoleForMappingChoice(form.registrationTrustorChoice)
    const trusteeRole = participantRoleForMappingChoice(form.registrationTrusteeChoice)
    const trustorSubjectId = trustor?.financeSubjectId || null
    const trusteeSubjectId = trustee?.financeSubjectId || null
    return obligations.map(obligation => {
      const counterparty = participantForMappingRole(obligation.counterpartyRole)
      if (!counterparty?.counterpartyId || !counterparty.financeSubjectId)
        throw new Error('待确认：保证金对应的往来主体尚未完整绑定。')
      const participantRole = counterparty.role
      const entrustmentLeg = obligation.responsibilityCode === 'BOND_TRUSTOR_TO_TRUSTEE'
      return {
        responsibilityCode: obligation.responsibilityCode,
        principalReferenceId,
        trustorRole: entrustmentLeg ? trustorRole : null,
        trustorSubjectId: entrustmentLeg ? trustorSubjectId : null,
        trusteeRole: entrustmentLeg ? trusteeRole : null,
        trusteeSubjectId: entrustmentLeg ? trusteeSubjectId : null,
        recipientRole: participantRole as 'CUSTOMER' | 'DEPARTMENT' | 'AGENT' | 'OWNER',
        recipientId: counterparty.counterpartyId,
        responsibilitySubjectId: form.subjectId,
        participantRole: participantRole as 'CUSTOMER' | 'DEPARTMENT' | 'AGENT' | 'OWNER',
        counterpartyKind: counterparty.role === 'CUSTOMER' ? 'CUSTOMER' as const : 'SUBJECT' as const,
        counterpartyId: counterparty.counterpartyId,
        counterpartySubjectId: counterparty.financeSubjectId,
        direction: obligation.direction as 'INCOME' | 'OUTFLOW',
        amount: Number(obligation.amount.toFixed(2)),
        cashSubjectId: null,
        cashBearing: false,
      }
    })
  }
  function buildMappedPaymentRelationships(): FinanceRegistrationRelationshipInput[] {
    const mapping = paymentMapping.value
    if (!mapping || !['MATERIALIZE', 'FROM_SETTLEMENT_RESULT'].includes(mapping.relationshipPlan.mode))
      throw new Error('待确认：当前请款尚未确定需要建立的往来。')
    const preview = paymentMappedRelationshipPlan.value
    if (!preview?.ready || preview.obligations.length === 0)
      throw new Error('待确认：往来主体、金额或应收应付方向尚未确定，请检查任务和请款信息。')
    const principalReferenceId = createUuid()
    const supportedRoles = new Set(['CUSTOMER', 'DEPARTMENT', 'AGENT', 'OWNER', 'SETTLEMENT_SOURCE_COUNTERPARTY'])
    return preview.obligations.map(obligation => {
      const mappedLeg = mapping.relationshipPlan.legs.find(leg => leg.responsibilityCode === obligation.responsibilityCode)
        || mapping.relationshipPlan.conditionalLegs?.map(rule => rule.leg).find(leg => leg.responsibilityCode === obligation.responsibilityCode)
      if (!mappedLeg) throw new Error('待确认：请款对应的往来信息不完整，请检查后重试。')
      if (obligation.direction !== 'INCOME' && obligation.direction !== 'OUTFLOW')
        throw new Error('待确认：请款对应的应收应付方向尚未确定。')
      const counterparty = participantForMappingRole(obligation.counterpartyRole)
      if (!counterparty?.counterpartyId || !counterparty.financeSubjectId)
        throw new Error('待确认：请款对应的往来主体尚未绑定。')
      if (!supportedRoles.has(counterparty.role))
        throw new Error('当前请款对应的往来主体类型暂不支持建账，请联系管理员。')
      const counterpartyRole: FinanceRegistrationRelationshipInput['recipientRole'] = mapping.relationshipPlan.mode === 'FROM_SETTLEMENT_RESULT' ? 'SETTLEMENT_SOURCE_COUNTERPARTY' : counterparty.role as FinanceRegistrationRelationshipInput['recipientRole']
      return {
        responsibilityCode: obligation.responsibilityCode,
        principalReferenceId,
        trustorRole: null,
        trustorSubjectId: null,
        trusteeRole: null,
        trusteeSubjectId: null,
        recipientRole: counterpartyRole,
        recipientId: counterparty.counterpartyId,
        responsibilitySubjectId: form.subjectId,
        participantRole: counterpartyRole,
        counterpartyKind: counterparty.counterpartyKind === 'CUSTOMER' ? 'CUSTOMER' as const : 'SUBJECT' as const,
        counterpartyId: counterparty.counterpartyId,
        counterpartySubjectId: counterparty.financeSubjectId,
        direction: obligation.direction,
        amount: Number(obligation.amount.toFixed(2)),
        cashSubjectId: null,
        cashBearing: false,
      }
    })
  }
  function clearPaymentAccount() {
    form.paymentAccountReferenceId = ''
    form.paymentAccountName = ''
    form.paymentBankCard = ''
    form.paymentBankName = ''
  }
  function chooseBondRegistrationEntrusted(value: EntrustmentChoice) {
    const changed = paymentEntrustedChoice.value !== value
    form.registrationEntrusted = value
    form.entrusted = typeof value === 'boolean' ? value : null
    if (value === true) {
      if (!form.registrationTrustorChoice && !form.registrationTrusteeChoice) {
        form.registrationTrustorChoice = 'CURRENT_SUBJECT'
        form.registrationTrusteeChoice = 'BOUND_AGENT'
      }
    } else {
      form.registrationTrustorChoice = null
      form.registrationTrusteeChoice = null
      form.registrationTrusteeBrandId = ''
    }
    if (changed) clearPaymentAccount()
  }
  function chooseBondTrustee(subjectId: string) {
    const choice = subjectId === form.subjectId ? 'CURRENT_SUBJECT' : 'BOUND_AGENT'
    if (choice === 'BOUND_AGENT' && !bondTrusteeOptions.value.some(option => option.id === subjectId)) return
    const brandId = choice === 'BOUND_AGENT' && subjectId !== boundBondBrand.value?.financeSubjectId ? subjectId : ''
    if (form.registrationTrusteeChoice === choice && form.registrationTrusteeBrandId === brandId) return
    form.registrationTrusteeChoice = choice
    form.registrationTrusteeBrandId = brandId
    clearPaymentAccount()
  }
  const persistedPaymentTaskContextCode = computed(() => {
    const row = record.value
    if (kind.value !== 'PAYMENT' || !row || taskQuery.data.value?.taskType !== 'BOND_PAYMENT'
      || hasRegistrationRelationshipInputVersion(row.details?.relationshipInputVersion)) return undefined
    const pair = canonicalFinanceSubject(form.financeCategory, form.financeSubcategory)
    if (row.typeCode === 'BID_BOND' && pair.primary === 'CURRENT_ACCOUNT' && pair.secondary === 'CURRENT_ACCOUNT_01') return 'BID_BOND'
    if (row.typeCode === 'BID_COST' && pair.primary === 'MAIN_COST' && pair.secondary === 'MAIN_COST_11')
      return 'BID_GUARANTEE_FEE'
    return undefined
  })
  const canUsePersistedPaymentTaskContext = computed(() => Boolean(persistedPaymentTaskContextCode.value))
  const persistedPaymentTaskContextIssue = computed(() => {
    if (!canUsePersistedPaymentTaskContext.value) return ''
    if (taskRelationshipsQuery.isFetching.value) return '正在读取来源任务财务信息，请稍候再提交。'
    if (taskRelationshipsQuery.error.value) return '来源任务财务信息暂时无法读取，当前修改可保存；请重新加载后再提交。'
    return ''
  })
  const paymentMappingTaskContext = computed(() => {
    if (taskQuery.data.value) return {
      secondaryTaskType: taskQuery.data.value.taskType,
      taskContextCode: taskRelationshipsQuery.data.value?.bondTypeCode || generalDefinitionQuery.data.value?.financeScenarioCode || persistedPaymentTaskContextCode.value,
    }
    const selectedTasks = feeLineClassificationContextQuery.data.value
    if (!selectedTasks?.length || selectedTasks.length !== feeLineClassificationTasks.value.length) return undefined
    const first = selectedTasks[0]!
    if (selectedTasks.some((task: { taskType: string; taskContextCode?: string }) => task.taskType !== first.taskType || task.taskContextCode !== first.taskContextCode)) return undefined
    return { secondaryTaskType: first.taskType, taskContextCode: first.taskContextCode }
  })
  const taskClassificationMapping = computed(() => {
    const task = paymentMappingTaskContext.value
    if (!task) return undefined
    return FINANCE_TASK_CLASSIFICATION_MAPPING.find(mapping => mapping.selector.secondaryTaskType === task.secondaryTaskType
      && mapping.selector.registrationKind === 'PAYMENT'
      && (!mapping.selector.taskContextCode || mapping.selector.taskContextCode === task.taskContextCode))
  })
  const taskClassificationPolicy = computed(() => {
    const task = paymentMappingTaskContext.value
    return task ? getFinanceTaskClassificationPolicy({ ...task, registrationKind: 'PAYMENT' }) : undefined
  })
  const paymentMappingTaskIds = computed(() => [...new Set([taskId.value, ...form.feeLines.map(line => line.taskId)].filter(Boolean))])
  const paymentMappingTaskId = computed(() => taskId.value || form.feeLines.find(line => line.taskId)?.taskId || '')
  const paymentMappingTaskType = computed(() => taskQuery.data.value?.taskType
    || feeLineClassificationContextQuery.data.value?.find((task: { taskId: string; taskType: string }) => task.taskId === paymentMappingTaskId.value)?.taskType || '')
  const paymentMappingCaseId = computed(() => taskQuery.data.value?.caseId
    || form.feeLines.find(line => line.taskId === paymentMappingTaskId.value)?.caseId || '')
  const expenseClaimsQuery = useQuery<ExpenseClaim[], Error>({
    queryKey: computed(() => ['internal', 'finance', 'expense-claims', paymentMappingCaseId.value, internalAuthorizationKey()]),
    queryFn: () => listExpenseClaims(paymentMappingCaseId.value),
    enabled: computed(() => hasInternalSession.value && kind.value === 'PAYMENT'
      && paymentMappingTaskType.value === 'EXPENSE_REIMBURSEMENT' && Boolean(paymentMappingCaseId.value)),
    retry: false,
    refetchOnWindowFocus: true,
  })
  const taskExpenseClaims = computed<ExpenseClaim[]>(() => (expenseClaimsQuery.data.value || [])
    .filter((claim: ExpenseClaim) => claim.taskId === paymentMappingTaskId.value))
  const submittedExpenseClaim = computed(() => taskExpenseClaims.value.find(claim => claim.state === 'SUBMITTED'))
  const claimUsedElsewhere = computed(() => taskExpenseClaims.value.some(claim => claim.paymentWorkflowRecordId
    && claim.paymentWorkflowRecordId !== (recordId.value || options.draftId.value)))
  const selectedExpenseClaim = computed(() => claimUsedElsewhere.value ? undefined : submittedExpenseClaim.value)
  const reimbursementPayment = computed(() => paymentMappingTaskType.value === 'EXPENSE_REIMBURSEMENT')
  const reimbursementTaskStatus = computed(() => taskQuery.data.value?.status)
  const paymentTaskMappingSelector = computed(() => {
    const task = paymentMappingTaskContext.value
    const taskFinancePath = taskClassificationMapping.value
    if (!task || !taskFinancePath) return undefined
    return {
      taskFinanceTypeCode: taskFinancePath.taskFinanceTypeCode,
      taskFinanceSecondaryTypeCode: taskFinancePath.taskFinanceSecondaryTypeCode,
      ...task,
      registrationKind: 'PAYMENT',
    } as const
  })
  const paymentMappingSelector = computed(() => {
    const taskSelector = paymentTaskMappingSelector.value
    if (!form.financeCategory || !taskSelector) return undefined
    return { ...taskSelector, primaryFinanceTypeCode: form.financeCategory, financeSubcategoryCode: form.financeSubcategory || '*' }
  })
  const directExpensePayment = computed(() => paymentMappingTaskContext.value?.taskContextCode === 'DIRECT_EXPENSE')
  const mainCostPayment = computed(() => directExpensePayment.value
    && canonicalFinanceSubject(form.financeCategory).primary === 'MAIN_COST')
  const paymentMappingCandidates = computed(() => paymentMappingSelector.value
    ? getFinanceRelationshipMappings(paymentMappingSelector.value)
    : [])
  const defaultPaymentEntrustmentControl: FinanceRegistrationFormPolicy['entrustment'] = { control: 'USER_SELECTABLE', visible: true, note: '尚未解析到财务二级任务与映射，由登记人逐笔选择本笔是否委托；选择“待确定”时保留为未记录，待任务路线或后续登记确认。' }
  const paymentEntrustmentControl = computed<FinanceRegistrationFormPolicy['entrustment']>(() => {
    const selector = paymentMappingSelector.value
    const taskSelector = paymentTaskMappingSelector.value
    if (reimbursementPayment.value) {
      if (['COMPLETED', 'CANCELLED'].includes(reimbursementTaskStatus.value || '') && isNewForm.value)
        return { control: 'FIXED_FALSE', visible: true, fixedValue: false, note: '该成本任务已结束，请查看原请款记录。' }
      if (claimUsedElsewhere.value)
        return { control: 'FIXED_FALSE', visible: true, fixedValue: false, note: '该报销单已关联其他请款，请继续办理原单。' }
      return defaultPaymentEntrustmentControl
    }
    if (directExpensePayment.value && !form.financeCategory && taskSelector) {
      return getFinanceRelationshipEntrustmentPolicy({ ...taskSelector, primaryFinanceTypeCode: 'ADMIN_EXPENSE' })
        || defaultPaymentEntrustmentControl
    }
    if (mainCostPayment.value && !form.financeSubcategory) return defaultPaymentEntrustmentControl
    const brandCostRule = mainCostPayment.value && paymentMappingCandidates.value.find(mapping => mapping.selector.entrusted === true)
    if (brandCostRule) return brandCostRule.formPolicy.entrustment
    return (selector && getFinanceRelationshipEntrustmentPolicy(selector))
      || (taskSelector && getFinanceRelationshipEntrustmentPolicy(taskSelector))
      || defaultPaymentEntrustmentControl
  })
  const paymentEntrustmentSourceValue = computed(() => resolveFinanceMappingValueSource(
    paymentEntrustmentControl.value.valueSource,
    {
      primaryTaskExtension: { bondEntrustmentStatus: taskRelationshipsQuery.data.value?.bondEntrustmentStatus },
      registration: { entrusted: form.registrationEntrusted ?? form.entrusted },
    },
  ))
  const paymentEntrustmentSourceChoice = computed(() => entrustmentChoiceFromStatus(paymentEntrustmentSourceValue.value))
  const paymentEntrustmentSourceLocked = computed(() => paymentEntrustmentControl.value.lockWhenValueSourcePresent === true
    && !(singleBondPaymentTask.value && isEditableForm.value)
    && paymentEntrustmentSourceChoice.value !== null)
  const paymentEntrustmentCanSelect = computed(() => isEditableForm.value
    && paymentEntrustmentControl.value.control === 'USER_SELECTABLE'
    && record.value?.details?.paymentPlanPrepared !== true
    && !paymentEntrustmentSourceLocked.value)
  const paymentEntrustedChoice = computed<EntrustmentChoice>({
    get: () => {
      if (isEditableForm.value && paymentEntrustmentControl.value.fixedValue !== undefined)
        return paymentEntrustmentControl.value.fixedValue
      if (record.value) return registrationRelationshipTask.value
        ? (form.registrationEntrusted ?? form.entrusted)
        : (form.entrusted ?? (mainCostPayment.value || reimbursementPayment.value ? false : null))
      if (paymentEntrustmentControl.value.fixedValue !== undefined) return paymentEntrustmentControl.value.fixedValue
      if (paymentEntrustmentSourceLocked.value) return paymentEntrustmentSourceChoice.value
      const choice = registrationRelationshipTask.value ? (form.registrationEntrusted ?? form.entrusted) : form.entrusted
      return choice ?? (isNewForm.value && singleBondPaymentTask.value ? paymentEntrustmentSourceChoice.value : null)
        ?? (mainCostPayment.value || reimbursementPayment.value ? false : null)
    },
    set: value => {
      if (!paymentEntrustmentCanSelect.value) return
      if (registrationRelationshipTask.value) {
        chooseBondRegistrationEntrusted(value)
        return
      }
      const changed = paymentEntrustedChoice.value !== value
      form.entrusted = typeof value === 'boolean' ? value : null
      if (changed) clearPaymentAccount()
    },
  })
  const delegatedReimbursement = computed(() => reimbursementPayment.value && paymentEntrustedChoice.value === true)
  const delegatedTaskCost = computed(() => (reimbursementPayment.value || mainCostPayment.value) && paymentEntrustedChoice.value === true)
  const paymentMapping = computed(() => {
    if (!paymentMappingSelector.value) return undefined
    const entrusted = paymentEntrustedChoice.value
    return getFinanceRelationshipMapping({ ...paymentMappingSelector.value, ...(typeof entrusted === 'boolean' ? { entrusted } : {}) })
  })
  const paymentAccountSubjectRole = computed(() => paymentMapping.value?.formPolicy.accounts.paymentAccountSubject
    ?? (delegatedTaskCost.value ? 'AGENT' : undefined))
  const signedSettlementAmount = computed(() => {
    const snapshot = settlementSnapshotQuery.data.value
    if (!snapshot || snapshot.status !== 'CONFIRMED') return null
    const calculation = snapshot.preview.calculations[snapshot.formulaCode]
    const amount = calculation?.settlementAmount
    return typeof amount === 'number' && Number.isFinite(amount) ? amount : null
  })
  const settlementParticipant = computed(() => resolveSettlementCounterparty(
    settlementSnapshotQuery.data.value?.preview, mappingTaskParticipants.value, subjectsQuery.data.value))
  const settlementCounterparty = computed(() => settlementParticipant.value?.party)
  const paymentAmountSources = computed(() => {
    const taskAmount = form.feeLines.reduce((sum, line) => sum + Number(line.amount || 0), 0)
    const hasTaskAmount = typeof taskAmount === 'number' && Number.isFinite(taskAmount)
    return {
      ...(bondPrincipalTask.value && hasTaskAmount ? { LINKED_TASK_BOND_PRINCIPAL: taskAmount } : {}),
      ...(selectedExpenseClaim.value ? { APPROVED_REIMBURSEMENT_COST: selectedExpenseClaim.value.amount } : {}),
      ...(signedSettlementAmount.value !== null ? { APPROVED_SETTLEMENT_NET_AMOUNT: signedSettlementAmount.value } : {}),
    }
  })
  const paymentAmountEntryMapping = computed(() => {
    if (paymentMapping.value) return paymentMapping.value
    const commonPolicy = paymentMappingSelector.value
      ? getFinanceRelationshipCommonFormPolicyValue(paymentMappingSelector.value, 'amountEntry')
      : undefined
    return commonPolicy ? paymentMappingCandidates.value[0] : undefined
  })
  const paymentMappedAmountEntry = computed(() => paymentAmountEntryMapping.value
    ? resolveFinanceMappingAmountEntry(paymentAmountEntryMapping.value, {
      registrationAmount: Number(form.amount || 0),
      amountBySource: paymentAmountSources.value,
      settlementStatus: settlementSnapshotQuery.data.value?.status,
    })
    : undefined)
  const paymentAmountLocked = computed(() => Boolean(selectedExpenseClaim.value) || paymentMappedAmountEntry.value?.inputMode === 'READ_ONLY')
  const singleTaskPaymentRegistration = computed(() => singleBondPaymentTask.value
    || paymentMappingTaskIds.value.length > 0 && paymentMapping.value?.formPolicy.multiTaskPolicy === 'ONE_TASK_PER_REGISTRATION')
  const paymentRelationshipResolutionContext = computed<FinanceRelationshipResolutionContext | undefined>(() => {
    const mapping = paymentMapping.value
    if (!mapping || !form.subjectId) return undefined
    const currentSubject = {
      id: form.subjectId,
      name: subjectsQuery.data.value?.find((row: InternalFinanceSubject) => row.subjectId === form.subjectId)?.subjectName || '当前投标部',
    }
    const selectedParticipant = (role: string) => {
      const participant = participantForMappingRole(role)
      return participant?.financeSubjectId
        ? { id: participant.financeSubjectId, name: participant.nameSnapshot || role }
        : undefined
    }
    const registrationPayer = mapping.cashPlan.payerRole === 'REGISTRATION_INPUT' ? currentSubject : undefined
    const payeeName = financePayeeDisplayName(form)
    const registrationPayee = mapping.cashPlan.payeeRole === 'REGISTRATION_INPUT' && payeeName
      ? { id: form.payeeCounterpartyObjectId || payeeName, name: payeeName }
      : undefined
    const claimedEmployee = selectedExpenseClaim.value?.recipientPersonId && selectedExpenseClaim.value.recipientNameSnapshot?.trim()
      ? { id: selectedExpenseClaim.value.recipientPersonId, name: selectedExpenseClaim.value.recipientNameSnapshot.trim() }
      : undefined
    const selectedPersonalEmployee = ['APPLICANT', 'PERSON'].includes(form.payeeType) && form.payeePersonId.trim() && form.payeeName.trim()
      ? { id: form.payeePersonId.trim(), name: form.payeeName.trim() }
      : undefined
    const manualEmployee = form.payeeType === 'PERSON' && !form.personalPayeeId && !form.payeeAccountReferenceId && financePayeeDisplayName(form)
      ? { id: financePayeeDisplayName(form), name: financePayeeDisplayName(form) }
      : undefined
    const employee = claimedEmployee || selectedPersonalEmployee || manualEmployee
    return {
      currentSubject,
      customer: mapping.relationshipPlan.mode === 'FROM_SETTLEMENT_RESULT' ? settlementCounterparty.value : caseFinanceParty('CUSTOMER'),
      owner: caseOwnerParty(),
      agent: mapping.formPolicy.accounts.paymentAccountSubject === 'AGENT'
        ? selectedParticipant('AGENT')
        : caseFinanceParty('AGENT'),
      settlementCounterparty: settlementCounterparty.value,
      trustor: selectedParticipant('TRUSTOR'),
      trustee: selectedParticipant('TRUSTEE'),
      employee,
      amount: Number(form.amount || 0),
      amountBySource: { ...paymentAmountSources.value },
      registrationPayer,
      registrationPayee,
      registrationAccountSubject: mapping.formPolicy.accounts.receiptAccountSubject === 'FROM_REGISTRATION'
        ? {
          id: 'REGISTRATION_RECEIPT_ACCOUNT',
          name: form.payeeAccountName.trim() || form.payeeName.trim() || '本次登记收款方',
        }
        : currentSubject,
    }
  })
  const paymentMappedCashPlan = computed(() => paymentMapping.value && paymentRelationshipResolutionContext.value
    ? resolveFinanceCashPlan(paymentMapping.value, paymentRelationshipResolutionContext.value)
    : undefined)
  const paymentMappedRelationshipPlan = computed(() => paymentMapping.value && paymentRelationshipResolutionContext.value
    ? resolveFinanceRelationshipPlan(paymentMapping.value, paymentRelationshipResolutionContext.value)
    : undefined)
  const paymentMappingSubmissionBlock = computed(() => {
    if (kind.value !== 'PAYMENT') return undefined
    const classification = sources.classificationCodes()
    const classificationBlock = financeTaskClassificationSubmissionBlock(taskClassificationPolicy.value, classification.primary, classification.secondary)
    if (classificationBlock) return classificationBlock
    if (taskId.value && (taskRelationshipsQuery.error.value || taskRelationshipsQuery.isFetching.value || !taskRelationshipsQuery.data.value))
      return '来源任务财务信息尚未读取成功，请重新加载后再提交。'
    if (!paymentMappingSelector.value) return '待确认：请先选择财务二级任务并完成财务科目。'
    if (!paymentMapping.value) {
      if (!paymentMappingCandidates.value.length) return '待确认：当前任务和财务科目尚未配置完整办理规则，只能保存草稿。'
      if (paymentEntrustmentControl.value.control === 'USER_SELECTABLE' && typeof paymentEntrustedChoice.value !== 'boolean')
        return '请先选择本笔请款是否委托。'
      return '待确认：当前任务信息不足以确定办理方式，请核对任务分类和委托选项。'
    }
    const cash = paymentMappedCashPlan.value
    if (delegatedTaskCost.value && !caseFinanceParticipant('AGENT'))
      return '请先为一级任务绑定有效的品牌公司，才能提交委托代付请款。'
    const payeeMissing = financePayeeMissingItems(form)
    if (payeeMissing.length) return `请补全收款账户信息：${payeeMissing[0]}`
    if (!cash?.payer) return '待确认：付款方尚未从任务或请款信息中确定。'
    if (!cash.payee) return paymentMapping.value.cashPlan.payeeRole === 'EMPLOYEE'
      ? '待确认：请确认报销人员或填写实际收款人姓名。'
      : '待确认：收款方尚未从一级任务主体信息中确定。'
    if (cash.accountSubjectRole !== 'NOT_APPLICABLE' && !cash.accountSubject)
      return '待确认：付款账号归属主体尚未确定，请检查任务绑定的主体信息。'
    if (cash.receiptAccountSubjectRole !== 'NOT_APPLICABLE' && !cash.receiptAccountSubject)
      return '待确认：收款账号归属主体尚未确定，请检查任务绑定的主体信息。'
    const amountEntry = paymentMappedAmountEntry.value
    if (amountEntry?.valueSource === 'APPROVED_SETTLEMENT_NET_AMOUNT' && settlementSnapshotQuery.isFetching.value)
      return '正在核对已确认结算金额，请稍后提交。'
    if (amountEntry?.valueSource === 'APPROVED_SETTLEMENT_NET_AMOUNT' && settlementSnapshotQuery.error.value)
      return `读取已生成结算金额失败：${settlementSnapshotQuery.error.value.message}`
    const amountEntryBlock = financeMappingAmountEntrySubmissionBlock(amountEntry)
    if (amountEntryBlock) return amountEntryBlock
    if (paymentMapping.value.relationshipPlan.mode === 'FROM_SETTLEMENT_RESULT') {
      const relationshipPlan = paymentMappedRelationshipPlan.value
      if (!relationshipPlan?.ready) return '待确认：尚未取得已确认结算结果对应的往来信息。'
      if (relationshipPlan.obligations.length !== 1) return '待确认：结算登记必须对应一条已确认的结算往来。'
    }
    if (paymentMapping.value.relationshipPlan.mode === 'MATERIALIZE') {
      const relationshipPlan = paymentMappedRelationshipPlan.value
      if (!relationshipPlan?.ready) return '待确认：往来主体、金额或应收应付方向尚未确定，请检查任务和请款信息。'
      if (relationshipPlan.obligations.length === 0) return '待确认：当前请款尚未确定需要建立的往来。'
    }
    if (reimbursementPayment.value) {
      if (expenseClaimsQuery.isLoading.value || expenseClaimsQuery.isFetching.value) return '正在读取已提交的报销单，请稍候。'
      if (expenseClaimsQuery.error.value) return `读取报销单失败：${expenseClaimsQuery.error.value.message}`
      if (claimUsedElsewhere.value) return '该报销单已关联其他请款，请继续办理原单。'
      if (selectedExpenseClaim.value && (Number(form.amount) !== Number(selectedExpenseClaim.value.amount)
        || form.payeeName.trim() !== selectedExpenseClaim.value.recipientNameSnapshot))
        return '已关联正式报销单，报销金额和收款人须与报销单一致。'
      if (selectedExpenseClaim.value && form.payeePersonId !== selectedExpenseClaim.value.recipientPersonId)
        return '请使用正式报销单指定的收款人员。'
      if (selectedExpenseClaim.value && form.payeeType === 'UNIT') return '正式报销单须向原收款人付款。'
    }
    const count = paymentMappingTaskIds.value.length
    if (count > 1 && paymentMapping.value.formPolicy.multiTaskPolicy === 'ONE_TASK_PER_REGISTRATION') return '当前财务科目类型只允许关联一个财务二级任务，请拆分登记。'
    if (count > 1) return '待确认：多个任务的收付款对象和方向尚未完成一致性核对，请拆分为单任务登记。'
    return financeRelationshipMappingSubmissionBlock(paymentMapping.value)
  })
  const paymentInvoiceRequirement = computed(() => {
    return paymentMapping.value?.formPolicy.invoiceRequirement
      || (paymentMappingSelector.value && getFinanceRelationshipCommonFormPolicyValue(paymentMappingSelector.value, 'invoiceRequirement'))
      || 'UNRESOLVED'
  })
  const paymentRequiresInvoice = computed(() => paymentInvoiceRequirement.value === 'REQUIRED')
  const paymentPayeeAccountSubjectId = computed(() => {
    const role = paymentMapping.value?.formPolicy.accounts.receiptAccountSubject
    // 业主单位账号由登记人填写实际账户信息；不走内部维护账号目录。
    if (!role || role === 'FROM_REGISTRATION' || role === 'NOT_APPLICABLE') return ''
    return paymentMappedCashPlan.value?.receiptAccountSubject?.id || ''
  })
  return {
    bondPrincipalTask,
    bondGuaranteeFeeTask,
    singleBondPaymentTask,
    bondPaymentTypeNeedsUpdate,
    taskOwnerParticipant,
    mappingTaskParticipants,
    caseFinanceParticipant,
    caseFinanceParty,
    caseOwnerParty,
    registrationRelationshipPrerequisiteError,
    participantForMappingRole,
    participantRoleForMappingChoice,
    buildBondRegistrationRelationships,
    buildMappedPaymentRelationships,
    chooseBondRegistrationEntrusted,
    chooseBondTrustee,
    bondTrusteeBrand,
    bondTrusteeOptions,
    persistedPaymentTaskContextCode,
    canUsePersistedPaymentTaskContext,
    persistedPaymentTaskContextIssue,
    paymentMappingTaskContext,
    taskClassificationMapping,
    taskClassificationPolicy,
    paymentMappingTaskIds,
    paymentMappingTaskId,
    paymentMappingTaskType,
    paymentMappingCaseId,
    expenseClaimsQuery,
    selectedExpenseClaim,
    paymentMappingSelector,
    paymentMappingCandidates,
    defaultPaymentEntrustmentControl,
    paymentEntrustmentControl,
    paymentEntrustmentSourceValue,
    paymentEntrustmentSourceLocked,
    paymentEntrustmentCanSelect,
    paymentEntrustedChoice,
    delegatedReimbursement,
    paymentAccountSubjectRole,
    paymentMapping,
    signedSettlementAmount,
    settlementParticipant,
    settlementCounterparty,
    paymentAmountSources,
    paymentAmountEntryMapping,
    paymentMappedAmountEntry,
    paymentAmountLocked,
    singleTaskPaymentRegistration,
    paymentRelationshipResolutionContext,
    paymentMappedCashPlan,
    paymentMappedRelationshipPlan,
    paymentMappingSubmissionBlock,
    paymentInvoiceRequirement,
    paymentRequiresInvoice,
    paymentPayeeAccountSubjectId,
    registrationRelationshipTask,
    hasRegistrationRelationshipInputVersion,
  }
}
