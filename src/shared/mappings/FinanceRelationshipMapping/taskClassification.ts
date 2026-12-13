import { canonicalFinanceSubject } from '../financeSubjects'
import type { FinanceRegistrationKind, TaskFinanceSecondaryTypeCode } from './types'

export type FinanceTaskClassificationControl = {
  control: 'USER_SELECTABLE' | 'FIXED_BY_TASK' | 'FIXED_BY_PRIMARY_CATEGORY'
  code?: string
  /** 用户仍可选择，但仅允许该任务场景列出的财务一级分类。 */
  allowedCodes?: readonly string[]
  /** 用户仍可选择，但排除该任务场景不适用的分类。 */
  excludedCodes?: readonly string[]
  /** 二级分类随用户选择的一级分类确定。 */
  codeByPrimaryCategory?: Readonly<Record<string, string>>
}

export type FinanceAccountingSubjectPolicy = {
  control: 'FIXED_BY_TASK' | 'USER_SELECTABLE'
  choices: readonly { primary: string; secondary: string }[]
}
export type FinanceTaskClassificationMapping = {
  mappingCode: string
  selector: {
    secondaryTaskType: string
    taskContextCode?: string
    registrationKind: FinanceRegistrationKind
  }
  taskFinanceTypeCode: string
  taskFinanceSecondaryTypeCode: TaskFinanceSecondaryTypeCode
  accountingSubjectPolicy?: FinanceAccountingSubjectPolicy
  primaryCategory: FinanceTaskClassificationControl
  secondaryCategory: FinanceTaskClassificationControl
}

export type FinanceTaskClassificationPolicy = Pick<FinanceTaskClassificationMapping,
  'taskFinanceTypeCode' | 'taskFinanceSecondaryTypeCode' | 'primaryCategory' | 'secondaryCategory' | 'accountingSubjectPolicy'>

/**
 * 任务类型/上下文决定登记方向和登记表的分类策略。它与“分类 + 委托状态 -> 往来责任”
 * 的关系计划分开维护，避免把分类回填规则混进往来生成规则。
 */
export const FINANCE_TASK_CLASSIFICATION_MAPPING: readonly FinanceTaskClassificationMapping[] = Object.freeze([
  {
    mappingCode: 'GENERAL.BID_SERVICE_FEE_ADVANCE.RECEIPT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'MAIN_REVENUE', secondary: 'MAIN_REVENUE_13' }] },
    selector: { secondaryTaskType: 'GENERAL', taskContextCode: 'BID_SERVICE_FEE_ADVANCE', registrationKind: 'RECEIPT' },
    taskFinanceTypeCode: 'BID_SERVICE_FEE_ADVANCE', taskFinanceSecondaryTypeCode: 'COLLECTION',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_SERVICE_FEE_ADVANCE' },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
  {
    mappingCode: 'BOND_PAYMENT.BID_BOND.PAYMENT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'CURRENT_ACCOUNT', secondary: 'CURRENT_ACCOUNT_01' }] },
    selector: { secondaryTaskType: 'BOND_PAYMENT', taskContextCode: 'BID_BOND', registrationKind: 'PAYMENT' },
    taskFinanceTypeCode: 'BID_BOND', taskFinanceSecondaryTypeCode: 'REQUEST',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_BOND' },
    // 保证金支付只有一条对应的请款二级分类；由任务上下文直接确定，
    // 避免用户停留在“请选择二级分类”而无法解析财务关系 Mapping。
    secondaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_BOND_OUTFLOW' },
  },
  {
    mappingCode: 'BOND_PAYMENT.BID_GUARANTEE_FEE.PAYMENT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'MAIN_COST', secondary: 'MAIN_COST_11' }] },
    selector: { secondaryTaskType: 'BOND_PAYMENT', taskContextCode: 'BID_GUARANTEE_FEE', registrationKind: 'PAYMENT' },
    taskFinanceTypeCode: 'BID_GUARANTEE_FEE', taskFinanceSecondaryTypeCode: 'REQUEST',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_COST' },
    secondaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_GUARANTEE_FEE' },
  },
  {
    mappingCode: 'GENERAL.BID_COST_PAYMENT.PAYMENT',
    accountingSubjectPolicy: { control: 'USER_SELECTABLE', choices: Array.from({ length: 7 }, (_, index) => ({ primary: 'MAIN_COST', secondary: `MAIN_COST_${index + 19}` })) },
    selector: { secondaryTaskType: 'GENERAL', taskContextCode: 'BID_COST_PAYMENT', registrationKind: 'PAYMENT' },
    taskFinanceTypeCode: 'BID_COST_PAYMENT', taskFinanceSecondaryTypeCode: 'REQUEST',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_COST' },
    secondaryCategory: { control: 'USER_SELECTABLE', excludedCodes: ['BID_GUARANTEE_FEE'] },
  },
  {
    mappingCode: 'GENERAL.DIRECT_EXPENSE.PAYMENT',
    accountingSubjectPolicy: { control: 'USER_SELECTABLE', choices: [
      { primary: 'ADMIN_EXPENSE', secondary: '*' },
      { primary: 'SALES_EXPENSE', secondary: '*' },
      ...[12, 13, 14, 19, 20, 21, 22, 23, 24, 25].map(code => ({ primary: 'MAIN_COST', secondary: `MAIN_COST_${code}` })),
    ] },
    selector: { secondaryTaskType: 'GENERAL', taskContextCode: 'DIRECT_EXPENSE', registrationKind: 'PAYMENT' },
    taskFinanceTypeCode: 'DIRECT_EXPENSE', taskFinanceSecondaryTypeCode: 'REQUEST',
    primaryCategory: { control: 'USER_SELECTABLE', allowedCodes: ['ADMIN_EXPENSE', 'SALES_EXPENSE', 'MAIN_COST'] },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
  {
    mappingCode: 'EXPENSE_REIMBURSEMENT.PAYMENT',
    accountingSubjectPolicy: { control: 'USER_SELECTABLE', choices: Array.from({ length: 7 }, (_, index) => ({ primary: 'MAIN_COST', secondary: `MAIN_COST_${index + 19}` })) },
    selector: { secondaryTaskType: 'EXPENSE_REIMBURSEMENT', registrationKind: 'PAYMENT' },
    taskFinanceTypeCode: 'EXPENSE_REIMBURSEMENT', taskFinanceSecondaryTypeCode: 'REQUEST',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_COST' },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
  {
    mappingCode: 'COMMISSION_COLLECTION.BID_COMMISSION_INCOME.RECEIPT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'BID_COMMISSION', secondary: 'BID_COMMISSION_INCOME' }] },
    selector: { secondaryTaskType: 'COMMISSION_COLLECTION', registrationKind: 'RECEIPT' },
    taskFinanceTypeCode: 'BID_COMMISSION_INCOME', taskFinanceSecondaryTypeCode: 'COLLECTION',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_COMMISSION_INCOME' },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
  {
    mappingCode: 'TENDER_SETTLEMENT.COMMISSION_SETTLEMENT.PAYMENT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'MAIN_COST', secondary: 'MAIN_COST_05' }] },
    selector: { secondaryTaskType: 'TENDER_SETTLEMENT', registrationKind: 'PAYMENT' },
    taskFinanceTypeCode: 'COMMISSION_SETTLEMENT', taskFinanceSecondaryTypeCode: 'REQUEST',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'COMMISSION_SETTLEMENT' },
    secondaryCategory: { control: 'FIXED_BY_TASK', code: 'COMMISSION_SETTLEMENT_01' },
  },
  {
    mappingCode: 'TENDER_SETTLEMENT.TENDER_SETTLEMENT_RECEIPT.RECEIPT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'MAIN_COST', secondary: 'MAIN_COST_05' }] },
    selector: { secondaryTaskType: 'TENDER_SETTLEMENT', registrationKind: 'RECEIPT' },
    taskFinanceTypeCode: 'TENDER_SETTLEMENT_RECEIPT', taskFinanceSecondaryTypeCode: 'COLLECTION',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'TENDER_SETTLEMENT_RECEIPT' },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
  {
    mappingCode: 'BOND_REFUND.BID_BOND_RETURN.RECEIPT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'CURRENT_ACCOUNT', secondary: 'CURRENT_ACCOUNT_01' }] },
    selector: { secondaryTaskType: 'BOND_REFUND', registrationKind: 'RECEIPT' },
    taskFinanceTypeCode: 'BID_BOND_RETURN', taskFinanceSecondaryTypeCode: 'COLLECTION',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_BOND_RETURN' },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
  {
    mappingCode: 'GENERAL.BID_COST_RETURN.RECEIPT',
    accountingSubjectPolicy: { control: 'FIXED_BY_TASK', choices: [{ primary: 'MAIN_COST', secondary: 'MAIN_COST_26' }] },
    selector: { secondaryTaskType: 'GENERAL', taskContextCode: 'BID_COST_RETURN', registrationKind: 'RECEIPT' },
    taskFinanceTypeCode: 'BID_COST_RETURN', taskFinanceSecondaryTypeCode: 'COLLECTION',
    primaryCategory: { control: 'FIXED_BY_TASK', code: 'BID_COST_RETURN' },
    secondaryCategory: { control: 'USER_SELECTABLE' },
  },
])

export function resolveFinanceTaskClassificationMapping(input: {
  secondaryTaskType: string
  registrationKind: FinanceRegistrationKind
  taskContextCode?: string
}): FinanceTaskClassificationMapping | undefined {
  const matches = FINANCE_TASK_CLASSIFICATION_MAPPING.filter(mapping =>
    mapping.selector.secondaryTaskType === input.secondaryTaskType
    && mapping.selector.registrationKind === input.registrationKind
    && (!mapping.selector.taskContextCode || mapping.selector.taskContextCode === input.taskContextCode),
  )
  return matches.length === 1 ? matches[0] : undefined
}

/** 分类必须先满足任务约束，再解析往来；宽泛的往来分支不能替代科目校验。 */
export function financeTaskClassificationSubmissionBlock(
  policy: FinanceTaskClassificationPolicy | undefined,
  primaryCategoryCode: string,
  secondaryCategoryCode?: string,
): string | undefined {
  if (!policy) return undefined
  if (policy.taskFinanceSecondaryTypeCode === 'REQUEST' && policy.accountingSubjectPolicy?.choices.length) {
    const choices = policy.accountingSubjectPolicy.choices
    const actual = canonicalFinanceSubject(primaryCategoryCode, secondaryCategoryCode)
    if (choices.some(pair => pair.primary === actual.primary
      && (pair.secondary === actual.secondary || pair.secondary === '*' && Boolean(actual.secondary)))) return undefined
    const level = choices.some(pair => pair.primary === actual.primary) ? '二级' : '一级'
    return `当前${level}财务科目与关联二级任务的业务性质不符，请核对任务和财务科目。`
  }
  const primary = policy.primaryCategory
  if (primary.control === 'FIXED_BY_TASK' && primary.code !== primaryCategoryCode
    || primary.allowedCodes?.length && !primary.allowedCodes.includes(primaryCategoryCode)
    || primary.excludedCodes?.includes(primaryCategoryCode)) {
    return policy.taskFinanceSecondaryTypeCode === 'COLLECTION'
      ? '当前收款业务类型与关联二级任务不符，请核对任务和业务来源。'
      : '当前一级财务科目与关联二级任务不符，请核对任务和财务科目。'
  }
  const secondary = policy.secondaryCategory
  const expected = secondary.control === 'FIXED_BY_TASK' ? secondary.code
    : secondary.control === 'FIXED_BY_PRIMARY_CATEGORY' ? secondary.codeByPrimaryCategory?.[primaryCategoryCode]
    : undefined
  if (expected && secondaryCategoryCode !== expected
    || secondary.control === 'FIXED_BY_PRIMARY_CATEGORY' && !expected
    || secondary.allowedCodes?.length && !secondary.allowedCodes.includes(secondaryCategoryCode || '')
    || secondary.excludedCodes?.includes(secondaryCategoryCode || '')) {
    return '当前二级财务科目与关联二级任务不符，请核对任务和财务科目。'
  }
  return undefined
}

/**
 * 根据分类映射表返回一个二级任务允许关联的登记方向。
 * 未命中映射表示该任务不能绑定到请款或收款登记；需要业务上下文的映射
 * 在上下文缺失时不会被当成通用映射放行。
 */
export function getFinanceTaskRegistrationKinds(input: {
  secondaryTaskType: string
  taskContextCode?: string
}): FinanceRegistrationKind[] {
  const matches = FINANCE_TASK_CLASSIFICATION_MAPPING.filter(mapping =>
    mapping.selector.secondaryTaskType === input.secondaryTaskType
    && (!mapping.selector.taskContextCode || mapping.selector.taskContextCode === input.taskContextCode),
  )
  return [...new Set(matches.map(mapping => mapping.selector.registrationKind))]
}

/** 判断某任务类型在指定登记方向下是否必须先读取业务上下文。 */
export function financeTaskRegistrationContextRequired(input: {
  secondaryTaskType: string
  registrationKind: FinanceRegistrationKind
}): boolean {
  const mappings = FINANCE_TASK_CLASSIFICATION_MAPPING.filter(mapping =>
    mapping.selector.secondaryTaskType === input.secondaryTaskType
    && mapping.selector.registrationKind === input.registrationKind,
  )
  return mappings.length > 0 && mappings.every(mapping => Boolean(mapping.selector.taskContextCode))
}

/** 选择器和选择动作共用的资格判断，避免只隐藏按钮但仍可选中不适用任务。 */
export function isFinanceTaskSelectableForRegistration(input: {
  secondaryTaskType: string
  taskContextCode?: string
  registrationKind: FinanceRegistrationKind
  blocked?: boolean
  taskStatus?: string
}): boolean {
  return input.blocked !== true
    && !['COMPLETED', 'CANCELLED'].includes(input.taskStatus || '')
    && getFinanceTaskRegistrationKinds(input).includes(input.registrationKind)
}
