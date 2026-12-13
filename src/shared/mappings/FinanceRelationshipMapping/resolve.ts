import { financeSubjectPairMatches } from '../financeSubjects'
import { FINANCE_RELATIONSHIP_MAPPING } from './rules'
import { resolveFinanceTaskClassificationMapping } from './taskClassification'
import type { FinanceTaskClassificationPolicy } from './taskClassification'
import type {
  FinanceMappingAmountBasis,
  FinanceMappingAmountSource,
  FinanceMappingDirection,
  FinanceMappingPartyRole,
  FinanceAccountSubjectRole,
  FinanceCashPartyRole,
  FinanceCashPlan,
  FinanceRelationshipLeg,
  FinanceRelationshipMapping,
  FinanceMappingAmountEntryPolicy,
  FinanceRegistrationKind,
  FinanceRelationshipMappingKeyInput,
  FinanceRelationshipMaterialization,
  FinanceRegistrationFormPolicy,
  FinanceRelationshipRuleSelector,
  FinanceRelationshipSelector,
  FinanceEntrustmentBranch,
  FinanceSourceFieldRule,
} from './types'
function primaryFinanceTypeCode(selector: FinanceRelationshipMappingKeyInput): string | undefined {
  return selector.primaryFinanceTypeCode || selector.financeCategoryCode
}

export function financeMappingKey(selector: FinanceRelationshipMappingKeyInput): string {
  return `${selector.taskFinanceTypeCode}.${selector.taskFinanceSecondaryTypeCode}.${selector.secondaryTaskType}.${primaryFinanceTypeCode(selector) || ''}`
}

function matchesBase(mapping: FinanceRelationshipMapping, selector: FinanceRelationshipMappingKeyInput & Partial<Pick<FinanceRelationshipSelector, 'financeSubcategoryCode' | 'taskContextCode' | 'registrationKind' | 'taskRelationshipRouteCode'>>): boolean {
  const rule = mapping.selector
  if (rule.taskFinanceTypeCode !== selector.taskFinanceTypeCode
    || rule.taskFinanceSecondaryTypeCode !== selector.taskFinanceSecondaryTypeCode
    || rule.secondaryTaskType !== selector.secondaryTaskType) return false
  if (rule.primaryFinanceTypeCode && primaryFinanceTypeCode(selector) && !financeSubjectPairMatches(rule.primaryFinanceTypeCode, selector.financeSubcategoryCode ? rule.financeSubcategoryCode : undefined, primaryFinanceTypeCode(selector), selector.financeSubcategoryCode)) return false
  if (selector.registrationKind && rule.registrationKind !== selector.registrationKind) return false
  if (selector.registrationKind && rule.taskFinanceSecondaryTypeCode !== (selector.registrationKind === 'PAYMENT' ? 'REQUEST' : 'COLLECTION')) return false
  // 缺少上下文时保留所有候选分支，供表单读取共同策略；精确解析阶段会拒绝有歧义的结果。
  // 上下文已提供时，仍只保留通用规则或上下文相符的规则。
  if (selector.taskContextCode && rule.taskContextCode && rule.taskContextCode !== selector.taskContextCode) return false

  if (selector.taskRelationshipRouteCode && rule.taskRelationshipRouteCode !== selector.taskRelationshipRouteCode) return false
  return true
}

/** 返回分类/任务匹配的所有分支，供表单按表格展示是否委托、继承或固定值。 */
export function getFinanceRelationshipMappings(selector: FinanceRelationshipMappingKeyInput & Partial<Pick<FinanceRelationshipSelector, 'financeSubcategoryCode' | 'taskContextCode' | 'registrationKind' | 'taskRelationshipRouteCode' | 'entrusted'>>): FinanceRelationshipMapping[] {
  const contextualMatches = FINANCE_RELATIONSHIP_MAPPING.filter(mapping => matchesBase(mapping, selector))
  if (contextualMatches.length || !selector.taskContextCode) return contextualMatches
  // Category + task type may already identify one rule (for example guarantee fee). If a
  // legacy/stale context code misses, return those candidates and let exact resolution
  // reject any ambiguity instead of hiding the available form policy.
  return FINANCE_RELATIONSHIP_MAPPING.filter(mapping => matchesBase(mapping, { ...selector, taskContextCode: undefined }))
}

/** 未选择委托分支时，读取所有候选规则中相同的表单策略字段。 */
export function getFinanceRelationshipCommonFormPolicyValue<K extends keyof FinanceRegistrationFormPolicy>(
  selector: FinanceRelationshipMappingKeyInput & Partial<Pick<FinanceRelationshipSelector, 'financeSubcategoryCode' | 'taskContextCode' | 'registrationKind' | 'taskRelationshipRouteCode'>>,
  field: K,
): FinanceRegistrationFormPolicy[K] | undefined {
  const policies = getFinanceRelationshipMappings(selector).map(mapping => mapping.formPolicy[field])
  if (!policies.length) return undefined
  const signature = JSON.stringify(policies[0])
  return policies.every(policy => JSON.stringify(policy) === signature) ? policies[0] : undefined
}

/**
 * 在用户选择委托状态前解析表单控制策略。只有所有匹配分支的委托策略相同时才返回，
 * 避免依赖尚未确定的“是否委托”反过来决定控件本身如何输入。
 */
export function getFinanceRelationshipEntrustmentPolicy(
  selector: FinanceRelationshipMappingKeyInput & Partial<Pick<FinanceRelationshipSelector, 'financeSubcategoryCode' | 'taskContextCode' | 'registrationKind' | 'taskRelationshipRouteCode'>>,
): FinanceRegistrationFormPolicy['entrustment'] | undefined {
  return getFinanceRelationshipCommonFormPolicyValue(selector, 'entrustment')
}

/** 按映射声明的点路径读取表单策略来源值。 */
export function resolveFinanceMappingValueSource(source: string | undefined, context: unknown): unknown {
  if (!source) return undefined
  return source.split('.').reduce<unknown>((value, key) => {
    if (!value || typeof value !== 'object') return undefined
    return (value as Record<string, unknown>)[key]
  }, context)
}

/** Resolve an inherited/selectable entrustment value from its declared source and route map. */
export function resolveFinanceEntrustmentValue(
  policy: FinanceRegistrationFormPolicy['entrustment'],
  context: unknown,
): boolean | undefined {
  if (policy.fixedValue !== undefined) return policy.fixedValue
  const value = resolveFinanceMappingValueSource(policy.valueSource, context)
  if (typeof value === 'boolean') return value
  if (typeof value === 'string' && policy.routeValues && Object.prototype.hasOwnProperty.call(policy.routeValues, value)) {
    return policy.routeValues[value]
  }
  return undefined
}

/** Resolve a source value using the path or calculation declared by its Mapping row. */
export function resolveFinanceSourceFieldValue(rule: FinanceSourceFieldRule, context: unknown): unknown {
  const calculation = rule.calculation
  if (!calculation) return resolveFinanceMappingValueSource(rule.valueSource || rule.field, context)
  if (calculation.operation !== 'SUBTRACT_SUM') return undefined

  const base = Number(resolveFinanceMappingValueSource(calculation.baseValueSource, context))
  const rows = resolveFinanceMappingValueSource(calculation.subtractItemsSource, context)
  if (!Number.isFinite(base) || !Array.isArray(rows)) return undefined
  let subtractTotal = 0
  for (const row of rows) {
    if (!row || typeof row !== 'object') return undefined
    const values = row as Record<string, unknown>
    if (calculation.subtractItemMatch && values[calculation.subtractItemMatch.field] !== calculation.subtractItemMatch.equals) continue
    const amount = Number(values[calculation.subtractItemValueField])
    if (!Number.isFinite(amount) || amount < 0) return undefined
    subtractTotal += amount
  }
  const result = base - subtractTotal
  return calculation.floorAtZero ? Math.max(0, result) : result
}

/** Resolve task-owned classification policy without requiring the user to choose a category first. */
export function getFinanceTaskClassificationPolicy(input: {
  secondaryTaskType: string
  registrationKind: FinanceRelationshipRuleSelector['registrationKind']
  taskContextCode?: string
}): FinanceTaskClassificationPolicy | undefined {
  const mapping = resolveFinanceTaskClassificationMapping(input)
  return mapping ? {
    taskFinanceTypeCode: mapping.taskFinanceTypeCode,
    taskFinanceSecondaryTypeCode: mapping.taskFinanceSecondaryTypeCode,
    accountingSubjectPolicy: mapping.accountingSubjectPolicy,
    primaryCategory: input.registrationKind === 'PAYMENT' && mapping.accountingSubjectPolicy?.choices.length
      ? mapping.accountingSubjectPolicy.control === 'FIXED_BY_TASK'
        ? { control: 'FIXED_BY_TASK', code: mapping.accountingSubjectPolicy.choices[0]!.primary }
        : { control: 'USER_SELECTABLE', allowedCodes: [...new Set(mapping.accountingSubjectPolicy.choices.map(pair => pair.primary))] }
      : mapping.primaryCategory,
    secondaryCategory: input.registrationKind === 'PAYMENT' && mapping.accountingSubjectPolicy?.control === 'FIXED_BY_TASK'
      ? { control: 'FIXED_BY_TASK', code: mapping.accountingSubjectPolicy.choices[0]!.secondary }
      : mapping.secondaryCategory,
  } : undefined
}

function matchesEntrustment(branch: FinanceEntrustmentBranch, entrusted?: boolean): boolean {
  if (typeof branch === 'boolean') return branch === entrusted
  if (branch === 'NOT_APPLICABLE') return entrusted === false
  return branch === 'INHERITED' || branch === 'ANY'
}

/**
 * 精确取得单条规则。若查询缺少足以区分的分类/委托信息而产生歧义，返回 undefined，
 * 调用方应显示“规则待确认”，不得退回页面内的硬编码分支。
 */
export function getFinanceRelationshipMapping(selector: FinanceRelationshipSelector): FinanceRelationshipMapping | undefined {
  const matches = getFinanceRelationshipMappings(selector)
    // Candidate discovery may omit accounting categories so the form can show shared policies.
    // Resolving a concrete plan requires exact category matches when a rule declares them.
    .filter(mapping => financeSubjectPairMatches(mapping.selector.primaryFinanceTypeCode, mapping.selector.financeSubcategoryCode, primaryFinanceTypeCode(selector), selector.financeSubcategoryCode))
    .filter(mapping => matchesEntrustment(mapping.selector.entrusted, selector.entrusted))
    .sort((left, right) => {
      const exact = (mapping: FinanceRelationshipMapping) => Number(mapping.selector.primaryFinanceTypeCode === primaryFinanceTypeCode(selector) && mapping.selector.financeSubcategoryCode === selector.financeSubcategoryCode)
      if (exact(left) !== exact(right)) return exact(right) - exact(left)
      const samePrimary = (mapping: FinanceRelationshipMapping) => Number(mapping.selector.primaryFinanceTypeCode === primaryFinanceTypeCode(selector))
      if (samePrimary(left) !== samePrimary(right)) return samePrimary(right) - samePrimary(left)
      const categorySpecificity = Number(Boolean(right.selector.financeSubcategoryCode && right.selector.financeSubcategoryCode !== '*'))
        - Number(Boolean(left.selector.financeSubcategoryCode && left.selector.financeSubcategoryCode !== '*'))
        || Number(Boolean(right.selector.primaryFinanceTypeCode)) - Number(Boolean(left.selector.primaryFinanceTypeCode))
      const contextSpecificity = Number(Boolean(right.selector.taskContextCode)) - Number(Boolean(left.selector.taskContextCode))
      const routeSpecificity = Number(Boolean(right.selector.taskRelationshipRouteCode)) - Number(Boolean(left.selector.taskRelationshipRouteCode))
      const branchSpecificity = Number(typeof right.selector.entrusted === 'boolean') - Number(typeof left.selector.entrusted === 'boolean')
      return categorySpecificity || contextSpecificity || routeSpecificity || branchSpecificity
    })
  if (!matches.length) return undefined
  const first = matches[0]
  const tied = matches.filter(item => item.selector.primaryFinanceTypeCode === first.selector.primaryFinanceTypeCode
    && item.selector.financeSubcategoryCode === first.selector.financeSubcategoryCode
    && typeof item.selector.entrusted === typeof first.selector.entrusted
    && item.selector.taskContextCode === first.selector.taskContextCode
    && item.selector.taskRelationshipRouteCode === first.selector.taskRelationshipRouteCode)
  return tied.length === 1 ? first : undefined
}

/** 已配置但尚未确认的关系规则只允许保存草稿，不能进入正式提交流程。 */
export function financeRelationshipMappingSubmissionBlock(mapping: FinanceRelationshipMapping | undefined): string | undefined {
  if (!mapping) return undefined
  if (mapping.formPolicy.taskFlow.completionGate === 'PENDING_DECISION') {
    return `“${mapping.taskLabel}”任务完成节点尚待裁定，只能保存草稿，规则确认后再提交。`
  }
  if (mapping.relationshipPlan.mode === 'PENDING') {
    return `“${mapping.taskLabel}”关系计划尚待裁定，只能保存草稿，规则确认后再提交。`
  }
  if (mapping.registrationSubmissionPolicy === 'ALLOW_CONFIRMED_PLAN') return undefined
  return `“${mapping.taskLabel}”办理规则待确认，只能保存草稿，确认后再提交。`
}

export type FinancePartySnapshot = { id: string; name: string }
export type FinanceTaskParticipantSnapshot = {
  role: string
  counterpartyKind: string | null
  counterpartyId: string | null
  financeSubjectId: string | null
  nameSnapshot: string
  resolutionStatus: string
}
export type FinanceResolvedTaskParticipant<T extends FinanceTaskParticipantSnapshot = FinanceTaskParticipantSnapshot> = Omit<T, 'counterpartyId' | 'financeSubjectId'> & {
  counterpartyId: string
  financeSubjectId: string
  party: FinancePartySnapshot
}

/**
 * Resolve a task-bound participant only when both its directory identity and finance subject are stable.
 * A display-name snapshot is never treated as an identity.
 */
export function resolveFinanceTaskParticipant<T extends FinanceTaskParticipantSnapshot>(
  participants: readonly T[] | undefined,
  role: string,
): FinanceResolvedTaskParticipant<T> | undefined {
  const participant = participants?.find(item => item.role === role
    && item.resolutionStatus === 'RESOLVED'
    && Boolean(item.counterpartyKind?.trim())
    && Boolean(item.counterpartyId?.trim())
    && Boolean(item.financeSubjectId?.trim()))
  if (!participant?.counterpartyId || !participant.financeSubjectId) return undefined
  return Object.freeze({
    ...participant,
    counterpartyId: participant.counterpartyId,
    financeSubjectId: participant.financeSubjectId,
    party: Object.freeze({
      id: participant.financeSubjectId,
      name: participant.nameSnapshot?.trim() || role,
    }),
  }) as FinanceResolvedTaskParticipant<T>
}

export type FinanceSettlementResult = {
  /** Confirmed, signed net amount: positive is paid by the current subject; negative is received. */
  settlementAmount: number
  receivableAmount?: number
  refundAmount?: number
}
export type FinanceRelationshipResolutionContext = {
  currentSubject: FinancePartySnapshot
  customer?: FinancePartySnapshot
  owner?: FinancePartySnapshot
  agent?: FinancePartySnapshot
  settlementCounterparty?: FinancePartySnapshot
  sourcePaymentCounterparty?: FinancePartySnapshot
  trustor?: FinancePartySnapshot
  trustee?: FinancePartySnapshot
  employee?: FinancePartySnapshot
  registrationPayer?: FinancePartySnapshot
  registrationPayee?: FinancePartySnapshot
  registrationAccountSubject?: FinancePartySnapshot
  sourceResponsibilityCodes?: readonly string[]
  /** 兼容现有预览调用；新调用应按 amountSource 提供明细金额。 */
  amount: number
  amountBySource?: Partial<Record<FinanceMappingAmountSource, number>>
  remainingAmount?: number
  settlementResult?: FinanceSettlementResult
}

export type FinanceResolvedAmountEntryReference = Readonly<{
  amountSource: FinanceMappingAmountSource
  label: string
  amount: number | null
  mismatchBehavior: 'INFO' | 'WARNING' | 'BLOCK'
  mismatch: boolean | null
  note: string
}>

export type FinanceResolvedAmountEntry = Readonly<{
  valueSource: FinanceMappingAmountEntryPolicy['valueSource']
  inputMode: FinanceMappingAmountEntryPolicy['inputMode']
  label: string
  note: string
  signedValue: number | null
  amount: number | null
  ready: boolean
  registrationAmountMatches: boolean | null
  directionFromSignedValue?: FinanceMappingAmountEntryPolicy['directionFromSignedValue']
  zeroValueBehavior?: FinanceMappingAmountEntryPolicy['zeroValueBehavior']
  expectedRegistrationKind: FinanceRegistrationKind | null
  registrationKindMatches: boolean | null
  references: readonly FinanceResolvedAmountEntryReference[]
}>

/** Resolve form amount behavior and reference values solely from the selected Mapping row. */
export function resolveFinanceMappingAmountEntry(
  mapping: FinanceRelationshipMapping,
  values: {
    registrationAmount?: number
    amountBySource?: Partial<Record<FinanceMappingAmountSource, number>>
    settlementStatus?: string | null
  },
): FinanceResolvedAmountEntry {
  const policy = mapping.formPolicy.amountEntry
  const valueSource = policy?.valueSource || 'REGISTRATION_AMOUNT'
  const readSource = (source: FinanceMappingAmountSource | 'REGISTRATION_AMOUNT'): number | null => {
    const value = source === 'REGISTRATION_AMOUNT'
      ? values.registrationAmount
      : values.amountBySource?.[source]
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const signedValue = readSource(valueSource)
  const amount = signedValue === null
    ? null
    : policy?.absoluteValue ? Math.abs(signedValue) : signedValue
  const references = (policy?.references || []).map(reference => {
    const referenceAmount = readSource(reference.amountSource)
    const mismatch = signedValue === null || referenceAmount === null
      ? null
      : Math.round((Math.abs(signedValue) - Math.abs(referenceAmount)) * 100) !== 0
    return Object.freeze({ ...reference, amount: referenceAmount, mismatch })
  })
  const statusReady = !policy?.requiresSettlementStatus || values.settlementStatus === policy.requiresSettlementStatus
  const expectedRegistrationKind = signedValue === null || signedValue === 0 || !policy?.directionFromSignedValue
    ? null
    : policy.directionFromSignedValue === 'POSITIVE_PAYMENT_NEGATIVE_RECEIPT'
      ? signedValue > 0 ? 'PAYMENT' : 'RECEIPT'
      : null
  return Object.freeze({
    valueSource,
    inputMode: policy?.inputMode || 'EDITABLE',
    label: policy?.label || '登记金额',
    note: policy?.note || '金额按本次登记填写。',
    signedValue,
    amount,
    ready: signedValue !== null && statusReady,
    registrationAmountMatches: inputModeIsReadOnly(policy?.inputMode)
      ? values.registrationAmount === undefined || amount === null
        ? null
        : Math.round(Math.abs(values.registrationAmount) * 100) === Math.round(Math.abs(amount) * 100)
      : null,
    ...(policy?.directionFromSignedValue ? { directionFromSignedValue: policy.directionFromSignedValue } : {}),
    ...(policy?.zeroValueBehavior ? { zeroValueBehavior: policy.zeroValueBehavior } : {}),
    expectedRegistrationKind,
    registrationKindMatches: expectedRegistrationKind === null ? null : expectedRegistrationKind === mapping.selector.registrationKind,
    references: Object.freeze(references),
  })
}

function inputModeIsReadOnly(inputMode: FinanceMappingAmountEntryPolicy['inputMode'] | undefined): boolean {
  return inputMode === 'READ_ONLY'
}

/** Common submission checks for Mapping-owned amount behavior. */
export function financeMappingAmountEntrySubmissionBlock(entry: FinanceResolvedAmountEntry | undefined): string | undefined {
  if (!entry) return undefined
  if (entry.inputMode === 'READ_ONLY' && !entry.ready) return `${entry.label}来源尚未就绪，请先完成对应任务审批或信息维护。`
  if (entry.inputMode === 'READ_ONLY' && entry.registrationAmountMatches === false) return `${entry.label}必须与任务来源金额一致。`
  const blockingReference = entry.references.find(reference => reference.mismatch === true && reference.mismatchBehavior === 'BLOCK')
  if (blockingReference) return `${blockingReference.label}与本次金额不一致，不能提交。${blockingReference.note}`
  if (entry.signedValue === 0 && entry.zeroValueBehavior === 'NO_CASH_CONFIRMATION') return `${entry.label}为零，请走“财务确认无收付”流程。`
  if (entry.expectedRegistrationKind && entry.registrationKindMatches === false) {
    return entry.expectedRegistrationKind === 'PAYMENT'
      ? `该金额应通过请款办理，请发起${entry.label}请款。`
      : `该金额应通过收款办理，请登记${entry.label}收款。`
  }
  return undefined
}

/** Choose the payment/receipt Mapping branch declared for a signed result amount. */
export function resolveFinanceMappingRegistrationKindForAmountSource(
  amountSource: FinanceMappingAmountSource,
  signedAmount: number,
  secondaryTaskType?: string,
): FinanceRegistrationKind | undefined {
  if (!Number.isFinite(signedAmount) || signedAmount === 0) return undefined
  return FINANCE_RELATIONSHIP_MAPPING.find(mapping => {
    if (mapping.status !== 'CONFIRMED' || mapping.registrationSubmissionPolicy !== 'ALLOW_CONFIRMED_PLAN') return false
    if (secondaryTaskType && mapping.selector.secondaryTaskType !== secondaryTaskType) return false
    const policy = mapping.formPolicy.amountEntry
    if (policy?.valueSource !== amountSource || !policy.directionFromSignedValue) return false
    if (policy.directionFromSignedValue === 'POSITIVE_PAYMENT_NEGATIVE_RECEIPT')
      return mapping.selector.registrationKind === (signedAmount > 0 ? 'PAYMENT' : 'RECEIPT')
    return false
  })?.selector.registrationKind
}

export type FinanceMappedObligation = {
  responsibilityCode: string
  label: string
  subjectRole: 'CURRENT_SUBJECT'
  subjectId: string
  subjectName: string
  counterpartyRole: FinanceMappingPartyRole
  counterpartyId: string | null
  counterpartyName: string
  creditorRole: FinanceMappingPartyRole
  debtorRole: FinanceMappingPartyRole
  direction: FinanceMappingDirection | 'PENDING'
  amount: number
  remainingAmount: number
  amountBasis: FinanceMappingAmountBasis
  relationshipSnapshot: FinanceRelationshipSnapshot
}

/** 往来详情保存的规则快照；不包含账号、现金事件或流水映射。 */
export type FinanceRelationshipSnapshot = Readonly<{
  mappingCode: string
  selector: Readonly<FinanceRelationshipRuleSelector>
  responsibilityCode: string
  creditorId: string | null
  creditorName: string
  debtorId: string | null
  debtorName: string
  direction: FinanceMappingDirection | 'PENDING'
  amount: number
  remainingAmount: number
  amountBasis: FinanceMappingAmountBasis
  sharedAmountReference?: FinanceRelationshipLeg['sharedAmountReference']
  materializeAt: FinanceRelationshipMaterialization
  previewOnly: true
}>

export type FinanceMappedCashPlan = Readonly<{
  mappingCode: string
  direction: FinanceCashPlan['direction']
  payer: FinancePartySnapshot | null
  payee: FinancePartySnapshot | null
  paymentAccountSubjectRole: FinanceAccountSubjectRole
  paymentAccountSubject: FinancePartySnapshot | null
  receiptAccountSubjectRole: FinanceAccountSubjectRole
  receiptAccountSubject: FinancePartySnapshot | null
  eventLedgerRole: FinanceCashPlan['eventLedgerRole']
  confirmationActorRole: FinanceCashPlan['confirmationActorRole']
  accountSubjectRole: FinanceAccountSubjectRole
  accountSubject: FinancePartySnapshot | null
  confirmedAt: FinanceCashPlan['confirmedAt']
  eventCreation: FinanceCashPlan['eventCreation']
  eventCardinality: FinanceCashPlan['eventCardinality']
  previewOnly: true
}>

export type FinanceRelationshipPlanPreview = Readonly<{
  mappingCode: string
  status: FinanceRelationshipMapping['status']
  materializeAt: FinanceRelationshipMaterialization
  obligations: readonly FinanceMappedObligation[]
  cash: FinanceMappedCashPlan
  reusedResponsibilityCodes: readonly string[]
  reuseSourcePolicy?: 'ALL_SOURCE_PLAN_RESPONSIBILITIES'
  ready: boolean
  issues: readonly string[]
  previewOnly: true
}>

function party(context: FinanceRelationshipResolutionContext, role: FinanceMappingPartyRole): FinancePartySnapshot | undefined {
  if (role === 'CURRENT_SUBJECT') return context.currentSubject
  if (role === 'CUSTOMER') return context.customer
  if (role === 'AGENT') return context.agent
  if (role === 'TRUSTOR') return context.trustor
  if (role === 'TRUSTEE') return context.trustee
  if (role === 'EMPLOYEE') return context.employee
  if (role === 'SETTLEMENT_SOURCE_COUNTERPARTY') return context.settlementCounterparty
  if (role === 'SOURCE_PAYMENT_COUNTERPARTY') return context.sourcePaymentCounterparty
  return undefined
}

function cashParty(context: FinanceRelationshipResolutionContext, role: FinanceCashPartyRole): FinancePartySnapshot | undefined {
  if (role === 'REGISTRATION_INPUT') return undefined
  if (role === 'OWNER') return context.owner
  return party(context, role)
}

function resolveDirection(
  leg: FinanceRelationshipLeg,
  context: FinanceRelationshipResolutionContext,
  creditor: FinancePartySnapshot | undefined,
  debtor: FinancePartySnapshot | undefined,
): FinanceMappingDirection | 'PENDING' {
  if (leg.direction === 'PENDING') return 'PENDING'
  if (leg.direction !== 'BY_CURRENT_SUBJECT_ROLE') return leg.direction
  if (creditor?.id === context.currentSubject.id) return 'INCOME'
  if (debtor?.id === context.currentSubject.id) return 'OUTFLOW'
  return 'PENDING'
}

function resolveAmount(leg: FinanceRelationshipLeg, context: FinanceRelationshipResolutionContext): number {
  const mappedAmount = context.amountBySource?.[leg.amountSource]
  if (mappedAmount !== undefined) return leg.amountSource === 'APPROVED_SETTLEMENT_NET_AMOUNT' ? Math.abs(mappedAmount) : mappedAmount
  if (leg.amountSource === 'APPROVED_SETTLEMENT_NET_AMOUNT') {
    const signedAmount = context.settlementResult?.settlementAmount
    return typeof signedAmount === 'number' && Number.isFinite(signedAmount) ? Math.abs(signedAmount) : Number.NaN
  }
  if (leg.amountSource === 'APPROVED_SETTLEMENT_RECEIVABLE') return context.settlementResult?.receivableAmount ?? context.amount
  if (leg.amountSource === 'APPROVED_SETTLEMENT_REFUND') return context.settlementResult?.refundAmount ?? context.amount
  if (leg.amountSource === 'REGISTRATION_AMOUNT') return context.amount
  return context.amount
}

function resolveSettlementConditionalLegs(mapping: FinanceRelationshipMapping, context: FinanceRelationshipResolutionContext): FinanceRelationshipLeg[] {
  const signedAmount = context.amountBySource?.APPROVED_SETTLEMENT_NET_AMOUNT ?? context.settlementResult?.settlementAmount
  if (typeof signedAmount !== 'number' || !Number.isFinite(signedAmount) || signedAmount === 0) return []
  return (mapping.relationshipPlan.conditionalLegs || [])
    .filter(item => item.when === 'SETTLEMENT_NET_POSITIVE'
      ? signedAmount > 0
      : signedAmount < 0)
    .map(item => item.leg)
}

/**
 * 将声明式规则解析为只读预览。此函数不建账；实际往来必须等映射表指定的流程确认节点。
 * 创建/保存/提交登记单的代码不得把该预览直接持久化。
 */
export function resolveFinanceObligations(mapping: FinanceRelationshipMapping, context: FinanceRelationshipResolutionContext): FinanceMappedObligation[] {
  const plan = mapping.relationshipPlan
  if (plan.mode === 'NONE' || plan.mode === 'PENDING' || plan.mode === 'REUSE_SOURCE') return []
  const legs = plan.mode === 'FROM_SETTLEMENT_RESULT'
    ? resolveSettlementConditionalLegs(mapping, context)
    : [...plan.legs]

  return legs.map(leg => {
    const creditor = party(context, leg.creditorRole)
    const debtor = party(context, leg.debtorRole)
    const amount = resolveAmount(leg, context)
    const remainingAmount = context.remainingAmount ?? amount
    const direction = resolveDirection(leg, context, creditor, debtor)
    const creditorId = creditor?.id ?? null
    const creditorName = creditor?.name ?? leg.creditorRole
    const debtorId = debtor?.id ?? null
    const debtorName = debtor?.name ?? leg.debtorRole
    const otherParty = direction === 'INCOME' ? debtor : creditor
    const counterpartyRole = direction === 'INCOME' ? leg.debtorRole : leg.creditorRole
    const relationshipSnapshot: FinanceRelationshipSnapshot = Object.freeze({
      mappingCode: mapping.mappingCode,
      selector: Object.freeze({ ...mapping.selector }),
      responsibilityCode: leg.responsibilityCode,
      creditorId,
      creditorName,
      debtorId,
      debtorName,
      direction,
      amount,
      remainingAmount,
      amountBasis: leg.amountBasis,
      ...(leg.sharedAmountReference ? { sharedAmountReference: Object.freeze({ ...leg.sharedAmountReference }) } : {}),
      materializeAt: plan.materializeAt,
      previewOnly: true,
    })
    return {
      responsibilityCode: leg.responsibilityCode,
      label: leg.label,
      subjectRole: 'CURRENT_SUBJECT',
      subjectId: context.currentSubject.id,
      subjectName: context.currentSubject.name,
      counterpartyRole,
      counterpartyId: otherParty?.id ?? null,
      counterpartyName: otherParty?.name ?? (counterpartyRole === 'PENDING' ? '待确认' : counterpartyRole),
      creditorRole: leg.creditorRole,
      debtorRole: leg.debtorRole,
      direction,
      amount,
      remainingAmount,
      amountBasis: leg.amountBasis,
      relationshipSnapshot,
    }
  })
}

/** 解析现金参与方和账号主体；本函数只用于表单/详情预览，不创建 financial_event。 */
export function resolveFinanceCashPlan(mapping: FinanceRelationshipMapping, context: FinanceRelationshipResolutionContext): FinanceMappedCashPlan {
  const plan = mapping.cashPlan
  const resolveCashParty = (role: FinanceCashPartyRole, registrationParty: FinancePartySnapshot | undefined) =>
    role === 'REGISTRATION_INPUT' ? registrationParty ?? null : cashParty(context, role) ?? null
  const resolveAccountSubject = (role: FinanceAccountSubjectRole) => role === 'FROM_REGISTRATION'
    ? context.registrationAccountSubject ?? null
    : role === 'NOT_APPLICABLE' ? null : party(context, role) ?? null
  const paymentAccountSubjectRole = mapping.formPolicy.accounts.paymentAccountSubject
  const receiptAccountSubjectRole = mapping.formPolicy.accounts.receiptAccountSubject
  const paymentAccountSubject = resolveAccountSubject(paymentAccountSubjectRole)
  const receiptAccountSubject = resolveAccountSubject(receiptAccountSubjectRole)
  const accountSubjectRole = plan.direction === 'OUTFLOW'
    ? paymentAccountSubjectRole
    : plan.direction === 'INCOME'
      ? receiptAccountSubjectRole
      : mapping.selector.registrationKind === 'PAYMENT'
        ? paymentAccountSubjectRole
        : receiptAccountSubjectRole
  const accountSubject = plan.direction === 'OUTFLOW'
    ? paymentAccountSubject
    : plan.direction === 'INCOME'
      ? receiptAccountSubject
      : mapping.selector.registrationKind === 'PAYMENT'
        ? paymentAccountSubject
        : receiptAccountSubject

  return Object.freeze({
    mappingCode: mapping.mappingCode,
    direction: plan.direction,
    payer: resolveCashParty(plan.payerRole, context.registrationPayer),
    payee: resolveCashParty(plan.payeeRole, context.registrationPayee),
    paymentAccountSubjectRole,
    paymentAccountSubject,
    receiptAccountSubjectRole,
    receiptAccountSubject,
    eventLedgerRole: plan.eventLedgerRole,
    confirmationActorRole: plan.confirmationActorRole,
    accountSubjectRole,
    accountSubject,
    confirmedAt: plan.confirmedAt,
    eventCreation: plan.eventCreation,
    eventCardinality: plan.eventCardinality,
    previewOnly: true,
  })
}

/** 返回一份完整的登记规则预览，并把缺失主体、金额或待裁定规则显式列为问题。 */
export function resolveFinanceRelationshipPlan(mapping: FinanceRelationshipMapping, context: FinanceRelationshipResolutionContext): FinanceRelationshipPlanPreview {
  const obligations = resolveFinanceObligations(mapping, context)
  const cash = resolveFinanceCashPlan(mapping, context)
  const issues: string[] = []

  if (mapping.status === 'PENDING_DECISION') issues.push('该业务关系尚待裁定，不能据此提交责任建账。')
  if (mapping.status === 'PROVISIONAL' && mapping.registrationSubmissionPolicy !== 'ALLOW_CONFIRMED_PLAN') issues.push('该业务规则仍为暂定方案，需完成业务校对后才能作为最终建账依据。')
  if (mapping.relationshipPlan.timingConfidence === 'UNRESOLVED') issues.push('往来建账节点尚未确定。')
  if (mapping.relationshipPlan.mode === 'PENDING') issues.push('该业务目前没有可执行的往来责任计划。')
  if (mapping.formPolicy.taskFlow.completionGate === 'PENDING_DECISION') issues.push('二级任务完成节点尚未确定。')
  if (mapping.relationshipPlan.reuseSourcePolicy && !context.sourceResponsibilityCodes?.length) {
    issues.push('原保证金支付来源的责任清单尚未加载。')
  }
  if (mapping.relationshipPlan.mode === 'MATERIALIZE' || mapping.relationshipPlan.mode === 'FROM_SETTLEMENT_RESULT') {
    if (mapping.relationshipPlan.mode === 'FROM_SETTLEMENT_RESULT') {
      const signedAmount = context.amountBySource?.APPROVED_SETTLEMENT_NET_AMOUNT ?? context.settlementResult?.settlementAmount
      if (typeof signedAmount !== 'number' || !Number.isFinite(signedAmount)) {
        issues.push('尚未读取主管确认的结算净额，不能解析结算往来。')
      }
    }
    for (const obligation of obligations) {
      if (!obligation.counterpartyId) issues.push(`${obligation.responsibilityCode} 缺少往来主体。`)
      if (!Number.isFinite(obligation.amount) || obligation.amount <= 0) {
        issues.push(`${obligation.responsibilityCode} 的责任金额必须大于零。`)
      }
      if (obligation.direction === 'PENDING') issues.push(`${obligation.responsibilityCode} 无法确定当前主体的应收/应付方向。`)
    }
  }
  if (mapping.cashPlan.eventCreation !== 'EXTERNAL_LEDGER_ONLY' && !cash.payer) issues.push(`现金付款方 ${mapping.cashPlan.payerRole} 尚未解析。`)
  if (mapping.cashPlan.eventCreation !== 'EXTERNAL_LEDGER_ONLY' && !cash.payee) issues.push(`现金收款方 ${mapping.cashPlan.payeeRole} 尚未解析。`)
  if (cash.accountSubjectRole !== 'NOT_APPLICABLE' && !cash.accountSubject) issues.push(`现金账号归属主体 ${cash.accountSubjectRole} 尚未解析。`)

  return Object.freeze({
    mappingCode: mapping.mappingCode,
    status: mapping.status,
    materializeAt: mapping.relationshipPlan.materializeAt,
    obligations,
    cash,
    reusedResponsibilityCodes: mapping.relationshipPlan.reuseSourcePolicy
      ? context.sourceResponsibilityCodes ?? []
      : mapping.relationshipPlan.reuseResponsibilityCodes ?? [],
    ...(mapping.relationshipPlan.reuseSourcePolicy ? { reuseSourcePolicy: mapping.relationshipPlan.reuseSourcePolicy } : {}),
    ready: issues.length === 0,
    issues: Object.freeze(issues),
    previewOnly: true,
  })
}

