import { financeResponsibilityName, financeResponsibilityNames, financePartyName, financeCashPartyNames } from '../../../../shared/mappings/financePartyPresentation'
import { maskFinanceAccountNumber } from '../../../../shared/mappings/financePayee'
import { financeSubjectLabel } from '../../../../shared/mappings/financeSubjects'
import { isRetiredIncomeRecord } from '../../../../shared/mappings/financeRecordPresentation'
import { computed, type Ref } from 'vue'
import type * as apiTypesFinanceTypes from '../../services/finance/types'
import type * as apiTypesFinanceRegistrations from '../../services/finance/registrations'
import type * as apiTypesFinanceAudit from '../../services/finance/audit'
import type { BidIncomeAllocation } from '../../types/finance/IncomeRegistrationTypes'
import type { useFinanceDictionaries } from '../../services/useFinanceDictionaries'
import { financeWorkflowStatusLabel } from '../../services/financeWorkflowStatus'
import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus'
import type { FinanceRecordDetailSection, FinanceRecordDetailAttachment } from '../../../../shared/types/finance/FinanceRecordDetailTypes'
import { bidFinanceHistory } from './bidFinanceHistory'

function accountText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function accountLastFour(value: unknown): string {
  const masked = maskFinanceAccountNumber(value)
  return /^\*{4}\d{4}$/.test(masked) ? masked : ''
}

export function incomePayerAccountDisplay(row: apiTypesFinanceTypes.InternalFinanceWorkflow): string {
  const details = row.details
  const name = accountText(details?.remitterName)
  const number = accountLastFour(details?.remitterMaskedAccountNumber || details?.remitterBankCard)
  return [name, number].filter(Boolean).join(' · ') || '付款账户未记录'
}

export function incomePayeeAccountDisplay(row: apiTypesFinanceTypes.InternalFinanceWorkflow, includeBank = false): string {
  const details = row.details
  const name = accountText(row.accountName)
  const number = accountText(row.maskedAccountNumber)
  const account = name || number
    ? [name, row.bankName, number]
    : [details?.accountName, details?.bankName, details?.maskedAccountNumber]
  const [holder, bank, accountNumber] = account
  return [accountText(holder), includeBank ? accountText(bank) : '', accountLastFour(accountNumber)]
    .filter(Boolean).join(' · ') || '收款账户未记录'
}

/** 投标收款列表和详情展示适配；不拥有读取、写入或表单生命周期。 */
export function useBidIncomeRecordPresentation(options: {
  record: Readonly<Ref<apiTypesFinanceTypes.InternalFinanceWorkflow | undefined>>
  types: Readonly<Ref<Record<string, string>>>
  departmentName: Readonly<Ref<string>>
  attachments: Readonly<Ref<apiTypesFinanceRegistrations.IncomeReceiptAttachment[] | undefined>>
  history: Readonly<Ref<apiTypesFinanceAudit.FinanceWorkflowAudit[] | undefined>>
  dictionaries: ReturnType<typeof useFinanceDictionaries>
  lines: (row: apiTypesFinanceTypes.InternalFinanceWorkflow) => BidIncomeAllocation[]
  secondaryTaskName: (id: string | undefined, name?: string) => string
}) {
  const { record, types, departmentName, attachments, history, dictionaries, lines, secondaryTaskName } = options
  function incomeTypeGroup(r:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    const code=r.typeCode||'';const label=types.value[code]||''
    if(isRetiredIncomeRecord(r))return 'UNCLAIMED'
    if(code==='OTHER_INCOME')return 'OTHER_INCOME'
    if(!label||label===code)return 'UNCONFIRMED'
    if(code==='BID_COST_RETURN'||label.includes('成本'))return 'BID_COST'
    if(code==='BID_BOND_RETURN'||label.includes('保证金'))return 'BID_BOND'
    if(code==='BID_COMMISSION_INCOME'||label.includes('委托'))return 'BID_COMMISSION'
    if(code==='TENDER_SETTLEMENT_RECEIPT'||label.includes('结算'))return 'TENDER_SETTLEMENT'
    return 'UNCONFIRMED'
  }
  function incomeTypeLabel(r:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    if(incomeTypeGroup(r)==='UNCLAIMED')return '历史待认领（已停用）'
    if(r.typeCode==='OTHER_INCOME')return '普通收款'
    const label=types.value[r.typeCode]
    return label&&label!==r.typeCode?label:r.typeCode?'业务类型无法识别':'业务类型未记录'
  }
  function incomeRecordNumber(r:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    const number=r.details?.receiptNumber ?? r.details?.applicationNumber
    if(typeof number==='string'&&number.trim())return number.trim()
    return r.status==='DRAFT'?'未提交草稿':'编号待补充'
  }
  function incomeCaseDisplay(r:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    const snapshot=typeof r.details.caseNameSnapshot==='string'?r.details.caseNameSnapshot.trim():''
    const names=[...new Set([snapshot,...lines(r).map(line=>line.caseName?.trim()||'')].filter(Boolean))]
    return names.length?names.join('、'):lines(r).length||r.caseId?'一级任务名称待补充':'未关联一级投标任务'
  }
  function incomeProjectDisplay(r:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    const snapshot=typeof r.details.projectNameSnapshot==='string'?r.details.projectNameSnapshot.trim():''
    const names=[...new Set([snapshot,...lines(r).map(line=>line.projectName?.trim()||'')].filter(Boolean))]
    return names.length?names.join('、'):r.projectId?'项目名称待补充':'未关联项目'
  }
  function incomeRemitterDisplay(r:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    const remitter=r.details.remitterName
    return typeof remitter==='string'&&remitter.trim()?remitter.trim():'未提供'
  }
  function incomeCounterpartyDisplay(row:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    return financeResponsibilityName(row.partyDisplay)
  }
  function incomeStatusLabel(value:string):string{return financeWorkflowStatusLabel('INCOME',value)}
  function incomeAmount(value:unknown):string{return Number(value||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}
  function detailValue(value:unknown,fallback='—'):string{
    if(typeof value==='string')return value.trim()||fallback
    if(typeof value==='number'||typeof value==='boolean')return String(value)
    return fallback
  }
  function incomeApplicantDisplay(row:apiTypesFinanceTypes.InternalFinanceWorkflow):string{
    const name=row.applicantName?.trim()
    if(name)return name
    return row.applicantAccountExists?'姓名未记录':'申请人信息缺失'
  }
  function detailDictionaryValue(type:string,value:unknown,fallback:string):string{
    const code=typeof value==='string'?value.trim():''
    if(!code)return '—'
    const label=dictionaries.label(type,code)
    if(label!==code)return label
    return /[\u3400-\u9fff]/.test(code)?code:fallback
  }
  const incomeDetailSections=computed<FinanceRecordDetailSection[]>(()=>{
    const row=record.value
    if(!row)return []
    const details=row.details||{}
    const allocationLines=lines(row)
    const external=row.sourceType==='BOND_REFUND_NOTICE'||details.relationshipCashEventCreation==='EXTERNAL_LEDGER_ONLY'
    const cashParties=row.partyDisplay?.cashParties||[]
    const singleCashParty=cashParties.length===1?cashParties[0]:undefined
    const receivedAmount=external?'外部到账凭证（不记本方银行到账）':row.actualAmount==null?'尚未确认':`¥${incomeAmount(row.actualAmount)}`
    const principalAmount=details.principalAmount==null
      ?row.requestedAmount==null?'—':`¥${incomeAmount(Number(row.requestedAmount)-Number(details.interestAmount||0))}`
      :`¥${incomeAmount(details.principalAmount)}`
    const sections:FinanceRecordDetailSection[]=[
      {
        title:'登记信息',
        fields:[
          {label:'一级财务科目',value:financeSubjectLabel(details,'PRIMARY',dictionaries.items.value)},
          {label:'二级财务科目',value:financeSubjectLabel(details,'SECONDARY',dictionaries.items.value)},
          {label:'收款业务类型',value:incomeTypeLabel(row)},
          {label:'申请日期',value:detailValue(details.applicationDate,row.occurredAt?new Date(row.occurredAt).toLocaleDateString('zh-CN'):'—')},
          {label:'申请人员',value:incomeApplicantDisplay(row)},
          {label:'所属部门',value:departmentName.value},
          {label:'办理主体',value:detailValue(row.subjectName)},

          {label:'一级投标任务',value:incomeCaseDisplay(row)},
          ...(row.sourceType==='BOND_REFUND_NOTICE'&&row.taskId&&!allocationLines.length
            ?[{label:'关联二级任务',value:secondaryTaskName(row.taskId,detailValue(details.taskNameSnapshot,'保证金回收'))}]:[]),
          {label:'项目名称',value:incomeProjectDisplay(row)},
        ],
      },
      {
        title:external?'外部到账凭证':'收款与账户信息',
        fields:[
          {label:'登记金额',value:`¥${incomeAmount(row.requestedAmount)}`},
          {label:external?'办理方式':'实际到账金额',value:receivedAmount},
          {label:'本金',value:principalAmount},
          {label:'利息',value:`¥${incomeAmount(details.interestAmount)}`},
          {label:'往来方',value:incomeCounterpartyDisplay(row)},
          ...(row.partyDisplay?.responsibilityPartyMode==='MULTIPLE'?[{label:'往来方明细',value:financeResponsibilityNames(row.partyDisplay),wide:true}]:[]),
          ...(singleCashParty?[{label:singleCashParty.stage==='ACTUAL'?'已确认付款方':'计划付款方',value:financePartyName(singleCashParty.party)}]:[]),
          ...(cashParties.length>1?[{label:'逐笔付款方',value:financeCashPartyNames(row.partyDisplay),wide:true}]:[]),
          {label:'付款账户',value:incomePayerAccountDisplay(row)},
          ...(details.remitterBankCity ? [{label:'汇款账户所在城市',value:detailValue(details.remitterBankCity)}] : []),
          ...(details.remitterBankName ? [{label:'汇款账户开户银行',value:detailValue(details.remitterBankName)}] : []),
          ...(details.receiptRemark ? [{label:'回单备注',value:detailValue(details.receiptRemark),wide:true}] : []),
          {label:'收款账户',value:incomePayeeAccountDisplay(row,true)},
          {label:'是否分账',value:typeof details.split==='boolean'?details.split?'是':'否':'未记录'},
          {label:row.typeCode==='BID_BOND_RETURN'?'是否委托（继承原保证金任务）':'是否委托',value:entrustmentStatusLabel(details.entrusted)},
          {label:row.typeCode==='BID_BOND_RETURN'?'委托方（原支付）':'历史委托方',value:detailValue(details.principalSubjectName)},
          {label:row.typeCode==='BID_BOND_RETURN'?'受托方（原支付）':'历史受托方',value:detailValue(details.agentSubjectName)},
          {label:'收款说明',value:detailValue(details.remark,'未填写'),wide:true},
        ],
      },
    ]
    if(allocationLines.length)sections.push({
      title:'关联任务与分账',
      columns:[
        {key:'caseName',label:'一级任务',minWidth:160},
        {key:'taskName',label:'二级任务',minWidth:160},
        {key:'projectName',label:'项目名称',minWidth:150},
        {key:'responsibleName',label:'一级任务负责人',minWidth:130},
        {key:'amount',label:'收款金额（元）',minWidth:130,align:'right' as const},
        {key:'interestAmount',label:'利息（元）',minWidth:110,align:'right' as const},
        {key:'obligationAmount',label:'应收总额（元）',minWidth:130,align:'right' as const},
      ],
      rows:allocationLines.map((line,index)=>({
        key:line.lineId||line.taskId||String(index),
        caseName:line.caseName||line.caseCode||'未关联一级任务',
        taskName:secondaryTaskName(line.taskId,line.taskName)||'未关联二级任务',
        projectName:line.projectName||'—',
        responsibleName:line.responsibleName||'—',
        amount:line.amount==null?'—':incomeAmount(line.amount),
        interestAmount:line.interestAmount==null?'—':incomeAmount(line.interestAmount),
        obligationAmount:line.obligationAmount==null?'—':incomeAmount(line.obligationAmount),
      })),
    })
    return sections
  })
  const incomeDetailAttachments=computed<FinanceRecordDetailAttachment[]>(()=>attachments.value?.map((item:apiTypesFinanceRegistrations.IncomeReceiptAttachment)=>({...item,filename:item.originalFilename,category:'银行回单'}))||[])
  const incomeDetailEvents = computed(() => bidFinanceHistory('INCOME', history.value,
    code => detailDictionaryValue('FIN_INCOME_TYPE', code, '业务类型未记录／无法识别')))

  return {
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
  }
}
