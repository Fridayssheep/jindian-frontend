import type {
  FinanceConditionalRelationshipLeg,
  FinanceCashPlan,
  FinanceRelationshipLeg,
  FinanceRelationshipMapping,
  FinanceRegistrationKind,
  FinanceRegistrationFormPolicy,
  FinanceMappingAmountEntryPolicy,
} from './types'

type FinanceRelationshipMappingDefinition = Omit<FinanceRelationshipMapping, 'registrationSubmissionPolicy'>
  & Partial<Pick<FinanceRelationshipMapping, 'registrationSubmissionPolicy'>>

function defineMapping(definition: FinanceRelationshipMappingDefinition): FinanceRelationshipMapping {
  return Object.freeze({
    ...definition,
    formPolicy: {
      ...definition.formPolicy,
      amountEntry: definition.formPolicy.amountEntry || {
        valueSource: 'REGISTRATION_AMOUNT',
        inputMode: 'EDITABLE',
        label: definition.selector.registrationKind === 'RECEIPT' ? '收款金额' : '请款金额',
        note: '按本次请款或收款登记填写金额。',
      },
    },
    registrationSubmissionPolicy: definition.registrationSubmissionPolicy
      ?? (definition.status === 'CONFIRMED' ? 'ALLOW_CONFIRMED_PLAN' : 'DRAFT_ONLY'),
  })
}

const bondAmountEntry: FinanceMappingAmountEntryPolicy = {
  valueSource: 'REGISTRATION_AMOUNT', inputMode: 'EDITABLE', label: '本批请款金额',
  note: '任务金额作为填单参考，保证金本金责任按本批申请金额建立。',
}

const linkedTaskAmountEntry: FinanceMappingAmountEntryPolicy = {
  valueSource: 'LINKED_TASK_DECLARED_AMOUNT',
  inputMode: 'READ_ONLY',
  label: '任务登记金额',
  note: '金额由绑定任务带出；如任务金额有误，应回到任务来源修正。',
}

const guaranteeFeeAmountEntry: FinanceMappingAmountEntryPolicy = {
  valueSource: 'REGISTRATION_AMOUNT',
  inputMode: 'EDITABLE',
  label: '请款金额',
  note: '按本次实际需支付的保函费填写；任务金额只作业务背景，不锁定本次登记金额。',
}

const guaranteeFeeCustomerCostLeg: FinanceRelationshipLeg = {
  responsibilityCode: 'EXPENSE_COST_CUSTOMER_RECEIVABLE',
  label: '当前主体应收客户保函费成本',
  creditorRole: 'CURRENT_SUBJECT',
  debtorRole: 'CUSTOMER',
  direction: 'INCOME',
  amountBasis: 'E',
  amountSource: 'REGISTRATION_AMOUNT',
}

const guaranteeFeeFormPolicy = (entrusted: boolean): FinanceRegistrationFormPolicy => ({
  entrustment: {
    control: 'USER_SELECTABLE', visible: true, valueSource: 'primaryTaskExtension.bondEntrustmentStatus',
    lockWhenValueSourcePresent: true,
    note: '新建请款默认采用一级任务的委托状态，可按本笔付款调整。委托值不改变保函费的客户成本责任。',
  },
  sourceFields: [
    { field: 'primaryTask.customer', required: true, purpose: '确定由哪个客户承担该项目成本。' },
    { field: 'registration.payee', required: true, purpose: '记录实际付款的第三方及收款账号；该第三方不建立往来。' },
  ],
  amountEntry: guaranteeFeeAmountEntry,
  invoiceRequirement: 'REQUIRED',
  accounts: { paymentAccountSubject: entrusted ? 'AGENT' : 'CURRENT_SUBJECT', receiptAccountSubject: 'FROM_REGISTRATION', accountIsComputed: true },
  taskFlow: { bondRefund: 'SKIP_NOT_APPLICABLE', settlementCostTreatment: 'COUNT_APPROVED_COST_ONCE', note: '主管审批只保留计划；本方实际付款或委托完成确认后建立客户成本责任，实际付款只记一笔流水；保函费计入结账成本一次且不生成保证金回收任务。' },
  multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION',
})

const settlementAmountEntry: FinanceMappingAmountEntryPolicy = {
  valueSource: 'APPROVED_SETTLEMENT_NET_AMOUNT',
  inputMode: 'READ_ONLY',
  absoluteValue: true,
  requiresSettlementStatus: 'CONFIRMED',
  directionFromSignedValue: 'POSITIVE_PAYMENT_NEGATIVE_RECEIPT',
  zeroValueBehavior: 'NO_CASH_CONFIRMATION',
  label: '已确认结算额',
  note: '主管确认净额；正数请款，负数收款，零额财务确认。',
}

const bondCustomerReceivable: FinanceRelationshipLeg = {
  responsibilityCode: 'BOND_CUSTOMER_RECEIVABLE',
  label: '投标部应收客户保证金',
  creditorRole: 'CURRENT_SUBJECT',
  debtorRole: 'CUSTOMER',
  direction: 'INCOME',
  amountBasis: 'P',
  amountSource: 'REGISTRATION_AMOUNT',
  sharedAmountReference: { key: 'BOND_PRINCIPAL', label: '保证金本金 P' },
}

const bondEntrustedResponsibility: FinanceRelationshipLeg = {
  responsibilityCode: 'BOND_TRUSTOR_TO_TRUSTEE',
  label: '保证金委托方与受托方责任',
  creditorRole: 'TRUSTEE',
  debtorRole: 'TRUSTOR',
  direction: 'BY_CURRENT_SUBJECT_ROLE',
  amountBasis: 'P',
  amountSource: 'REGISTRATION_AMOUNT',
  sharedAmountReference: { key: 'BOND_PRINCIPAL', label: '保证金本金 P' },
}

const bondPaymentFormPolicy = (
  paymentAccountSubject: 'CURRENT_SUBJECT' | 'AGENT' | 'TRUSTEE',
  writeThroughField?: string,
  amountEntry?: FinanceMappingAmountEntryPolicy,
): FinanceRegistrationFormPolicy => ({
  entrustment: {
    control: 'USER_SELECTABLE',
    visible: true,
    valueSource: writeThroughField ? 'primaryTaskExtension.bondEntrustmentStatus' : 'registration.entrusted',
    ...(writeThroughField ? { lockWhenValueSourcePresent: true } : {}),
    ...(writeThroughField ? { writeThroughField } : {}),
    ...(writeThroughField ? {
      partySelection: {
        trustorChoices: ['CURRENT_SUBJECT', 'BOUND_AGENT'] as const,
        trusteeChoices: ['CURRENT_SUBJECT', 'BOUND_AGENT'] as const,
        visibleWhen: 'ENTRUSTED' as const,
        mustBeDifferentParties: true as const,
      },
    } : {}),
    note: '保证金支付表单显示本笔委托值；一级任务拓展已有明确值时只读继承，未记录时可选择。委托双方从当前主体和一级任务已绑定承揽方／品牌公司中选择。',
  },
  sourceFields: [
    { field: 'primaryTask.customer', required: true, purpose: '确定投标部应收保证金的客户。' },
    { field: 'primaryTask.agent', required: false, requiredWhen: 'ENTRUSTED', purpose: '委托时作为委托双方可选主体之一。' },
  ],
  ...(amountEntry ? { amountEntry } : {}),
  invoiceRequirement: 'SELECT_BY_INVOICE_MODE',
  accounts: {
    paymentAccountSubject,
    receiptAccountSubject: 'NOT_APPLICABLE',
    receiptAccountDisplayRole: 'REGISTRATION_INPUT',
    accountIsComputed: true,
  },
  taskFlow: {
    bondRefund: 'BLOCK_UNTIL_BOND_PAYMENT_COMPLETES',
    note: '保证金支付实际完成后才解除回收任务的前置阻塞。',
  },
  multiTaskPolicy: 'SAME_CASH_TARGET_AND_DIRECTION',
})

const bondPaymentCashPlan = (payerRole: 'CURRENT_SUBJECT' | 'AGENT' | 'TRUSTEE'): FinanceCashPlan => ({
  direction: 'OUTFLOW',
  payerRole,
  payeeRole: 'REGISTRATION_INPUT',
  eventLedgerRole: 'CURRENT_SUBJECT',
  confirmationActorRole: 'CURRENT_SUBJECT',
  confirmedAt: 'ACTUAL_PAYMENT_CONFIRMATION',
  eventSource: 'REGISTRATION_FIELDS_AND_ACTUAL_CONFIRMATION',
  eventCreation: 'ACTUAL_CASH_CONFIRMATION_ONLY',
  eventCardinality: 'ONE_PER_ACTUAL_CASH_CONFIRMATION',
  note: '按本笔登记的实际收款方付款，付款账号归属本笔出款方。一次付款确认只生成一笔流水。',
})

const registrationCashPlan = (
  direction: FinanceCashPlan['direction'],
  confirmedAt: FinanceCashPlan['confirmedAt'],
  payerRole: FinanceCashPlan['payerRole'],
  payeeRole: FinanceCashPlan['payeeRole'],
  note: string,
  overrides: Partial<Pick<FinanceCashPlan, 'eventLedgerRole' | 'confirmationActorRole' | 'eventCreation'>> = {},
): FinanceCashPlan => ({
  direction,
  payerRole,
  payeeRole,
  eventLedgerRole: 'CURRENT_SUBJECT',
  confirmationActorRole: 'CURRENT_SUBJECT',
  confirmedAt,
  eventSource: 'REGISTRATION_FIELDS_AND_ACTUAL_CONFIRMATION',
  eventCreation: 'ACTUAL_CASH_CONFIRMATION_ONLY',
  eventCardinality: 'ONE_PER_ACTUAL_CASH_CONFIRMATION',
  note,
  ...overrides,
})

const settlementCalculation = {
  commissionAmountFormula: '服务费 + 报销成本 + 支出保证金 - 回收保证金',
  pendingAmountFormula: '委托金总和 + 收入',
  incomeFormula: '已确认的非委托款、保证金等往来收入总和',
  costFormula: '已确认报销/成本总和（成本只计一次）',
  methods: [
    { methodCode: 'SERVICE_FEE_PLUS_COST', receivableFormula: '服务费 + 成本合计', actualIncomeFormula: '服务费', settlementAmountFormula: '待结算额 - 服务费 - 成本合计' },
    { methodCode: 'SERVICE_FEE_INCLUDES_COST', receivableFormula: '服务费', actualIncomeFormula: '服务费 - 成本合计', settlementAmountFormula: '待结算额 - 服务费' },
    { methodCode: 'DIFFERENTIAL_REFUND', receivableFormula: '待结算额 - 退还金额', actualIncomeFormula: '待结算额 - 退还金额 - 成本合计', settlementAmountFormula: '退还金额' },
    { methodCode: 'FULL_REFUND', receivableFormula: '0', actualIncomeFormula: '收入 - 成本合计', settlementAmountFormula: '待结算额（未结算额）' },
  ],
} as const

const settlementResultRelationshipRules: readonly FinanceConditionalRelationshipLeg[] = [
  {
    when: 'SETTLEMENT_NET_POSITIVE',
    leg: {
      responsibilityCode: 'TENDER_SETTLEMENT_NET_PAYABLE',
      label: '结算净额为正：投标部应付来源责任方',
      creditorRole: 'SETTLEMENT_SOURCE_COUNTERPARTY',
      debtorRole: 'CURRENT_SUBJECT',
      direction: 'OUTFLOW',
      amountBasis: 'SETTLEMENT_RESULT',
      amountSource: 'APPROVED_SETTLEMENT_NET_AMOUNT',
    },
  },
  {
    when: 'SETTLEMENT_NET_NEGATIVE',
    leg: {
      responsibilityCode: 'TENDER_SETTLEMENT_NET_RECEIVABLE',
      label: '结算净额为负：来源责任方应付投标部',
      creditorRole: 'CURRENT_SUBJECT',
      debtorRole: 'SETTLEMENT_SOURCE_COUNTERPARTY',
      direction: 'INCOME',
      amountBasis: 'SETTLEMENT_RESULT',
      amountSource: 'APPROVED_SETTLEMENT_NET_AMOUNT',
    },
  },
]

const commissionCollectionEntrustmentPolicy = (routeCode: 'CUSTOMER_DIRECT' | 'AGENT_COLLECTS'): FinanceRegistrationFormPolicy => ({
  entrustment: {
    control: 'USER_SELECTABLE',
    visible: true,
    valueSource: 'secondaryTask.taskFinanceRelationshipRoute.routeCode',
    routeValues: { CUSTOMER_DIRECT: false, AGENT_COLLECTS: true },
    lockWhenValueSourcePresent: true,
    note: '委托金二级任务已选路线时继承：CUSTOMER_DIRECT 为否，AGENT_COLLECTS 为是；路线待定时由收款登记人选择，并按 Mapping 选择对应关系计划。',
  },
  sourceFields: [
    { field: 'secondaryTask.taskFinanceRelationshipRoute.routeCode', required: true, purpose: '确定是否委托及适用的责任关系分支。' },
    { field: 'primaryTask.customer', required: true, purpose: '确定委托金的实际付款客户及其付款账户档案。' },
    { field: 'primaryTask.agent', required: false, requiredWhen: 'ENTRUSTED', purpose: '品牌代收时，需确定本笔受托品牌。' },
  ],
  amountEntry: {
    valueSource: 'REGISTRATION_AMOUNT',
    inputMode: 'EDITABLE',
    label: '收款金额',
    note: routeCode === 'AGENT_COLLECTS'
      ? '按本次登记金额建立往来。受托品牌在自己的账簿确认客户实际到账。'
      : '按本次收款登记金额填写；客户实际到账仍以到账确认记录的金额为准。',
  },
  interestHandling: {
    mode: 'UNRESOLVED',
    label: '利息分配',
    note: '当前委托金收取的利息处理方式尚未裁定。',
  },
  invoiceRequirement: 'NOT_APPLICABLE',
  accounts: {
    paymentAccountSubject: 'CUSTOMER',
    receiptAccountSubject: routeCode === 'AGENT_COLLECTS' ? 'AGENT' : 'CURRENT_SUBJECT',
    remitterDisplayRole: 'CUSTOMER',
    accountIsComputed: true,
  },
  taskFlow: {
    bondRefund: 'NOT_AFFECTED',
    completionGate: 'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION',
    note: routeCode === 'AGENT_COLLECTS'
      ? '主管审核后，原申请人确认受托品牌完成收款，系统按本次金额建立两条往来并完成委托金任务。投标部应收品牌的金额留待后续结清。'
      : '客户直收主管审核只保留计划；财务确认实际到账并建立投标部应付客户往来后，委托金任务完成，同时记录本方现金流水。',
  },
  multiTaskPolicy: 'SPLIT_ONLY_SAME_RECEIVING_SUBJECT',
})

function commissionCollectionMapping(routeCode: 'CUSTOMER_DIRECT' | 'AGENT_COLLECTS'): FinanceRelationshipMapping {
  const entrusted = routeCode === 'AGENT_COLLECTS'
  const sharedCommissionAmount = { key: 'REGISTRATION_AMOUNT', label: '本次收款金额' } as const
  const customerPayable: FinanceRelationshipLeg = {
    responsibilityCode: 'COMMISSION_CUSTOMER_PAYABLE',
    label: '投标部应付客户委托金',
    creditorRole: 'CUSTOMER',
    debtorRole: 'CURRENT_SUBJECT',
    direction: 'OUTFLOW',
    amountBasis: 'REGISTRATION_AMOUNT',
    amountSource: 'REGISTRATION_AMOUNT',
    sharedAmountReference: sharedCommissionAmount,
  }
  const agentReceivable: FinanceRelationshipLeg = {
    responsibilityCode: 'COMMISSION_AGENT_RECEIVABLE',
    label: '投标部应收品牌代收委托金',
    creditorRole: 'CURRENT_SUBJECT',
    debtorRole: 'AGENT',
    direction: 'INCOME',
    amountBasis: 'REGISTRATION_AMOUNT',
    amountSource: 'REGISTRATION_AMOUNT',
    sharedAmountReference: sharedCommissionAmount,
  }

  return defineMapping({
    mappingCode: `BID_COMMISSION_INCOME.COMMISSION_COLLECTION.${routeCode}`,
    status: 'CONFIRMED',
    registrationSubmissionPolicy: 'ALLOW_CONFIRMED_PLAN',
    selector: {
      taskFinanceTypeCode: 'BID_COMMISSION_INCOME',
      taskFinanceSecondaryTypeCode: 'COLLECTION',
      secondaryTaskType: 'COMMISSION_COLLECTION',
      taskRelationshipRouteCode: routeCode,
      registrationKind: 'RECEIPT',
      entrusted,
    },
    taskLabel: `收取委托金：${entrusted ? '品牌代收' : '客户直收'}`,
    registrationLabel: entrusted
      ? '任务已选品牌代收时自动带入。路线待定时由经办人选择受托品牌。主管审核、原申请人确认代收完成后，按同一笔金额登记投标部应付客户和应收品牌两条往来。受托品牌在自己的账簿确认客户实际到账。'
      : '有明确任务路线时继承“客户直收”；路线待定时由收款登记选择“否”。首次实际到账确认按本次收款金额建立投标部应付客户往来，后续登记复用原往来并按本次登记金额分配；投标部每次实际到账只记录一条现金流水。',
    relationshipPlan: {
      mode: 'MATERIALIZE',
      createAtRegistration: false,
      materializeAt: entrusted ? 'AFTER_RECEIPT_CONFIRMATION' : 'AFTER_RESPONSIBILITY_CONFIRMATION',
      timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: entrusted ? [customerPayable, agentReceivable] : [customerPayable],
      sourceConstraint: '客户直付时，投标部财务确认到账并记录本方流水和应付客户往来。品牌代收时，主管审核后由原申请人确认代收完成，投标部建立应付客户和应收品牌两条同额往来。实际到账由受托品牌确认并记入品牌账簿。应收品牌往来保留至后续结清。委托金利息、免收及结算按对应规则处理。',
    },
    formPolicy: commissionCollectionEntrustmentPolicy(routeCode),
    cashPlan: registrationCashPlan(
      'INCOME', 'ACTUAL_RECEIPT_CONFIRMATION',
      'CUSTOMER',
      entrusted ? 'AGENT' : 'CURRENT_SUBJECT',
      entrusted
        ? '客户向本笔受托方付款。投标部登记客户汇款账户和受托方收款账户，受托方账簿记录实际到账。'
        : '客户直接向当前投标部主体支付委托金；实际账号和金额仍以收款登记及到账确认为准，一次到账只记录一笔现金。',
      entrusted ? { eventLedgerRole: 'AGENT', confirmationActorRole: 'AGENT', eventCreation: 'EXTERNAL_LEDGER_ONLY' } : undefined,
    ),
    pendingQuestions: [
      '客户直收按本方到账办理。受托品牌记录客户汇来的资金。品牌代收是否另需逐项目登记分配金额仍待裁定。',
      '明确两条往来在结账汇总中的贡献标记，避免将应付客户与应收品牌重复计入委托金总额。',
      '明确委托金利息及免收的关系责任和状态映射。',
    ],
  })
}

function commissionCollectionMappings(): FinanceRelationshipMapping[] {
  return [commissionCollectionMapping('CUSTOMER_DIRECT'), commissionCollectionMapping('AGENT_COLLECTS')]
}

function settlementMapping(registrationKind: FinanceRegistrationKind): FinanceRelationshipMapping {
  const payment = registrationKind === 'PAYMENT'
  return defineMapping({
    mappingCode: `${payment ? 'COMMISSION_SETTLEMENT.COMMISSION_SETTLEMENT_01' : 'TENDER_SETTLEMENT_RECEIPT'}.TENDER_SETTLEMENT`,
    status: 'CONFIRMED',
    selector: {
      taskFinanceTypeCode: payment ? 'COMMISSION_SETTLEMENT' : 'TENDER_SETTLEMENT_RECEIPT',
      taskFinanceSecondaryTypeCode: payment ? 'REQUEST' : 'COLLECTION',
      ...(payment ? { primaryFinanceTypeCode: 'COMMISSION_SETTLEMENT' } : {}),
      ...(payment ? { financeSubcategoryCode: 'COMMISSION_SETTLEMENT_01' } : {}),
      secondaryTaskType: 'TENDER_SETTLEMENT',
      registrationKind,
      entrusted: false,
    },
    taskLabel: '投标任务结算/结账',
    registrationLabel: '经办人按本次结算净额提交请款/收款；主管审批只保留计划，本方实际资金或委托完成确认后由 Mapping 建立唯一净额往来，并核销所选结算来源。',
    relationshipPlan: {
      mode: 'FROM_SETTLEMENT_RESULT',
      createAtRegistration: false,
      materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION',
      timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [],
      conditionalLegs: settlementResultRelationshipRules,
      sourceConstraint: '结算任务只生成结算计算结果及来源快照，不建往来、不核销来源。请款/收款登记带入有符号 settlementAmount 的绝对值并锁定方向；主管审批只保留计划，本方实际资金或委托完成确认后由 Mapping 建立唯一净额往来并核销本次选定来源。正数为投标部应付来源方，负数为来源方应付投标部。',
    },
    formPolicy: {
      entrustment: {
        control: 'FIXED_FALSE',
        visible: true,
        fixedValue: false,
        note: '结算请款/收款属于当前主体与客户之间的结算，不适用委托，固定为否。',
      },
      sourceFields: [
        { field: 'approvedSettlementSnapshot.sourceResponsibility', required: true, purpose: '提供来源往来主体和对应责任路线。' },
        { field: 'approvedSettlementSnapshot', required: true, purpose: '提供委托金、收入、成本、应收及退还计算结果。' },
      ],
      amountEntry: settlementAmountEntry,
      invoiceRequirement: 'NOT_APPLICABLE',
      accounts: {
        paymentAccountSubject: payment ? 'CURRENT_SUBJECT' : 'SETTLEMENT_SOURCE_COUNTERPARTY',
        receiptAccountSubject: payment ? 'CUSTOMER' : 'CURRENT_SUBJECT',
        accountIsComputed: false,
      },
      taskFlow: {
        bondRefund: 'NOT_AFFECTED',
        settlementCostTreatment: 'COUNT_APPROVED_COST_ONCE',
        note: '结算是最终核算；委托金、收入、成本和保证金净额按确认事实汇总，不能重复计入。',
      },
      multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION',
      settlementCalculation,
    },
    cashPlan: registrationCashPlan(
      'FROM_SETTLEMENT_RESULT', 'ACTUAL_SETTLEMENT_CASH_CONFIRMATION',
      payment ? 'CURRENT_SUBJECT' : 'SETTLEMENT_SOURCE_COUNTERPARTY',
      payment ? 'SETTLEMENT_SOURCE_COUNTERPARTY' : 'CURRENT_SUBJECT',
      '结算方向、金额和实际收付对象来自已确认结算结果及登记信息；零额或抵销不生成流水。',
    ),
    pendingQuestions: [],
  })
}

const bondRefundFormPolicy = {
  entrustment: { control: 'INHERIT_LINKED_TASK' as const, visible: true, valueSource: 'primaryTaskExtension.bondEntrustmentStatus', routeValues: { ENTRUSTED: true, NOT_ENTRUSTED: false }, note: '将投标一级任务拓展中的 ENTRUSTED/NOT_ENTRUSTED 映射为本次登记的委托布尔值；UNRECORDED/CONFLICT 保持待确认，不允许回收登记重新选择。' },
  sourceFields: [
    { field: 'primaryTask.bondAmount', required: true, purpose: '显示原保证金全额本金 P。', valueSource: 'originalBondPaymentEvent.principalAmount' },
    { field: 'primaryTaskExtension.bondEntrustmentStatus', required: true, purpose: '继承与回收二级任务同属一个投标一级任务拓展的保证金委托状态。' },
    {
      field: 'primaryTask.refundableBondPrincipalAmount', required: true,
      purpose: '原支付本金减去已确认的实际到账本金；退回通知不作为现金到账抵扣。',
      calculation: {
        operation: 'SUBTRACT_SUM' as const,
        baseValueSource: 'originalBondPaymentEvent.principalAmount',
        subtractItemsSource: 'originalBondPaymentEvent.returns',
        subtractItemValueField: 'principalAmount',
        subtractItemMatch: { field: 'recordKind', equals: 'BRAND_ACTUAL_RECEIPT' },
        floorAtZero: true,
      },
    },
    { field: 'originalBondPaymentEvent', required: true, purpose: '固定回收来源并防止跨来源回收；该来源仅用于确定主体与对方，不复用原责任记录。' },
  ],
  invoiceRequirement: 'NOT_APPLICABLE' as const,
  accounts: {
    paymentAccountSubject: 'FROM_REGISTRATION' as const, receiptAccountSubject: 'CURRENT_SUBJECT' as const,
    remitterDisplayRole: 'REGISTRATION_INPUT' as const,
    accountIsComputed: true,
  },
  taskFlow: { bondRefund: 'BLOCK_UNTIL_BOND_PAYMENT_COMPLETES' as const, note: '保证金支付完成前阻塞回收；保函费任务上的回收任务应跳过。' },
  multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION' as const,
}

const bondRefundCashPlan = registrationCashPlan(
  'INCOME', 'ACTUAL_RECEIPT_CONFIRMATION', 'REGISTRATION_INPUT', 'CURRENT_SUBJECT',
  '退款汇款方取实际回单，收款主体由原支付事实确定。实际到账确认后记录本次现金。',
)

function mainCostPayment(subcategory: string, entrusted: boolean): FinanceRelationshipMapping {
  const payer = entrusted ? 'AGENT' : 'CURRENT_SUBJECT'
  const customerReceivable: FinanceRelationshipLeg = {
    responsibilityCode: 'EXPENSE_COST_CUSTOMER_RECEIVABLE', label: '投标部应收客户项目成本',
    creditorRole: 'CURRENT_SUBJECT', debtorRole: 'CUSTOMER', direction: 'INCOME',
    amountBasis: 'REGISTRATION_AMOUNT', amountSource: 'REGISTRATION_AMOUNT',
  }
  const brandPayable: FinanceRelationshipLeg = {
    responsibilityCode: 'AGENT_PAYABLE', label: '投标部应付品牌公司代付款',
    creditorRole: 'AGENT', debtorRole: 'CURRENT_SUBJECT', direction: 'OUTFLOW',
    amountBasis: 'REGISTRATION_AMOUNT', amountSource: 'REGISTRATION_AMOUNT',
  }
  return defineMapping({
    mappingCode: `DIRECT_EXPENSE.GENERAL.${subcategory}.${entrusted ? 'TRUE' : 'FALSE'}`,
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'DIRECT_EXPENSE', taskFinanceSecondaryTypeCode: 'REQUEST', secondaryTaskType: 'GENERAL', taskContextCode: 'DIRECT_EXPENSE', primaryFinanceTypeCode: 'MAIN_COST', financeSubcategoryCode: subcategory, registrationKind: 'PAYMENT', entrusted },
    taskLabel: '其他任务：主营成本请款',
    registrationLabel: entrusted ? '由案卷绑定品牌公司代付。' : '由本方付款。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false,
      materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: entrusted ? [customerReceivable, brandPayable] : [customerReceivable],
      sourceConstraint: '以本笔请款金额分别记录客户应收和适用的品牌应付。',
    },
    formPolicy: {
      entrustment: { control: 'USER_SELECTABLE', visible: true, note: '选择是否由案卷绑定品牌公司代付。' },
      sourceFields: [{ field: 'registration.amount', required: true, purpose: '本次请款金额。' }],
      invoiceRequirement: 'SELECT_BY_INVOICE_MODE',
      accounts: { paymentAccountSubject: payer, receiptAccountSubject: 'FROM_REGISTRATION', accountIsComputed: true },
      taskFlow: { bondRefund: 'NOT_AFFECTED', note: '本方实付或发起人确认委托完成后建立往来，按票据办理结果完成任务。' },
      multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION',
    },
    cashPlan: registrationCashPlan(
      'OUTFLOW', 'ACTUAL_PAYMENT_CONFIRMATION', payer, 'REGISTRATION_INPUT',
      entrusted ? '由品牌公司记录实际付款，投标部确认委托履行。' : '实际付款确认时记录一笔本方支出。',
      entrusted ? { eventLedgerRole: 'AGENT', confirmationActorRole: 'AGENT', eventCreation: 'EXTERNAL_LEDGER_ONLY' } : undefined,
    ),
    pendingQuestions: [],
  })
}

function expenseReimbursementPayment(entrusted: boolean): FinanceRelationshipMapping {
  const payer = entrusted ? 'AGENT' : 'CURRENT_SUBJECT'
  const customerReceivable: FinanceRelationshipLeg = {
    responsibilityCode: 'EXPENSE_COST_CUSTOMER_RECEIVABLE', label: '投标部应收客户报销成本',
    creditorRole: 'CURRENT_SUBJECT', debtorRole: 'CUSTOMER', direction: 'INCOME',
    amountBasis: 'E', amountSource: 'REGISTRATION_AMOUNT',
  }
  const brandPayable: FinanceRelationshipLeg = {
    responsibilityCode: 'AGENT_PAYABLE', label: '投标部应付品牌公司报销代付款',
    creditorRole: 'AGENT', debtorRole: 'CURRENT_SUBJECT', direction: 'OUTFLOW',
    amountBasis: 'E', amountSource: 'REGISTRATION_AMOUNT',
  }
  return defineMapping({
    mappingCode: `BID_COST.EXPENSE_REIMBURSEMENT.${entrusted ? 'TRUE' : 'FALSE'}`,
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'EXPENSE_REIMBURSEMENT', taskFinanceSecondaryTypeCode: 'REQUEST', primaryFinanceTypeCode: 'BID_COST', financeSubcategoryCode: '*', secondaryTaskType: 'EXPENSE_REIMBURSEMENT', registrationKind: 'PAYMENT', entrusted },
    taskLabel: '业务成本报销',
    registrationLabel: entrusted ? '由案卷绑定品牌使用对公账户向本笔收款人付款。' : '由投标部向本笔收款人付款。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false,
      materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: entrusted ? [customerReceivable, brandPayable] : [customerReceivable],
      sourceConstraint: '按本次报销金额记录客户应收和适用的品牌应付，客户结账只计一次报销成本。',
    },
    formPolicy: {
      entrustment: { control: 'USER_SELECTABLE', visible: true, note: '可委托案卷绑定品牌使用对公账户代付。' },
      sourceFields: [
        { field: 'registration.amount', required: true, purpose: '按本笔报销金额建立客户成本责任。' },
        { field: 'registration.payeeName', required: true, purpose: '确定本次请款收款人。' },
        { field: 'primaryTask.customer', required: true, purpose: '确定承担报销成本的案卷客户。' },
      ],
      amountEntry: { valueSource: 'REGISTRATION_AMOUNT', inputMode: 'EDITABLE', label: '请款金额', note: '有历史正式报销单时沿用原金额。' },
      invoiceRequirement: 'SELECT_BY_INVOICE_MODE',
      accounts: { paymentAccountSubject: payer, receiptAccountSubject: 'FROM_REGISTRATION', accountIsComputed: true },
      taskFlow: { bondRefund: 'NOT_AFFECTED', settlementCostTreatment: 'COUNT_APPROVED_COST_ONCE', note: '经批准成本进入结账汇总一次。' },
      multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION',
    },
    cashPlan: registrationCashPlan(
      'OUTFLOW', 'ACTUAL_PAYMENT_CONFIRMATION', payer, 'REGISTRATION_INPUT',
      entrusted ? '实际代付款由品牌账簿记录，投标部确认委托履行。' : '实际付款对象取本次登记的收款人员。',
      entrusted ? { eventLedgerRole: 'AGENT', confirmationActorRole: 'AGENT', eventCreation: 'EXTERNAL_LEDGER_ONLY' } : undefined,
    ),
    pendingQuestions: [],
  })
}

export const FINANCE_RELATIONSHIP_MAPPING: readonly FinanceRelationshipMapping[] = Object.freeze([
  ...[14, 19, 20, 21, 22, 23, 24, 25].flatMap(code =>
    [false, true].map(entrusted => mainCostPayment(`MAIN_COST_${code}`, entrusted))),
  ...([['ADMIN_EXPENSE', '*'], ['ADMIN_SALES_EXPENSE', 'ADMIN_SALES_EXPENSE_01'], ['SALES_EXPENSE', '*'], ['MAIN_COST', '*']] as const).map(([category, subcategory]) => defineMapping({
    mappingCode: `DIRECT_EXPENSE.GENERAL.${category}`,
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'DIRECT_EXPENSE', taskFinanceSecondaryTypeCode: 'REQUEST', secondaryTaskType: 'GENERAL', taskContextCode: 'DIRECT_EXPENSE', primaryFinanceTypeCode: category, financeSubcategoryCode: subcategory, registrationKind: 'PAYMENT', entrusted: false },
    taskLabel: '其他任务：直接支出', registrationLabel: '按本次实际收款对象付款。',
    relationshipPlan: { mode: 'NONE', createAtRegistration: false, materializeAt: 'NONE', timingConfidence: 'CONFIRMED_BY_WORKFLOW', legs: [], sourceConstraint: '适用费用实际付给已核验的收款单位后，按本次流水建立并结清该单位的往来。' },
    formPolicy: {
      entrustment: { control: 'FIXED_FALSE', visible: true, fixedValue: false, note: '直接支出由本方付款，固定不委托。' },
      sourceFields: [{ field: 'registration.amount', required: true, purpose: '本次实际付款金额。' }],
      invoiceRequirement: 'SELECT_BY_INVOICE_MODE',
      accounts: { paymentAccountSubject: 'CURRENT_SUBJECT', receiptAccountSubject: 'FROM_REGISTRATION', accountIsComputed: true },
      taskFlow: { bondRefund: 'NOT_AFFECTED', note: '按实际付款和票据办理结果完成任务。' },
      multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION',
    },
    cashPlan: registrationCashPlan('OUTFLOW', 'ACTUAL_PAYMENT_CONFIRMATION', 'CURRENT_SUBJECT', 'REGISTRATION_INPUT', '实际付款确认时记录一笔本方支出。'), pendingQuestions: [],
  })),
  defineMapping({
    mappingCode: 'BID_SERVICE_FEE_ADVANCE.GENERAL.FALSE', status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_SERVICE_FEE_ADVANCE', taskFinanceSecondaryTypeCode: 'COLLECTION', secondaryTaskType: 'GENERAL', taskContextCode: 'BID_SERVICE_FEE_ADVANCE', registrationKind: 'RECEIPT', entrusted: false },
    taskLabel: '其他任务：提前收取服务费', registrationLabel: '客户预付最终服务费，结算时抵扣已收部分。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false, materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [{ responsibilityCode: 'ADVANCE_SERVICE_FEE_CUSTOMER_PAYABLE', label: '当前主体暂收客户预付服务费', creditorRole: 'CUSTOMER', debtorRole: 'CURRENT_SUBJECT', direction: 'OUTFLOW', amountBasis: 'REGISTRATION_AMOUNT', amountSource: 'REGISTRATION_AMOUNT' }],
      sourceConstraint: '到账确认后建立客户预付款责任；按未结余额参与最终结算，现金不重复贡献结算金额。',
    },
    formPolicy: {
      entrustment: { control: 'FIXED_FALSE', visible: true, fixedValue: false, note: '客户直接向本方预付服务费。' },
      sourceFields: [{ field: 'primaryTask.customer', required: true, purpose: '确定预付服务费的客户。' }],
      invoiceRequirement: 'NOT_APPLICABLE',
      accounts: { paymentAccountSubject: 'CUSTOMER', receiptAccountSubject: 'CURRENT_SUBJECT', remitterDisplayRole: 'CUSTOMER', accountIsComputed: true },
      taskFlow: { bondRefund: 'NOT_AFFECTED', completionGate: 'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION', note: '实际到账并建立预付款责任后完成本任务，最终结算仍独立办理。' },
      multiTaskPolicy: 'ONE_TASK_PER_REGISTRATION',
    },
    cashPlan: registrationCashPlan('INCOME', 'ACTUAL_RECEIPT_CONFIRMATION', 'CUSTOMER', 'CURRENT_SUBJECT', '到账确认只记录一次；预收不提前认作最终服务费收入。'), pendingQuestions: [],
  }),
  defineMapping({
    mappingCode: 'BID_BOND.BID_BOND_OUTFLOW.BOND_PAYMENT.FALSE',
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_BOND', taskFinanceSecondaryTypeCode: 'REQUEST', primaryFinanceTypeCode: 'BID_BOND', financeSubcategoryCode: 'BID_BOND_OUTFLOW', secondaryTaskType: 'BOND_PAYMENT', taskContextCode: 'BID_BOND', registrationKind: 'PAYMENT', entrusted: false },
    taskLabel: '保证金支付：未委托',
    registrationLabel: '请款显示本笔是否委托；一级任务拓展已记录时只读继承，未记录时可选择。本条对应“否”，只计划建立客户保证金责任。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false,
      materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [bondCustomerReceivable],
      sourceConstraint: '金额为绑定任务的全额保证金本金 P，不附加账号；责任确认终点成功后建立责任，实际付款只记录一次。',
    },
    formPolicy: bondPaymentFormPolicy('CURRENT_SUBJECT', 'linkedBondPaymentTask.registrationSnapshot.entrusted', bondAmountEntry),
    cashPlan: bondPaymentCashPlan('CURRENT_SUBJECT'),
    pendingQuestions: [],
  }),
  defineMapping({
    mappingCode: 'BID_BOND.BID_BOND_OUTFLOW.BOND_PAYMENT.TRUE',
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_BOND', taskFinanceSecondaryTypeCode: 'REQUEST', primaryFinanceTypeCode: 'BID_BOND', financeSubcategoryCode: 'BID_BOND_OUTFLOW', secondaryTaskType: 'BOND_PAYMENT', taskContextCode: 'BID_BOND', registrationKind: 'PAYMENT', entrusted: true },
    taskLabel: '保证金支付：委托',
    registrationLabel: '一级任务拓展已记录时继承“是”，未记录时可在请款选择；保留投标部应收客户 P，并在委托方/受托方之间计划建立全额 P 的第二条责任。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false,
      materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [bondCustomerReceivable, bondEntrustedResponsibility],
      sourceConstraint: '两条责任共用同一个 BOND_PRINCIPAL 引用；责任确认终点成功后建立责任。两条责任不把本金或现金流水翻倍。投标部作为委托方时，受托品牌默认取一级任务绑定，可从当前可用品牌目录改选并随本笔请款保存。',
    },
    formPolicy: bondPaymentFormPolicy('TRUSTEE', 'linkedBondPaymentTask.registrationSnapshot.entrusted', bondAmountEntry),
    cashPlan: bondPaymentCashPlan('TRUSTEE'),
    pendingQuestions: [],
  }),
  defineMapping({
    mappingCode: 'BID_COST.BID_GUARANTEE_FEE.BOND_PAYMENT.FALSE',
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_GUARANTEE_FEE', taskFinanceSecondaryTypeCode: 'REQUEST', primaryFinanceTypeCode: 'BID_COST', financeSubcategoryCode: '*', secondaryTaskType: 'BOND_PAYMENT', taskContextCode: 'BID_GUARANTEE_FEE', registrationKind: 'PAYMENT', entrusted: false },
    taskLabel: '保函费支付：未委托',
    registrationLabel: '二级任务为保函费时使用投标成本主分类匹配；责任确认终点成功后按本次登记金额建立当前主体应收客户成本责任，实际付款仍独立记一笔流水。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false, materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [guaranteeFeeCustomerCostLeg], sourceConstraint: 'E 取本次登记实际保函费金额；该条客户成本责任不以任务扩展金额锁定。第三方仅是现金流水收款对象，不建立第三方往来。',
    },
    formPolicy: guaranteeFeeFormPolicy(false),
    cashPlan: registrationCashPlan('OUTFLOW', 'ACTUAL_PAYMENT_CONFIRMATION', 'CURRENT_SUBJECT', 'REGISTRATION_INPUT',
      '未委托时由当前主体向登记的保函服务方付款；实际付款确认只生成一笔现金流水，不由责任计划推导。'),
    pendingQuestions: [],
  }),
  defineMapping({
    mappingCode: 'BID_COST.BID_GUARANTEE_FEE.BOND_PAYMENT.TRUE',
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_GUARANTEE_FEE', taskFinanceSecondaryTypeCode: 'REQUEST', primaryFinanceTypeCode: 'BID_COST', financeSubcategoryCode: '*', secondaryTaskType: 'BOND_PAYMENT', taskContextCode: 'BID_GUARANTEE_FEE', registrationKind: 'PAYMENT', entrusted: true },
    taskLabel: '保函费支付：委托状态不改变成本往来',
    registrationLabel: '是否委托只作为登记选择保存；保函费仍按成本报销规则建立一条客户成本责任，不生成承揽方往来。',
    relationshipPlan: {
      mode: 'MATERIALIZE', createAtRegistration: false, materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [guaranteeFeeCustomerCostLeg], sourceConstraint: 'E 取本次登记实际保函费金额；该条客户成本责任不以任务扩展金额锁定。第三方仅是现金流水收款对象，不建立第三方往来。',
    },
    formPolicy: guaranteeFeeFormPolicy(true),
    cashPlan: registrationCashPlan('OUTFLOW', 'ACTUAL_PAYMENT_CONFIRMATION', 'AGENT', 'REGISTRATION_INPUT',
      '委托时由本笔受托品牌向登记的保函服务方付款。受托品牌确认实际付款后记录现金流水。'),
    pendingQuestions: [],
  }),
  defineMapping({
    mappingCode: 'BID_BOND.BOND_REFUND.INHERITED.FALSE',
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_BOND_RETURN', taskFinanceSecondaryTypeCode: 'COLLECTION', secondaryTaskType: 'BOND_REFUND', registrationKind: 'RECEIPT', taskRelationshipRouteCode: 'SOURCE_RECEIVER', entrusted: false },
    taskLabel: '回收保证金：未委托',
    registrationLabel: '退款确认后，按本次回收本金抵销同一客户的原保证金应收和本次回收应付。',
    relationshipPlan: {
      mode: 'REUSE_SOURCE', createAtRegistration: false, materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [],
      sourceConstraint: '按原保证金支出确定客户与本金，利息单独记录。',
    },
    formPolicy: bondRefundFormPolicy,
    cashPlan: bondRefundCashPlan,
    pendingQuestions: [],
  }),
  defineMapping({
    mappingCode: 'BID_BOND.BOND_REFUND.INHERITED.TRUE',
    status: 'CONFIRMED',
    selector: { taskFinanceTypeCode: 'BID_BOND_RETURN', taskFinanceSecondaryTypeCode: 'COLLECTION', secondaryTaskType: 'BOND_REFUND', registrationKind: 'RECEIPT', taskRelationshipRouteCode: 'SOURCE_RECEIVER', entrusted: true },
    taskLabel: '回收保证金：委托',
    registrationLabel: '退款确认后，按本次回收本金抵销同一客户的原保证金应收和本次回收应付，并冲减原委托往来。',
    relationshipPlan: {
      mode: 'REUSE_SOURCE', createAtRegistration: false, materializeAt: 'AFTER_RESPONSIBILITY_CONFIRMATION', timingConfidence: 'CONFIRMED_BY_WORKFLOW',
      legs: [],
      sourceConstraint: '按原保证金支出确定委托往来、客户和本金，利息单独记录。',
    },
    formPolicy: bondRefundFormPolicy,
    cashPlan: bondRefundCashPlan,
    pendingQuestions: [],
  }),
  expenseReimbursementPayment(false),
  expenseReimbursementPayment(true),
  ...commissionCollectionMappings(),
  settlementMapping('PAYMENT'),
  settlementMapping('RECEIPT'),
])

