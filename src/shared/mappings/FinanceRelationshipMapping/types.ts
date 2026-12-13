export type FinanceMappingDirection = 'INCOME' | 'OUTFLOW'
/** task_finance_secondary_type 的稳定代码；不等同于登记页面的 PAYMENT/RECEIPT。 */
export type TaskFinanceSecondaryTypeCode = 'REQUEST' | 'COLLECTION'
/** P=任务登记保证金本金，REGISTRATION_AMOUNT=请款/收款表单现有金额字段，C=实际现金，E=成本，结算结果为审批快照。 */
export type FinanceMappingAmountBasis = 'P' | 'PRINCIPAL_AMOUNT' | 'REGISTRATION_AMOUNT' | 'C' | 'E' | 'SETTLEMENT_RESULT'
export type FinanceMappingAmountSource =
  /** The principal portion of the current bond refund receipt, excluding interest. */
  | 'REGISTRATION_PRINCIPAL_AMOUNT'
  /** 取绑定财务二级任务上的保证金本金。 */
  | 'LINKED_TASK_BOND_PRINCIPAL'
  /** 取绑定任务定义的金额；仅用于表单金额来源，不代表保证金责任本金。 */
  | 'LINKED_TASK_DECLARED_AMOUNT'
  /** 取本次请款/收款登记填写的实际金额。 */
  | 'REGISTRATION_AMOUNT'
  /** 取已批准报销单中的成本金额。 */
  | 'APPROVED_REIMBURSEMENT_COST'
  /** 取已确认结算结果中的客户应收金额。 */
  | 'APPROVED_SETTLEMENT_RECEIVABLE'
  /** 取已确认结算结果中的客户退款金额。 */
  | 'APPROVED_SETTLEMENT_REFUND'
  /** 取已确认结算快照中的有符号结算额；正数付出、负数收取。 */
  | 'APPROVED_SETTLEMENT_NET_AMOUNT'

export type FinanceMappingAmountEntryReference = {
  amountSource: FinanceMappingAmountSource
  label: string
  mismatchBehavior: 'INFO' | 'WARNING' | 'BLOCK'
  note: string
}

/** 表单金额由 Mapping 决定是录入、从任务带出，还是从已确认结算快照锁定。 */
export type FinanceMappingAmountEntryPolicy = {
  valueSource: 'REGISTRATION_AMOUNT' | FinanceMappingAmountSource
  inputMode: 'EDITABLE' | 'READ_ONLY'
  /** 将有符号来源用于金额输入时取绝对值；方向仍保留在 signedValue 上。 */
  absoluteValue?: boolean
  /** 该来源未达到指定状态时，不允许按金额办理。 */
  requiresSettlementStatus?: 'CONFIRMED'
  /** 用于核验请款/收款方向，不从金额绝对值推断。 */
  directionFromSignedValue?: 'POSITIVE_PAYMENT_NEGATIVE_RECEIPT'
  /** 有符号金额为零时不创建请款/收款，转入单独的无收付确认。 */
  zeroValueBehavior?: 'NO_CASH_CONFIRMATION'
  label: string
  note: string
  references?: readonly FinanceMappingAmountEntryReference[]
}

export type FinanceMappingInterestHandling = {
  mode: 'USER_INPUT' | 'NOT_APPLICABLE' | 'UNRESOLVED'
  label: string
  note: string
}

/** 财务中会遇到的各方角色 */
export type FinanceMappingPartyRole =
  /** 当前办理登记、并作为本方核算主体的主体。 */
  | 'CURRENT_SUBJECT'
  /** 一级投标任务绑定的客户。 */
  | 'CUSTOMER'
  /** 一级投标任务绑定的承揽方／品牌公司。 */
  | 'AGENT'
  /** 原保证金支付责任中最终承担实际付款的一方。 */
  | 'SOURCE_PAYMENT_COUNTERPARTY'
  /** 委托关系中的委托方。 */
  | 'TRUSTOR'
  /** 委托关系中的受托方。 */
  | 'TRUSTEE'
  /** 报销款的实际收款员工。 */
  | 'EMPLOYEE'
  /** 结算来源往来责任对应的稳定往来主体。 */
  | 'SETTLEMENT_SOURCE_COUNTERPARTY'
  /** 当前规则尚未确定对应主体，需补充信息或裁定。 */
  | 'PENDING'

/** 请收款表中的付款账号/收款账号各自归属哪一方；不是财务流水的额外字段。 */
export type FinanceAccountSubjectRole = FinanceMappingPartyRole | 'FROM_REGISTRATION' | 'NOT_APPLICABLE'

export type FinanceRegistrationKind = 'PAYMENT' | 'RECEIPT'
export type FinanceEntrustmentBranch = boolean | 'INHERITED' | 'NOT_APPLICABLE' | 'ANY'
export type FinanceRelationshipMaterialization =
  /** 仅用于已定义的代理外部账簿业务责任终点，不代表本方实际收付。 */
  | 'AFTER_SUPERVISOR_APPROVAL'
  | 'AFTER_RESPONSIBILITY_CONFIRMATION'
  /** 实际付款确认后建立往来责任。 */
  | 'AFTER_PAYMENT_CONFIRMATION'
  /** 实际到账确认后建立往来责任。 */
  | 'AFTER_RECEIPT_CONFIRMATION'
  /** 报销审批通过后建立往来责任。 */
  | 'AFTER_REIMBURSEMENT_APPROVAL'
  /** 不新建责任，复用原始业务来源中的往来责任。 */
  | 'REUSE_ORIGINAL_SOURCE'
  /** 该业务分支不建立往来责任。 */
  | 'NONE'
  /** 建账时点尚未裁定，暂不能据此创建往来。 */
  | 'UNRESOLVED'

/**
 * Mapping 的业务主键来自任务财务路径：task_finance_type + REQUEST/COLLECTION，
 * 并结合实际二级任务、会计分类（如果登记表有）和委托分支。到账类型不属于财务分类。
 */
export type FinanceRelationshipMappingKeyInput = {
  taskFinanceTypeCode: string
  taskFinanceSecondaryTypeCode: TaskFinanceSecondaryTypeCode
  secondaryTaskType: string
  /** 登记表的会计一级分类；收款场景可不提供。 */
  primaryFinanceTypeCode?: string
  /** 旧调用兼容别名；新调用使用 primaryFinanceTypeCode。 */
  financeCategoryCode?: string
}

export type FinanceRelationshipSelector = FinanceRelationshipMappingKeyInput & {
  financeSubcategoryCode?: string
  /** 所选二级任务的业务上下文，例如保证金/保函费或通用任务细分类型。 */
  taskContextCode?: string
  registrationKind?: FinanceRegistrationKind
  /** 已选二级任务的往来路线；用于将分类/任务规则进一步区分到具体计划。 */
  taskRelationshipRouteCode?: string
  /** 未知时只匹配 INHERITED/ANY 规则，不把缺值当作否。 */
  entrusted?: boolean
}

export type FinanceRelationshipRuleSelector = {
  /** 数据库 task_finance_type 中的业务财务类型。 */
  taskFinanceTypeCode: string
  /** 数据库 task_finance_secondary_type 中的 REQUEST/COLLECTION。 */
  taskFinanceSecondaryTypeCode: TaskFinanceSecondaryTypeCode
  secondaryTaskType: string
  /** 登记表会计分类；收款目前没有独立会计分类时留空。 */
  primaryFinanceTypeCode?: string
  /** 会计二级分类；'*' 表示规则不依赖此分类。 */
  financeSubcategoryCode?: string | '*'
  /** 二级任务上的细分业务代码，用于任务选定后解析固定财务分类。 */
  taskContextCode?: string
  /** 已选的二级任务往来路线；同一任务按不同路线产生不同关系计划时必须显式填写。 */
  taskRelationshipRouteCode?: string
  registrationKind: FinanceRegistrationKind
  /** INHERITED 表示读取来源一级任务的值；NOT_APPLICABLE 表示表单固定不委托。 */
  entrusted: FinanceEntrustmentBranch
}

export type FinanceMappingSharedAmountReference = {
  /** 同一 key 表示多个往来责任引用同一金额来源，不表示重复计算金额或现金流水。 */
  key: string
  label: string
}

export type FinanceRelationshipLeg = {
  /** 一个 leg 就是一条往来责任；映射行的固定往来数为 legs.length。 */
  responsibilityCode: string
  label: string
  creditorRole: FinanceMappingPartyRole
  debtorRole: FinanceMappingPartyRole
  /** 方向以当前核算主体为准；委托双方关系按当前主体在关系中的位置计算。 */
  direction: FinanceMappingDirection | 'BY_CURRENT_SUBJECT_ROLE' | 'PENDING'
  amountBasis: FinanceMappingAmountBasis
  amountSource: FinanceMappingAmountSource
  /** 可标明多条责任共用的本金或责任金额来源。 */
  sharedAmountReference?: FinanceMappingSharedAmountReference
}

export type FinanceRelationshipPlanMode =
  /** 按 legs 在 materializeAt 指定的流程节点建立往来。 */
  | 'MATERIALIZE'
  | 'REUSE_SOURCE'
  | 'FROM_SETTLEMENT_RESULT'
  | 'NONE'
  | 'PENDING'

export type FinanceConditionalRelationshipLeg = {
  /** 结算净额为正=投标部应付来源方；为负=来源方应付投标部。 */
  when: 'SETTLEMENT_NET_POSITIVE' | 'SETTLEMENT_NET_NEGATIVE'
  leg: FinanceRelationshipLeg
}

export type FinanceRelationshipPlan = {
  mode: FinanceRelationshipPlanMode
  /** 保存、提交请款/收款登记时始终不建往来。 */
  createAtRegistration: false
  materializeAt: FinanceRelationshipMaterialization
  timingConfidence: 'CONFIRMED_BY_WORKFLOW' | 'PROVISIONAL' | 'UNRESOLVED'
  legs: readonly FinanceRelationshipLeg[]
  /** 条件往来只在结算结果满足条件时追加；数量同样由映射声明。 */
  conditionalLegs?: readonly FinanceConditionalRelationshipLeg[]
  reuseResponsibilityCodes?: readonly string[]
  /** 回收等后续流程原样沿用来源映射实际建立的责任条目数，不预设来源一定有几条。 */
  reuseSourcePolicy?: 'ALL_SOURCE_PLAN_RESPONSIBILITIES'
  sourceConstraint?: string
}

export type FinanceSourceFieldCalculation = {
  operation: 'SUBTRACT_SUM'
  baseValueSource: string
  subtractItemsSource: string
  subtractItemValueField: string
  subtractItemMatch?: { field: string; equals: string }
  floorAtZero?: boolean
}

export type FinanceSourceFieldRule = {
  field: string
  required: boolean
  requiredWhen?: 'ENTRUSTED' | 'NOT_ENTRUSTED'
  purpose: string
  valueSource?: string
  calculation?: FinanceSourceFieldCalculation
}

export type FinanceSettlementFormulaRule = {
  methodCode: 'SERVICE_FEE_PLUS_COST' | 'SERVICE_FEE_INCLUDES_COST' | 'DIFFERENTIAL_REFUND' | 'FULL_REFUND'
  receivableFormula: string
  actualIncomeFormula: string
  settlementAmountFormula: string
}

export type FinanceRegistrationFormPolicy = {
  entrustment: {
    control: 'USER_SELECTABLE' | 'FIXED_FALSE' | 'INHERIT_LINKED_TASK' | 'INHERIT_PRIMARY_TASK' | 'READ_PRIMARY_TASK' | 'READ_TASK_RELATIONSHIP_ROUTE' | 'READ_SETTLEMENT_SOURCE'
    visible: boolean
    valueSource?: string
    /** valueSource 是任务路线码时，由该表显式给出是否委托，未知路线不得默认成否。 */
    routeValues?: Readonly<Record<string, boolean>>
    /** 当 valueSource 已解析为明确值时，表单改为只读继承该值。 */
    lockWhenValueSourcePresent?: boolean
    writeThroughField?: string
    partySelection?: {
      trustorChoices: readonly ('CURRENT_SUBJECT' | 'BOUND_AGENT')[]
      trusteeChoices: readonly ('CURRENT_SUBJECT' | 'BOUND_AGENT')[]
      visibleWhen: 'ENTRUSTED'
      mustBeDifferentParties: true
    }
    fixedValue?: boolean
    note: string
  }
  sourceFields: readonly FinanceSourceFieldRule[]
  amountEntry?: FinanceMappingAmountEntryPolicy
  /** Declares whether this registration captures interest and what unresolved cases should show. */
  interestHandling?: FinanceMappingInterestHandling
  invoiceRequirement: 'REQUIRED' | 'SELECT_BY_INVOICE_MODE' | 'NOT_APPLICABLE' | 'UNRESOLVED'
  accounts: {
    paymentAccountSubject: FinanceAccountSubjectRole
    receiptAccountSubject: FinanceAccountSubjectRole
    /** 汇款户名输入框旁显示的实际付款方业务角色，不代表财务主体或账号目录归属。 */
    remitterDisplayRole?: FinanceCashPartyRole
    /** 用于在表单账号字段旁标注实际账户归属方；该角色不代表财务主体或受控账号目录主体。 */
    receiptAccountDisplayRole?: FinanceCashPartyRole
    accountIsComputed: boolean
  }
  taskFlow: {
    bondRefund: 'BLOCK_UNTIL_BOND_PAYMENT_COMPLETES' | 'SKIP_NOT_APPLICABLE' | 'NOT_AFFECTED'
    /** 声明该任务在何时可完成；PENDING_DECISION 表示仍须业务裁定。 */
    completionGate?: 'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION' | 'PENDING_DECISION'
    settlementCostTreatment?: 'COUNT_APPROVED_COST_ONCE'
    note: string
  }
  multiTaskPolicy: 'SAME_CASH_TARGET_AND_DIRECTION' | 'SPLIT_ONLY_SAME_RECEIVING_SUBJECT' | 'ONE_TASK_PER_REGISTRATION'
  settlementCalculation?: {
    commissionAmountFormula: string
    pendingAmountFormula: string
    incomeFormula: string
    costFormula: string
    methods: readonly FinanceSettlementFormulaRule[]
  }
}

/** 业主只允许作为现金事实中的名称快照，不是财务责任或账号主体。 */
export type FinanceCashPartyRole = FinanceMappingPartyRole | 'OWNER' | 'REGISTRATION_INPUT'

/**
 * 现金计划只规定表单应收集哪些实际资金信息，以及何时确认；它不从往来责任推导流水。
 * 一次实际付款/到账确认最多产生一条现金事件，金额和账号以登记及确认事实为准。
 */
export type FinanceCashPlan = {
  /** 以 eventLedgerRole 所属账簿视角表示方向，不默认等于当前投标部账簿。 */
  direction: FinanceMappingDirection | 'FROM_SETTLEMENT_RESULT'
  payerRole: FinanceCashPartyRole
  payeeRole: FinanceCashPartyRole
  /** 流水由哪个主体账簿保存；外部主体账簿中的流水不会由当前系统创建。 */
  eventLedgerRole: FinanceMappingPartyRole
  /** 由哪个主体侧确认该笔实际现金事实。 */
  confirmationActorRole: FinanceMappingPartyRole
  confirmedAt: 'ACTUAL_PAYMENT_CONFIRMATION' | 'ACTUAL_RECEIPT_CONFIRMATION' | 'ACTUAL_SETTLEMENT_CASH_CONFIRMATION'
  eventSource: 'REGISTRATION_FIELDS_AND_ACTUAL_CONFIRMATION'
  eventCreation: 'ACTUAL_CASH_CONFIRMATION_ONLY' | 'EXTERNAL_LEDGER_ONLY'
  eventCardinality: 'ONE_PER_ACTUAL_CASH_CONFIRMATION'
  note: string
}

export type FinanceRelationshipMappingStatus = 'CONFIRMED' | 'PROVISIONAL' | 'PENDING_DECISION'
/** Whether this specific mapping branch may be submitted while adjacent branches remain provisional. */
export type FinanceRegistrationSubmissionPolicy = 'ALLOW_CONFIRMED_PLAN' | 'DRAFT_ONLY'

export type FinanceRelationshipMapping = {
  mappingCode: string
  status: FinanceRelationshipMappingStatus
  /** Explicit per-branch submit gate; avoids page-level route exceptions. */
  registrationSubmissionPolicy: FinanceRegistrationSubmissionPolicy
  selector: FinanceRelationshipRuleSelector
  taskLabel: string
  registrationLabel: string
  relationshipPlan: FinanceRelationshipPlan
  /** 表单字段和交互规则。页面依据此区块展示、要求、继承或计算字段。 */
  formPolicy: FinanceRegistrationFormPolicy
  /** 真实现金事实规则，独立于往来 legs；不在登记创建/提交时生成流水。 */
  cashPlan: FinanceCashPlan
  pendingQuestions: readonly string[]
}

