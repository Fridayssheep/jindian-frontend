import { normalizeBankAccountNumber } from '../../../shared/mappings/financeBankAccount'
import type { CostItem, Entrustment } from '../types'
import type { InternalIdentity } from './identityaccess/sessionScope'
import { isSystemAdministrator } from './authorization'
import type { InternalTenderDictionaryItem, InternalTenderEntrustmentDetails, InternalTenderEntrustmentDraft, InternalTenderEntrustmentRow } from './tender/entrustments'

export type TenderDictionarySet = Record<string, InternalTenderDictionaryItem[]>

/** FINANCE inherits the ordinary BID staff entry and request duties only inside a BID department. */
export function isBidStaffGrant(grant: InternalIdentity['grants'][number]): boolean {
  return grant.departmentType === 'BID' && Boolean(grant.departmentId)
    && (grant.roleCode === 'BID_STAFF' || grant.roleCode === 'BID_SUPERVISOR' || grant.roleCode === 'FINANCE')
}

const UI_TO_API_DICTIONARY: Record<string, string> = {
  businessType: 'BUSINESS_CATEGORY',
  engineeringType: 'ENGINEERING_TYPE',
  bondType: 'BOND_TYPE',
  paymentMethod: 'PAYMENT_METHOD',
  qualification: 'QUALIFICATION',
  level: 'QUALIFICATION_LEVEL',
  scope: 'COST_SCOPE',
  definition: 'COST_DEFINITION',
}
export const BOND_EXEMPTION = { code: 'NO_BOND', label: '免收' } as const
export const HISTORICAL_BOND_TYPE_NAMES: Record<string, string> = {
  GUARANTEE: '保函',
  PERFORMANCE_BOND: '履约保证金',
  PERFORMANCE_GUARANTEE_FEE: '履约保函费',
  OTHER_FEE: '其他费用',
}

export function dictionaryNames(items: InternalTenderDictionaryItem[] | undefined): string[] {
  return (items || []).map(item => item.itemName)
}

function dictionaryCode(items: InternalTenderDictionaryItem[] | undefined, name: string, allowHistoricalBondType = false): string {
  const item = items?.find(candidate => candidate.itemName === name || candidate.itemCode === name)
  if (!item && allowHistoricalBondType && HISTORICAL_BOND_TYPE_NAMES[name]) return name
  if (!item) throw new Error(`“${name}”不在后端当前有效字典中，请刷新字典后重新选择。`)
  return item.itemCode
}

/** 字典编码 → 中文名称；字典未覆盖的历史编码回退显示原编码，避免丢失快照值。 */
export function dictionaryName(items: InternalTenderDictionaryItem[] | undefined, code: unknown): string {
  if (typeof code !== 'string' || !code) return ''
  return items?.find(candidate => candidate.itemCode === code)?.itemName || code
}

export function backendOptions(set: TenderDictionarySet, uiName: string): string[] {
  return dictionaryNames(set[UI_TO_API_DICTIONARY[uiName]])
}

export function sessionDepartment(identity: InternalIdentity | null): string {
  const departments = [...new Set((identity?.grants || [])
    .filter(grant => isBidStaffGrant(grant) && grant.departmentId)
    .map(grant => grant.departmentId as string))]
  if (departments.length !== 1) throw new Error('当前后端会话没有唯一的投标员工归属部门，不能创建或保存委托。')
  return departments[0]!
}

export function hasTenderRole(identity: InternalIdentity | null, roleCode: 'BID_STAFF' | 'BID_SUPERVISOR'): boolean {
  if (isSystemAdministrator(identity)) return true
  return !!identity && identity.grants.some(grant => roleCode === 'BID_STAFF'
    ? isBidStaffGrant(grant)
    : grant.roleCode === 'BID_SUPERVISOR' && grant.departmentType === 'BID' && Boolean(grant.departmentId))
}

export function instant(value: string | null | undefined): string | null {
  if (value == null || value === '') return null
  if (typeof value !== 'string') throw new Error('截止时间格式无法识别。')
  const parsed = new Date(value.replace(' ', 'T'))
  if (Number.isNaN(parsed.getTime()) || localDateTime(parsed.toISOString()) !== value.replace('T', ' ')) throw new Error('截止时间格式无法识别。')
  return parsed.toISOString()
}

function optionalAmount(value: number | null | undefined, label: string): number | null {
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`${label}必须为非负金额。`)
  return value
}

export function hasCostEstimateInput(row: CostItem): boolean {
  return Boolean(row.scope || row.definition || row.amount != null)
}

export function localDateTime(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function toInternalTenderDetails(
  form: Entrustment, identity: InternalIdentity | null, dictionaries: TenderDictionarySet, dateToInstant = instant,
): InternalTenderEntrustmentDetails {
  const departmentId = form.department.trim()
  if (!departmentId || !identity) throw new Error('请选择有效的投标部门后再保存。')
  if (form.registrationFeeRequired !== null && typeof form.registrationFeeRequired !== 'boolean') throw new Error('报名费选项值无效，已停止保存。')
  if (form.directorFree !== null && typeof form.directorFree !== 'boolean') throw new Error('总监在建工程选项值无效，已停止保存。')
  const bondExempt = form.bondType === BOND_EXEMPTION.code
  const bondAccountReferenceId = form.bondAccountPartyId && form.bondAccountPartyKind ? form.bondAccountReferenceId || null : null
  const bondAccountNumber = bondExempt || bondAccountReferenceId ? null : normalizeBankAccountNumber(form.bondBankNumber || '') || null
  if (bondAccountNumber && !/^\d{8,30}$/.test(bondAccountNumber)) {
    throw new Error('保证金 / 保函费银行账号必须为8至30位数字。')
  }
  const details: InternalTenderEntrustmentDetails = {
    departmentId,
    reportingCustomerName: form.client.trim(),
    reportingCustomerContact: form.phone,
    businessContact: (form.businessContact || '').trim() || null,
    businessCategoryCode: form.businessType ? dictionaryCode(dictionaries.BUSINESS_CATEGORY, form.businessType) : null,
    projectLocation: form.location.trim(),
    registrationUrl: form.registrationUrl.trim(),
    registrationDeadline: dateToInstant(form.registrationDeadline),
    questionDeadline: dateToInstant(form.questionDeadline),
    bondDeadline: bondExempt ? null : dateToInstant(form.bondDeadline),
    openingDeadline: dateToInstant(form.openingDeadline),
    engineeringTypeCode: form.engineeringType ? dictionaryCode(dictionaries.ENGINEERING_TYPE, form.engineeringType) : null,
    projectAmount: optionalAmount(form.targetAmount, '项目标的额'),
    bondTypeCode: bondExempt ? BOND_EXEMPTION.code : form.bondType ? dictionaryCode(dictionaries.BOND_TYPE, form.bondType, true) : null,
    bondAccount: bondExempt ? null : {
      ...(form.bondAccountPartyId && form.bondAccountPartyKind ? {
        partyId: form.bondAccountPartyId, partyKind: form.bondAccountPartyKind,
        accountReferenceId: bondAccountReferenceId,
      } : {}),
      accountName: form.bondAccountName?.trim() || null,
      city: form.bondAccountCity?.trim() || null,
      bankName: form.bondBankName?.trim() || null,
      accountNumber: bondAccountNumber,
      receiptRemark: form.bondReceiptRemark?.trim() || null,
    },
    bondAmount: bondExempt ? null : optionalAmount(form.bondAmount, '保证金金额'),
    registrationFeeRequired: form.registrationFeeRequired,
    registrationFee: optionalAmount(form.registrationFee, '报名费'),
    supervisorNoActiveProjectRequired: form.directorFree,
    paymentMethodCode: form.paymentMethod ? dictionaryCode(dictionaries.PAYMENT_METHOD, form.paymentMethod) : null,
    counterparties: [
      { role: 'CUSTOMER', partyName: form.client.trim(), contactName: form.clientContactName?.trim() || null, contactDetail: form.phone, customerId: form.clientCustomerId ?? null, contactId: form.clientContactId ?? null, financeSubjectId: null },
      // 业主和招标代理机构都使用业主目录身份和委托快照。
      { role: 'OWNER', partyName: form.ownerName.trim(), contactName: form.ownerContact.trim(), contactDetail: form.ownerPhone, customerId: form.ownerCustomerId || null, contactId: form.ownerContactId || null, financeSubjectId: null },
      { role: 'TENDER_AGENT', partyName: form.tenderAgentName.trim(), contactName: form.tenderAgentContact.trim(), contactDetail: form.tenderAgentPhone, customerId: form.tenderAgentOwnerId || null, contactId: form.tenderAgentContactId || null, financeSubjectId: null },
      { role: 'AGENT', partyName: form.agencyName.trim(), contactName: form.agencyContact.trim(), contactDetail: form.agencyPhone, customerId: form.agencyFinanceSubjectId ? null : form.agencyCustomerId ?? null, contactId: form.agencyContactId ?? null, financeSubjectId: form.agencyFinanceSubjectId ?? null },
    ].filter(row => row.role === 'CUSTOMER'
      ? Boolean(row.customerId)
      : Boolean(row.partyName || row.contactName || row.contactDetail.trim() || row.customerId || row.financeSubjectId)),
    qualifications: form.qualifications.filter(row => row.name || row.level).map(row => ({
      qualificationCode: row.name ? dictionaryCode(dictionaries.QUALIFICATION, row.name) : null,
      qualificationName: row.name || null,
      qualificationLevelCode: row.level ? dictionaryCode(dictionaries.QUALIFICATION_LEVEL, row.level) : null,
    })),
    costEstimates: form.costs.filter(hasCostEstimateInput).map(row => ({
      engineeringScopeCode: row.scope ? dictionaryCode(dictionaries.COST_SCOPE, row.scope) : null,
      costDefinitionCode: row.definition ? dictionaryCode(dictionaries.COST_DEFINITION, row.definition) : null,
      amount: optionalAmount(row.amount, '工程造价金额'),
      amountUnit: 'CNY_WAN',
    })),
  }
  return details
}

function requireDraftDetails(value: unknown): InternalTenderEntrustmentDetails {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('后端未返回当前委托草稿详情，已停止编辑；请刷新重试或联系管理员检查接口。')
  const details = value as Record<string, unknown>
  const requiredFields = [
    'departmentId', 'reportingCustomerName', 'reportingCustomerContact', 'businessContact', 'businessCategoryCode',
    'projectLocation', 'registrationUrl', 'registrationDeadline', 'questionDeadline', 'bondDeadline', 'openingDeadline',
    'engineeringTypeCode', 'projectAmount', 'bondTypeCode', 'bondAmount', 'registrationFeeRequired', 'registrationFee',
    'supervisorNoActiveProjectRequired',
    'paymentMethodCode', 'counterparties', 'qualifications', 'costEstimates',
  ]
  const missing = requiredFields.filter(field => !Object.prototype.hasOwnProperty.call(details, field))
  if (missing.length) throw new Error(`后端草稿详情缺少字段：${missing.join('、')}；已停止编辑。`)
  for (const field of ['counterparties', 'qualifications', 'costEstimates']) {
    if (!Array.isArray(details[field])) throw new Error(`后端草稿字段“${field}”格式无效，已停止编辑。`)
  }
  const stringFields = ['departmentId']
  if (stringFields.some(field => typeof details[field] !== 'string')) throw new Error('后端草稿详情包含格式无效的必需字段，已停止编辑。')
  const nullableStringFields = ['reportingCustomerName', 'reportingCustomerContact', 'projectLocation', 'registrationUrl', 'businessContact', 'businessCategoryCode', 'registrationDeadline', 'questionDeadline', 'bondDeadline', 'openingDeadline', 'engineeringTypeCode', 'bondTypeCode', 'paymentMethodCode']
  if (nullableStringFields.some(field => details[field] !== null && typeof details[field] !== 'string')) throw new Error('后端草稿详情包含格式无效的文本字段，已停止编辑。')
  const nullableNumberFields = ['projectAmount', 'bondAmount', 'registrationFee']
  if (nullableNumberFields.some(field => details[field] !== null && typeof details[field] !== 'number')) throw new Error('后端草稿详情包含格式无效的金额字段，已停止编辑。')
  const nullableBooleanFields = ['registrationFeeRequired', 'supervisorNoActiveProjectRequired']
  if (nullableBooleanFields.some(field => details[field] !== null && typeof details[field] !== 'boolean')) throw new Error('后端草稿详情包含格式无效的选项字段，已停止编辑。')
  const arrays = details as { counterparties: unknown[]; qualifications: unknown[]; costEstimates: unknown[] }
  const validObject = (item: unknown, fields: string[]) => !!item && typeof item === 'object' && fields.every(field => typeof (item as Record<string, unknown>)[field] === 'string')
  const validNullableStrings = (item: unknown, fields: string[]) => !!item && typeof item === 'object' && fields.every(field => {
    const value = (item as Record<string, unknown>)[field]
    return value === null || typeof value === 'string'
  })
  const validCounterparty = (item: unknown) => {
    if (!validObject(item, ['role', 'partyName'])) return false
    const counterparty = item as Record<string, unknown>
    return ['contactName', 'contactDetail'].every(field => counterparty[field] === null || typeof counterparty[field] === 'string')
  }
  if (!arrays.counterparties.every(validCounterparty)) throw new Error('后端草稿往来单位明细字段无效，已停止编辑。')
  if (!arrays.qualifications.every(item => validNullableStrings(item, ['qualificationCode', 'qualificationName', 'qualificationLevelCode']))) throw new Error('后端草稿资质明细字段无效，已停止编辑。')
  if (!arrays.costEstimates.every(item => validNullableStrings(item, ['engineeringScopeCode', 'costDefinitionCode']) && validObject(item, ['amountUnit']) && ((item as Record<string, unknown>).amount === null || typeof (item as Record<string, unknown>).amount === 'number'))) throw new Error('后端草稿造价明细字段无效，已停止编辑。')
  return value as InternalTenderEntrustmentDetails
}

export function generatedEntrustmentName(projectName: string, location: string, customerName: string): string {
  const project = projectName.trim()
  const customer = customerName.trim()
  const customerRegion = customer.match(/^([^-－]+)[-－]\s*\S/u)?.[1]?.trim() ?? ''
  const region = customerRegion || location.split(/[/／]/u).map(part => part.trim()).filter(Boolean).pop() || ''
  const projectPart = !project && customerRegion ? '' : [region, project].filter(Boolean).join('-')
  const title = [projectPart, customer].filter(Boolean).join('/')
  return title ? '投标委托：' + title : '投标委托'
}

export function savedManualEntrustmentName(row: InternalTenderEntrustmentRow): string {
  const name = row.declaredProjectName ?? ''
  // 命名方式为空的是旧记录，当时的自动格式为项目名称加“投标委托”。
  const isManual = row.manualEntrustmentName ?? (name !== (row.projectNameSnapshot ?? '').trim() + '投标委托')
  return isManual ? name : ''
}

export function fromInternalTenderDraft(row: InternalTenderEntrustmentRow, draft: InternalTenderEntrustmentDraft, dictionaries: TenderDictionarySet): Entrustment {
  if (!Number.isInteger(draft.version) || draft.version < 0) throw new Error('后端草稿版本无效，已停止编辑。')
  if (!['DRAFT', 'RETURNED_FOR_SUPPLEMENT'].includes(draft.status)) throw new Error('当前委托状态不可编辑，已停止编辑。')
  const saved = requireDraftDetails(draft.details)
  const parties = saved.counterparties
  const owner = parties.find(party => party.role === 'OWNER')
  const tenderAgent = parties.find(party => party.role === 'TENDER_AGENT')
  const agent = parties.find(party => party.role === 'AGENT')
  const customer = parties.find(party => party.role === 'CUSTOMER')
  const qualifications = saved.qualifications.map(item => ({
    name: item.qualificationName || dictionaryName(dictionaries.QUALIFICATION, item.qualificationCode),
    level: dictionaryName(dictionaries.QUALIFICATION_LEVEL, item.qualificationLevelCode),
  }))
  const costs = saved.costEstimates.map(item => ({
    scope: dictionaryName(dictionaries.COST_SCOPE, item.engineeringScopeCode),
    definition: dictionaryName(dictionaries.COST_DEFINITION, item.costDefinitionCode),
    amount: item.amount,
  }))
  const status: Entrustment['status'] = draft.status === 'RETURNED_FOR_SUPPLEMENT' ? '退回补充' : '草稿'
  return {
    id: row.id, code: row.code, status, version: draft.version,
    client: saved.reportingCustomerName || '',
    clientCustomerId: customer?.customerId, clientContactId: customer?.contactId,
    clientContactName: customer?.contactName || '',
    phone: saved.reportingCustomerContact || '',
    businessContact: saved.businessContact || '',
    department: saved.departmentId,
    entrustmentName: savedManualEntrustmentName(row),
    projectName: row.projectNameSnapshot ?? '',
    projectId: row.projectId ?? '',
    businessType: dictionaryName(dictionaries.BUSINESS_CATEGORY, saved.businessCategoryCode),
    location: saved.projectLocation || '', registrationUrl: saved.registrationUrl || '',
    registrationDeadline: localDateTime(saved.registrationDeadline), questionDeadline: localDateTime(saved.questionDeadline),
    bondDeadline: localDateTime(saved.bondDeadline), openingDeadline: localDateTime(saved.openingDeadline),
    engineeringType: dictionaryName(dictionaries.ENGINEERING_TYPE, saved.engineeringTypeCode),
    targetAmount: saved.projectAmount,
    bondType: saved.bondTypeCode === BOND_EXEMPTION.code ? BOND_EXEMPTION.code : dictionaryName(dictionaries.BOND_TYPE, saved.bondTypeCode),
    bondAmount: saved.bondAmount,
    bondAccountPartyKind: saved.bondAccount?.partyKind || undefined,
    // 已填费用类型的草稿按保存值回显，空主体也保留。尚未填报时允许首次预选。
    bondAccountPartyId: saved.bondAccount?.partyId || (saved.bondTypeCode || saved.bondAccount ? '' : undefined),
    bondAccountReferenceId: saved.bondAccount?.accountReferenceId || '',
    bondAccountName: saved.bondAccount?.accountName || '',
    bondAccountCity: saved.bondAccount?.city || '',
    bondBankName: saved.bondAccount?.bankName || '',
    bondBankNumber: normalizeBankAccountNumber(saved.bondAccount?.accountNumber || ''),
    bondReceiptRemark: saved.bondAccount?.receiptRemark || '',
    registrationFeeRequired: saved.registrationFeeRequired,
    registrationFee: saved.registrationFee,
    directorFree: saved.supervisorNoActiveProjectRequired,
    ownerName: owner?.partyName || '', ownerContact: owner?.contactName || '', ownerPhone: owner?.contactDetail || '',
    tenderAgentName: tenderAgent?.partyName || '', tenderAgentContact: tenderAgent?.contactName || '', tenderAgentPhone: tenderAgent?.contactDetail || '',
    tenderAgentOwnerId: tenderAgent?.customerId, tenderAgentContactId: tenderAgent?.contactId,
    ownerCustomerId: owner?.customerId, ownerContactId: owner?.contactId, agencyCustomerId: agent?.customerId, agencyContactId: agent?.contactId, agencyFinanceSubjectId: agent?.financeSubjectId,
    agencyName: agent?.partyName || '', agencyContact: agent?.contactName || '', agencyPhone: agent?.contactDetail || '',
    paymentMethod: dictionaryName(dictionaries.PAYMENT_METHOD, saved.paymentMethodCode),
    qualifications: qualifications.length ? qualifications : [{ name: '', level: '' }],
    costs: costs.length ? costs : [{ scope: '', definition: '', amount: null }],
    attachments: [], submitter: row.createdByAccountId || '', source: '内部代填',
    createdAt: row.createdAt, updatedAt: row.updatedAt, history: [], filingStatus: '未判定', tenderId: '',
  }
}

export function apiDictionaryTypes(): string[] { return [...new Set(Object.values(UI_TO_API_DICTIONARY))] }
