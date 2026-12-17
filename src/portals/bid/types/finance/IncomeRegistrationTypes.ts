export type BidIncomeAllocation = { lineId?:string; caseId: string; caseCode: string; caseName: string; projectName: string; responsibleName: string; amount: number|null; interestAmount: number|null; obligationId?:string; taskId?:string; taskName?:string; obligationAmount?:number|null; intent?:string;taskType?:string;requiredTask?:boolean }
export type BidIncomeArrivalType = 'BID_TASK' | 'DEPARTMENT'

export function isBidIncomeArrivalType(value: unknown): value is BidIncomeArrivalType {
  return value === 'BID_TASK' || value === 'DEPARTMENT'
}

/** 历史快照独立校验，不能被编辑表单的默认值覆盖。 */
export function bidIncomeArrivalIssue(details: Record<string, unknown>, typeCode: string): string {
  if(typeCode==='UNCLAIMED'||details.arrivalType==='UNCLAIMED')return '历史待认领业务已停用，本单仅可查看。'
  if (!Object.prototype.hasOwnProperty.call(details, 'arrivalType')) return ''
  if (!isBidIncomeArrivalType(details.arrivalType)) return '此收款登记的到款类型不适用于投标收款，请先核查历史单据。'
  if (typeCode === 'BID_BOND_RETURN' && details.arrivalType !== 'BID_TASK') {
    return '此收款登记的到款类型与收款业务不一致，请先核查历史单据。'
  }
  if (typeof details.linkedTask === 'boolean' && details.arrivalType !== (details.linkedTask ? 'BID_TASK' : 'DEPARTMENT')) {
    return '此收款登记的到款类型与任务关联方式不一致，请先核查历史单据。'
  }
  return ''
}

export interface BidIncomeForm {
  subjectId: string; departmentId: string; typeCode: string
  linkedTask: boolean; split: boolean; entrusted: boolean | null
  remitterName: string; accountReferenceId: string; accountName: string; maskedAccountNumber: string; bankName: string
  remitterBankCity: string; remitterBankName: string; receiptRemark: string
  remitterBankCard: string; remitterAccountReferenceId: string; remitterAccountVersion: number | null; remitterCustomerId: string
  amount: number | null; interestAmount: number | null; remark: string; allocations: BidIncomeAllocation[]
}
