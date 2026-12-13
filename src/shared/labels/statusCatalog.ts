export type StatusTagTone = 'success' | 'warning' | 'danger' | 'info' | 'primary'

export interface StatusTagMeta {
  label: string
  tone: StatusTagTone
}

const meta = (label: string, tone: StatusTagTone = 'info'): StatusTagMeta => ({ label, tone })

/**
 * Backend enum labels used by status-like tags and status columns.
 * Keep separate namespaces where the same code has different workflow meaning.
 */
export const statusCatalog = {
  'finance.partyKind': { CUSTOMER: meta('客户'), DEPARTMENT: meta('部门'), SUBJECT: meta('财务主体'), PERSON: meta('人员') },
  'finance.cashPartyStage': { ACTUAL: meta('已确认事实'), PLANNED: meta('计划，尚未确认') },
  'finance.partyResolution': {
    RESOLVED: meta('名称已核实'), HISTORICAL_SNAPSHOT: meta('历史名称快照'),
    MISSING_ID: meta('对象身份未记录', 'warning'), MISSING_NAME: meta('对象名称未记录', 'warning'),
    SNAPSHOT_CONFLICT: meta('历史名称存在冲突', 'warning'), NOT_APPLICABLE: meta('不适用'),
  },
  'finance.executionRole': { OWN_PAYMENT: meta('本方自行付款'), DELEGATED_PAYMENT: meta('委托他方付款'), ENTRUSTED_PAYMENT: meta('本方受托付款'), OWN_RECEIPT: meta('本方实际收款') },
  'task.primaryTaskType': { TENDER: meta('投标'), SUPERVISION: meta('监理') },
  'task.primaryTask': { OPEN: meta('进行中', 'primary'), PENDING_REVIEW: meta('待主管验收', 'warning'), COMPLETED: meta('已完成', 'success'), CLOSED: meta('已结束'), CLOSED_UNWON: meta('未中标结束'), CLOSED_AWARDED: meta('中标移交结束', 'success'), STOPPED: meta('已停标', 'danger') },
  'foundation.mappingImpact': { CURRENT_MATCH: meta('与拟定配置一致'), SNAPSHOT_PRESERVED: meta('正常历史快照，保留'), MISSING_SNAPSHOT: meta('参与方快照缺失', 'warning'), REVIEW_REQUIRED: meta('需要人工核查', 'warning') },
  'foundation.projectOwnerResolution': { LINKED: meta('已关联公共业主'), UNLINKED: meta('尚未关联公共业主') },
  'finance.bankAccountType': { BASIC: meta('基本户'), GENERAL: meta('一般户'), PRIVATE_RESERVE: meta('私人备用金账户') },
  'brand.assistanceHandling': {
    PENDING: meta('未开始'), IN_PROGRESS: meta('办理中', 'primary'), COMPLETED: meta('已完成', 'success'),
  },
  'brand.assistanceType': {
    SUPERVISION_PERFORMANCE_BOND_PAYMENT: meta('监理履约保证金代付'),
    BOND_PAYMENT: meta('保证金代付'), BOND_REFUND: meta('保证金回收'), COMMISSION_COLLECTION: meta('委托金代收'),
  },
  'brand.assistanceFinanceType': {
    PAYMENT_REQUEST: meta('付款申请'),
    BID_BOND: meta('保证金代付'), BID_BOND_RETURN: meta('保证金回收'), BID_COMMISSION_INCOME: meta('委托金代收'),
  },
  'operations.task': { OPEN: meta('进行中', 'primary'), COMPLETED: meta('已完成', 'success'), CLOSED: meta('已结束', 'success') },
  'operations.financeClose': { OPEN: meta('未结案', 'warning'), CLOSED: meta('已结案', 'success') },
  'operations.agreement': { NOT_CONFIGURED: meta('尚未配置', 'warning'), CONFIGURED: meta('已配置', 'success') },
  'finance.plan': {
    AWAITING_EXTERNAL_INCOME: meta('待申请人确认委托收款', 'warning'),
    DRAFT: meta('草稿'), RETURNED: meta('退回补充', 'danger'), SUPERVISOR_REVIEW: meta('待主管审核', 'warning'),
    AWAITING_PAYMENT: meta('待财务确认实际付款', 'warning'), FINANCE_PENDING: meta('待财务确认', 'warning'),
    AWAITING_TASK_OWNER: meta('待当前任务负责人确认委托完成', 'warning'),
    AWAITING_EXTERNAL_PAYMENT: meta('待原发起人确认委托完成', 'warning'), BUSINESS_PENDING: meta('待业务确认', 'warning'), COMPLETED: meta('责任确认完成', 'success'),
  },
  'finance.invoiceMode': { INVOICE_FIRST: meta('先票后款'), PAID_BEFORE_INVOICE: meta('先款后票'), NO_INVOICE: meta('无需票据') },
  'finance.payment': {
    DRAFT: meta('草稿'), RETURNED: meta('退回补充', 'danger'), SUBMITTED: meta('待审核', 'warning'),
    SUPERVISOR_REVIEW: meta('待审核', 'warning'), INVOICE_REVIEW: meta('票据待审核', 'warning'),
    AWAITING_EXTERNAL_PAYMENT: meta('待确认委托完成', 'warning'), AWAITING_PAYMENT: meta('待打款', 'warning'), APPROVED: meta('待实际收付', 'warning'),
    TICKET_PENDING: meta('待补充票据', 'warning'), COMPLETED: meta('完成', 'success'),
  },
  'finance.income': {
    AWAITING_EXTERNAL_INCOME: meta('待申请人确认委托收款', 'warning'),
    DRAFT: meta('草稿'), RETURNED: meta('退回补充', 'danger'), SUBMITTED: meta('待审核', 'warning'),
    FINANCE_PENDING: meta('待财务确认', 'warning'), PENDING_CLAIM: meta('待认领', 'warning'),
    COMPLETED: meta('完成', 'success'),
  },
  'brand.finance': {
    DRAFT: meta('草稿'), SUBMITTED: meta('待部门审核', 'warning'), RETURNED: meta('退回补充', 'danger'),
    FINANCE_PENDING: meta('待财务确认', 'warning'), PENDING_CLAIM: meta('待认领', 'warning'),
    SUPERVISOR_REVIEW: meta('主管审核', 'warning'), INVOICE_REVIEW: meta('票据审核', 'warning'),
    AWAITING_EXTERNAL_PAYMENT: meta('待确认委托完成', 'warning'), AWAITING_PAYMENT: meta('待实际付款', 'warning'), TICKET_PENDING: meta('待补票', 'warning'),
    COMPLETED: meta('已完成', 'success'),
  },
  'shared.financeWorkspace': {
    AWAITING_EXTERNAL_INCOME: meta('待申请人确认委托收款', 'warning'),
    DRAFT: meta('草稿'), SUBMITTED: meta('待部门审核', 'warning'), RETURNED: meta('退回补充', 'danger'),
    FINANCE_PENDING: meta('待财务确认', 'warning'), PENDING_CLAIM: meta('待认领', 'warning'),
    COMPLETED: meta('已完成', 'success'), AWAITING_EXTERNAL_PAYMENT: meta('待确认委托完成', 'warning'), AWAITING_PAYMENT: meta('待实际付款', 'warning'),
    SUPERVISOR_REVIEW: meta('部门审核', 'warning'), INVOICE_REVIEW: meta('票据审核', 'warning'),
    TICKET_PENDING: meta('待补票', 'warning'),
  },
  'shared.financeLedger': {
    AWAITING_EXTERNAL_INCOME: meta('待申请人确认委托收款', 'warning'),
    DRAFT: meta('草稿'), SUBMITTED: meta('已提交', 'warning'), RETURNED: meta('已退回', 'danger'),
    PENDING_CLAIM: meta('待认领', 'warning'), FINANCE_PENDING: meta('待财务确认', 'warning'),
    AWAITING_EXTERNAL_PAYMENT: meta('待确认委托完成', 'warning'), AWAITING_PAYMENT: meta('待实际付款', 'warning'), COMPLETED: meta('已完成', 'success'),
  },
  'finance.ledger': {
    AWAITING_EXTERNAL_INCOME: meta('待申请人确认委托收款', 'warning'),
    DRAFT: meta('草稿'), SUBMITTED: meta('待审核', 'warning'), PENDING: meta('待审核', 'warning'),
    IN_REVIEW: meta('审核中', 'warning'), SUPERVISOR_REVIEW: meta('主管审核', 'warning'),
    INVOICE_REVIEW: meta('票据待审核', 'warning'), FINANCE_PENDING: meta('待财务确认', 'warning'),
    PENDING_CLAIM: meta('待认领', 'warning'), AWAITING_EXTERNAL_PAYMENT: meta('待确认委托完成', 'warning'), AWAITING_PAYMENT: meta('待实际付款', 'warning'), TICKET_PENDING: meta('待补票', 'warning'),
    APPROVED: meta('已通过', 'success'), RETURNED: meta('已退回', 'danger'),
    REJECTED: meta('已驳回', 'danger'), COMPLETED: meta('已完成', 'success'),
    CANCELLED: meta('已取消'), CONFIRMED: meta('已确认', 'success'),
  },
  'finance.incomeWorkflowEvent': {
    CREATED: meta('创建收款登记'), DRAFT: meta('保存收款草稿'), UPDATED: meta('修改收款登记'),
    SUBMITTED: meta('提交登记'), INCOME_SUBMITTED_TO_FINANCE: meta('提交财务确认'), BID_INCOME_SUBMITTED_TO_FINANCE: meta('提交财务确认'), FINANCE_PENDING: meta('部门审核通过'), AWAITING_EXTERNAL_INCOME: meta('部门审核通过'), INCOME_APPROVED: meta('部门审核通过'),
    COMPLETED: meta('部门审核通过，收款登记完成'), RETURNED: meta('退回补充'), FUNDS_CONFIRMED: meta('到账确认'),
  },
  'finance.paymentWorkflowEvent': {
    CREATED: meta('创建请款登记'), DRAFT: meta('保存请款草稿'), UPDATED: meta('修改请款登记'),
    SUPERVISOR_REVIEW: meta('提交请款'), SUBMITTED: meta('提交请款'),
    INVOICE_REVIEW: meta('进入票据审核'), AWAITING_PAYMENT: meta('进入付款办理'),
    AWAITING_EXTERNAL_PAYMENT: meta('待确认委托完成'), RETURNED: meta('退回补充'),
    EXTERNAL_PAYMENT_COMPLETED: meta('确认委托完成'), ADMIN_EXTERNAL_BOND_COMPLETED: meta('管理员代办保证金委托确认'),
    FUNDS_CONFIRMED: meta('付款确认'), TICKET_PENDING: meta('待补票'), COMPLETED: meta('请款流程完成'),
  },
  'finance.eventType': {
    AWAITING_EXTERNAL_INCOME: meta('主管审核通过，待申请人确认委托收款', 'warning'),
    OTHER_INCOME: meta('普通收款'),
    BID_BOND_EXTERNAL_PAYMENT: meta('保证金委托履行确认', 'success'), EXTERNAL_PAYMENT_COMPLETED: meta('委托付款已完成', 'success'), CREATED: meta('已创建'), UPDATED: meta('已修改'), SUBMITTED: meta('已提交', 'warning'),
    RETURNED: meta('已退回', 'danger'), FINANCE_PENDING: meta('待财务确认', 'warning'),
    FUNDS_CONFIRMED: meta('资金已确认', 'success'), INCOME_APPROVED: meta('收款已审核', 'success'),
    PAYMENT_REQUEST: meta('普通请款付款'), BRAND_PAYMENT: meta('品牌请款'), BID_BOND_PAYMENT: meta('投标保证金支付'),
    BID_COMMISSION_INCOME: meta('投标委托金收款'), BID_BOND_INCOME: meta('投标保证金收款'),
    BID_COST_RETURN: meta('投标成本退回'), BID_BOND_RETURN_ACTUAL: meta('保证金实际退回'),
    BID_SERVICE_FEE_ADVANCE: meta('提前收取服务费'),
    INCOME_REGISTRATION: meta('收款登记到账'), INCOME_AGENCY_CONFIRMED: meta('受托收款确认'),
    TENDER_SETTLEMENT_RECEIPT: meta('结算客户补款'), UNCLAIMED: meta('历史待认领（已停用）'), FINANCE_INVOICE: meta('发票确认'),
  },
  'finance.direction': {
    INCOME: meta('收款'), OUTFLOW: meta('付款'), NON_CASH: meta('非现金事实'),
  },
  'finance.obligationDirection': {
    INCOME: meta('应收'), OUTFLOW: meta('应付'),
  },
  'finance.counterpartyKind': {
    CUSTOMER: meta('品牌客户'), DEPARTMENT: meta('内部部门'), SUBJECT: meta('核算主体'),
  },
  'finance.bankTransaction': {
    TRACKED: meta('已逐笔登记', 'success'), NOT_APPLICABLE: meta('非现金事件'),
    LEGACY_UNVERIFIED: meta('历史未逐笔核验', 'warning'),
  },
  'finance.disposition': {
    EXEMPT_INCOME: meta('免收委托金'), NO_REFUND: meta('保证金不退回'), TRANSFER_PERFORMANCE: meta('转履约保证金'),
    DRAFT: meta('草稿'), PENDING_SUPERVISOR: meta('待主管审批', 'warning'), PENDING: meta('待财务审核', 'warning'), RETURNED: meta('退回补充', 'danger'),
    CONFIRMED: meta('财务已确认', 'success'), WITHDRAWN: meta('已撤回'), EXPIRED: meta('已失效'),
    DISPOSITION_DRAFT: meta('保存草稿'), DISPOSITION_SUBMIT: meta('提交财务审核'), DISPOSITION_RETURN: meta('财务退回'),
    DISPOSITION_APPROVE: meta('主管审批通过'), DISPOSITION_CONFIRM: meta('财务确认'), DISPOSITION_WITHDRAW: meta('撤回申请'),
    DISPOSITION_TRANSFER_DETAIL: meta('建立后续履约回收责任'),
  },
  'bid.case': {
    PENDING_REVIEW: meta('待主管验收', 'warning'), OPEN: meta('进行中', 'success'),
    CLOSED_UNWON: meta('未中标结束'), CLOSED_AWARDED: meta('中标移交结束', 'success'), STOPPED: meta('已停标', 'danger'),
  },
  'bid.caseAward': {
    UNRECORDED: meta('未开标', 'info'), AWARDED: meta('中标', 'success'),
    UNWON: meta('未中标', 'danger'), STOPPED: meta('已停标', 'warning'),
  },
  'bid.tenderTask': {
    PENDING: meta('待分配/待办理', 'warning'), IN_PROGRESS: meta('进行中', 'primary'), SUBMITTED: meta('待审核', 'warning'),
    COMPLETED: meta('已完成', 'success'), RETURNED: meta('退回补充', 'danger'), PAUSED: meta('已暂停'),
    CANCELLED: meta('已取消'), DELETED: meta('已删除'), NOT_APPLICABLE: meta('不适用'),
  },
  'bid.entrustment': {
    DRAFT: meta('草稿'), SUBMITTED: meta('待审核', 'warning'), RETURNED_FOR_SUPPLEMENT: meta('退回补充', 'danger'),
    ACCEPTED: meta('已接受', 'success'), REJECTED: meta('已驳回', 'danger'),
  },
  'bid.projectFiling': {
    PENDING: meta('待处理', 'warning'), RETURNED_FOR_SUPPLEMENT: meta('待补充', 'warning'), COMPLETED: meta('建档已完成', 'success'),
  },
  'bid.entrustmentFiling': {
    PENDING: meta('待项目库办理', 'warning'), RETURNED_FOR_SUPPLEMENT: meta('待补充资料', 'warning'), COMPLETED: meta('建档已完成', 'success'),
  },
  'bid.contractHandover': {
    HANDED_OVER: meta('已移交', 'success'), PENDING_HANDOVER: meta('待移交', 'warning'),
  },
  'bid.settlementSnapshot': {
    DRAFT: meta('经办人草稿'), SUBMITTED: meta('旧流程待生成结果', 'warning'), RETURNED: meta('经办人待修改', 'danger'),
    CONFIRMED: meta('结算结果已生成', 'success'), FINANCE_CONFIRMED: meta('财务已确认无收付', 'success'),
  },
  'bid.expenseClaim': {
    DRAFT: meta('草稿'), SUBMITTED: meta('等待实际支付', 'warning'), RETURNED: meta('退回修改', 'danger'),
    WITHDRAWN: meta('已撤销'), PAID: meta('财务确认已支付', 'success'),
  },
  'bid.deliverable': {
    CANCELLED: meta('已取消'), PENDING: meta('未开始'), IN_PROGRESS: meta('进行中', 'primary'),
    SUBMITTED: meta('已提交', 'warning'), RETURNED: meta('已退回', 'danger'), ACCEPTED: meta('已通过', 'success'),
    APPROVED: meta('已通过', 'success'), NOT_APPLICABLE: meta('不适用'),
  },
  'bid.approval': {
    PENDING: meta('待处理', 'warning'), IN_REVIEW: meta('审核中', 'primary'), APPROVED: meta('已通过', 'success'),
    REJECTED: meta('已驳回', 'danger'), RETURNED: meta('已退回', 'danger'), VOIDED: meta('已撤销'), COMPLETED: meta('已完成', 'success'),
  },
  'bid.deliverableReview': {
    PENDING: meta('待审核', 'warning'), CONFIRMED: meta('已确认', 'success'), RETURNED: meta('已退回', 'warning'),
  },
  'organization.person': {
    ACTIVE: meta('在职', 'success'), INACTIVE: meta('离职/停用'),
  },
  'bid.account': {
    ACTIVE: meta('启用', 'success'), ARCHIVED: meta('已归档'), INACTIVE: meta('已停用'),
  },
  'finance.accountDirectory': {
    ACTIVE: meta('启用', 'success'), ARCHIVED: meta('已归档'), INACTIVE: meta('已停用'),
  },
  'bid.taskTemplate': {
    DRAFT: meta('草稿'), PUBLISHED: meta('已发布', 'success'),
  },
  'bid.financeObligation': {
    OPEN: meta('待结清', 'warning'), SETTLED: meta('已结清', 'success'), DISPOSED: meta('已处置'), MERGED: meta('已并入其他往来'),
  },
  'brand.financeObligation': {
    OPEN: meta('待结清', 'warning'), SETTLED: meta('已结清', 'success'),
  },
  'bid.tenderFunds': {
    OPEN: meta('待结清', 'warning'), SETTLED: meta('已结清', 'success'), MERGED: meta('已核销（已合并）'),
    DISPOSED: meta('责任已处置'), ACCIDENTAL_DUPLICATE: meta('误建撤销'), CASH_SETTLED: meta('实际收付结清', 'success'),
    ZERO_NETTING: meta('零额对抵结清', 'success'), SETTLEMENT_CONFIRMED: meta('财务确认结算完成', 'success'),
    EXEMPT_INCOME: meta('免收'), NO_REFUND: meta('不退回'), TRANSFER_PERFORMANCE: meta('转履约保证金'),
    NOT_APPLICABLE: meta('不适用'), APPLICABLE: meta('适用'), UNDETERMINED: meta('待确认适用条件', 'warning'),
    PENDING: meta('待财务确认', 'warning'), CONFIRMED: meta('财务已确认', 'success'), EXPENSE_WITHDRAWN: meta('报销已撤销'),
  },
  'foundation.projectParticipantResolution': {
    RESOLVED: meta('已关联', 'success'), UNRESOLVED: meta('待补齐', 'warning'),
  },
  'foundation.projectParticipationMode': {
    MAIN: meta('任务主办方'), ASSIST: meta('任务协助方'), RELATED: meta('任务相关方'),
  },
  'documents.businessType': {
    TASK_DELIVERABLE: meta('任务成果', 'primary'),
    TENDER_CASE_AWARD_NOTICE: meta('中标通知书', 'primary'),
    FINANCE_INCOME_RECORD: meta('收款登记', 'info'),
    FINANCE_PAYMENT_REQUEST: meta('请款登记', 'info'),
  },
  'bid.financeParticipantResolution': {
    RESOLVED: meta('已关联稳定身份', 'success'), UNRESOLVED: meta('待补齐身份', 'warning'),
    MISSING_FINANCE_SUBJECT: meta('待绑定财务主体', 'warning'),
    INACTIVE_DIRECTORY_RECORD: meta('目录记录已失效', 'danger'),
  },
} as const satisfies Record<string, Record<string, StatusTagMeta>>

export type StatusDomain = keyof typeof statusCatalog

export function statusTagMeta(domain: StatusDomain, code: string | null | undefined, fallback = '状态待确认'): StatusTagMeta {
  if (!code) return meta(fallback)
  const entry = (statusCatalog[domain] as Record<string, StatusTagMeta>)[code]
  return entry ? { ...entry } : meta(fallback)
}

export function statusLabel(domain: StatusDomain, code: string | null | undefined, fallback = '状态待确认'): string {
  return statusTagMeta(domain, code, fallback).label
}

export function statusOptions(domain: StatusDomain, codes: readonly string[]): Array<{ value: string; label: string }> {
  return codes.map(value => ({ value, label: statusLabel(domain, value) }))
}

export function tenderTaskStatusTag(code: string | null | undefined, executorAssigned: boolean, deleted = false, applicability?: string): StatusTagMeta {
  if (deleted) return statusTagMeta('bid.tenderTask', 'DELETED')
  if (code !== 'CANCELLED' && applicability === 'NOT_APPLICABLE') return statusTagMeta('bid.tenderTask', 'NOT_APPLICABLE')
  if (code === 'PENDING') return meta(executorAssigned ? '待办理' : '待分配', 'warning')
  return statusTagMeta('bid.tenderTask', code)
}

/** 服务端执行角色决定资金等待节点的展示；不据此授予操作权限。 */
export function financeWorkflowDisplayStatus(status: string, executionRole?: string): string {
  return status === 'AWAITING_PAYMENT' && executionRole === 'DELEGATED_PAYMENT' ? 'AWAITING_EXTERNAL_PAYMENT' : status
}
