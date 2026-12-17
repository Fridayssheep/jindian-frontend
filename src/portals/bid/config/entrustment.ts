import type { Entrustment } from '../types'
import { tenderEntrustmentOptions as dictionaries } from '../../../shared/config/tenderEntrustmentOptions'
const u=(s:string)=>s
export { dictionaries }
export interface Field{key:keyof Entrustment;label:string;type?:'select'|'picker'|'display'|'date'|'money'|'boolean'|'area'|'region'|'project'|'textarea';options?:Array<string | { label: string; value: string; disabled?: boolean }>;span?:number;readonly?:boolean;placeholder?:string;pickerPlaceholder?:string}
export const customerFields:Field[]=[{key:'client',label:u('\u586b\u5199\u62a5\u5907\u5ba2\u6237\u540d\u79f0')},{key:'phone',label:u('\u62a5\u5907\u5ba2\u6237\u8054\u7cfb\u65b9\u5f0f')},{key:'businessContact',label:u('\u5546\u52a1\u5bf9\u63a5\u4eba\u5458')},{key:'department',label:u('\u6295\u6807\u90e8\u95e8'),readonly:true}]
export const projectFields:Field[]=[
 { key: 'projectName', label: '项目名称', placeholder: '请输入项目名称或关联已有项目', type: 'project', span: 3 },
 {key:'businessType',label:u('\u4e1a\u52a1\u5927\u7c7b'),type:'select',options:dictionaries.businessType},
 { key: 'entrustmentName', label: '委托名称', span: 4 },
 {key:'location',label:u('\u9879\u76ee\u6240\u5728\u5730'),type:'region',span:2},
 { key: 'registrationUrl', label: '报名网址', placeholder: '可填写网址、平台名称或报名说明', span: 2 },
 ...([{key:'registrationDeadline',label:u('\u62a5\u540d\u622a\u6b62\u65f6\u95f4')},{key:'questionDeadline',label:u('\u8d28\u7591\u622a\u6b62\u65f6\u95f4')},{key:'bondDeadline',label:u('\u4fdd\u8bc1\u91d1\u622a\u6b62\u65f6\u95f4')},{key:'openingDeadline',label:u('\u5f00\u6807\u622a\u6b62\u65f6\u95f4')}] as const).map(f=>({...f,type:'date' as const})),
 {key:'engineeringType',label:u('\u4e3b\u8981\u5de5\u7a0b\u7c7b\u578b'),type:'select',options:dictionaries.engineeringType,span:2},{key:'targetAmount',label:u('\u9879\u76ee\u6807\u7684\u989d\uff08\u4e07\u5143\uff09'),type:'money',span:2},
 {key:'bondType',label:u('\u4fdd\u8bc1\u91d1\u7c7b\u578b'),type:'select',options:dictionaries.bondType,span:2},{key:'bondAmount',label:u('\u4fdd\u8bc1\u91d1/\u4fdd\u51fd\u8d39\uff08\u5143\uff09'),type:'money',span:2},
 {key:'registrationFeeRequired',label:u('\u662f\u5426\u9700\u8981\u62a5\u540d\u8d39'),type:'boolean'},{key:'registrationFee',label:u('\u62a5\u540d\u8d39\uff08\u5143\uff09'),type:'money'},
 {key:'directorFree',label:u('\u662f\u5426\u8981\u6c42\u603b\u76d1\u65e0\u5728\u5efa\u5de5\u7a0b'),type:'boolean'},{key:'paymentMethod',label:u('\u652f\u4ed8\u5f62\u5f0f'),type:'select',options:dictionaries.paymentMethod}
]
export const bondAccountFields: Field[] = [
  { key: 'bondAccountCity', label: '所在城市' },
  { key: 'bondReceiptRemark', label: '回单备注', type: 'textarea', span: 4 },
]
export const ownerFields:Field[]=[{key:'ownerName',label:u('\u540d\u79f0\uff08\u4e1a\u4e3b\u5355\u4f4d\uff09')},{key:'ownerContact',label:u('\u8054\u7cfb\u4eba\uff08\u4e1a\u4e3b\u5355\u4f4d\uff09')},{key:'ownerPhone',label:u('\u8054\u7cfb\u65b9\u5f0f\uff08\u4e1a\u4e3b\u5355\u4f4d\uff09')}]
export const tenderAgentFields: Field[] = [
  { key: 'tenderAgentName', label: '名称', type: 'picker', pickerPlaceholder: '点击选择或填写代理机构' },
  { key: 'tenderAgentContact', label: '联系人', type: 'picker' },
  { key: 'tenderAgentPhone', label: '联系方式' },
]
export const agencyFields: Field[] = [
  { key: 'agencyFinanceSubjectId', label: '名称', type: 'picker', pickerPlaceholder: '点击选择承揽方' },
  { key: 'agencyContact', label: '联系人', type: 'picker' },
  { key: 'agencyPhone', label: '联系方式' },
]
export const allFields=[...customerFields,...projectFields,...ownerFields,...tenderAgentFields,...agencyFields]
export function entrustmentPartyLabel(role: string): string {
  return ({ OWNER: '业主单位', TENDER_AGENT: '代理机构', AGENT: '承揽方', CUSTOMER: '报备客户' } as Record<string, string>)[role] || '其他单位'
}
export function displayField(record:Entrustment,key:keyof Entrustment):string{const v=record[key];return v==null||v===''?'-':typeof v==='boolean'?(v?'\u662f':'\u5426'):Array.isArray(v)?v.join('\u3001'):String(v)}
