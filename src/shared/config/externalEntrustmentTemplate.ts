import { tenderEntrustmentOptions } from './tenderEntrustmentOptions'

export interface ExternalTemplateField {
  key: string
  label: string
  customerLabel?: string
  hideOnCustomerForm?: boolean
  kind?: 'date' | 'money'
  options?: readonly string[]
  required?: boolean
  when?: 'bond' | 'registrationFee'
  maxLength?: number
}

export const externalTemplateSections: readonly {
  id: string
  title: string
  customerTitle?: string
  fields: readonly ExternalTemplateField[]
}[] = [
  { id: 'customer', title: '客户及联系人', fields: [
    { key: 'businessContact', label: '商务对接人员' },
  ] },
  { id: 'project', title: '项目信息', fields: [
    { key: 'entrustmentName', label: '委托名称', hideOnCustomerForm: true },
    { key: 'businessCategory', label: '业务大类', options: tenderEntrustmentOptions.businessType },
    { key: 'engineeringType', label: '主要工程类型', options: tenderEntrustmentOptions.engineeringType },
  ] },
  { id: 'tender', title: '招标信息', fields: [
    { key: 'questionDeadline', label: '质疑截止时间', kind: 'date' },
    { key: 'directorFree', label: '是否要求总监无在建工程', options: ['是', '否'] },
  ] },
  { id: 'charges', title: '报名费及保证金', fields: [
    { key: 'registrationFeeRequired', label: '是否需要报名费', options: ['是', '否'] },
    { key: 'registrationFee', label: '报名费（元）', kind: 'money', when: 'registrationFee' },
    { key: 'bondType', label: '保证金类型', options: ['免保证金', ...tenderEntrustmentOptions.bondType] },
    { key: 'bondAmount', label: '保证金／保函费（元）', kind: 'money', when: 'bond' },
    { key: 'bondDeadline', label: '保证金截止时间', kind: 'date' },
    { key: 'paymentMethod', label: '支付形式', options: [...tenderEntrustmentOptions.paymentMethod, '不适用', '其他'] },
  ] },
  { id: 'bank', title: '保证金／保函费账户', fields: [
    { key: 'bondPayee', label: '实际收款主体' },
    { key: 'bondAccountName', label: '账户名称' },
    { key: 'bondBankName', label: '开户银行' },
    { key: 'bondBankNumber', label: '银行账号' },
    { key: 'bondAccountCity', label: '开户行所在城市' },
    { key: 'bondReceiptRemark', label: '回单备注', maxLength: 500 },
  ] },
  { id: 'owner', title: '业主单位', fields: [
    { key: 'ownerContact', label: '业主联系人' },
    { key: 'ownerPhone', label: '业主联系方式' },
  ] },
  { id: 'agency', title: '招标代理机构', fields: [
    { key: 'agencyName', label: '代理机构名称' },
    { key: 'agencyContact', label: '代理机构联系人' },
    { key: 'agencyPhone', label: '代理机构联系方式' },
  ] },
  { id: 'contractor', title: '承揽方', customerTitle: '参标单位', fields: [
    { key: 'contractorName', label: '承揽方名称', customerLabel: '参标单位名称' },
    { key: 'contractorContact', label: '承揽方联系人', customerLabel: '参标单位联系人' },
    { key: 'contractorPhone', label: '承揽方联系方式', customerLabel: '参标单位联系方式' },
  ] },
]

export interface ExternalEntrustmentTemplate {
  fields: Record<string, string>
  qualifications: Array<{ name?: string | null; level?: string | null }>
  costEstimates: Array<{ scope?: string | null; definition?: string | null; amount?: string | null }>
}
