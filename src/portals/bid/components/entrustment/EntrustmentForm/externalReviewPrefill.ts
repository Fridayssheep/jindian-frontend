import { emptyEntrustment } from '../../../services/entrustmentDefaults'
import { BOND_EXEMPTION, type TenderDictionarySet } from '../../../services/internalEntrustmentMapping'
import type { InternalTenderEntrustmentRow } from '../../../services/tender/entrustments'
import type { ExternalEntrustmentSubmission } from '../../../services/tender/externalEntrustments'
import type { Entrustment } from '../../../types'

function uniqueMatch<T>(items: T[], name: string | null | undefined, getName: (item: T) => string) {
  const value = name?.trim()
  if (!value) return undefined
  const matches = items.filter(item => getName(item).trim() === value)
  return matches.length === 1 ? matches[0] : undefined
}

const yesNo = (value?: string | null) => value === '是' ? true : value === '否' ? false : null
const amount = (value?: string | null) => value?.trim() && Number.isFinite(Number(value)) ? Number(value) : null
const dateInput = (value?: string | null) => value?.replace('T', ' ').slice(0, 16) ?? ''

export function beijingEntrustmentInstant(value?: string | null): string | null {
  if (!value) return null
  const local = value.replace(' ', 'T')
  const date = new Date(`${local}:00+08:00`)
  if (!Number.isFinite(date.getTime()) || new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 16) !== local) {
    throw new Error('请核对招标时间。')
  }
  return date.toISOString()
}

type Party = { id: string; name: string; status: string }
export function prefillExternalReview(
  row: InternalTenderEntrustmentRow,
  submission: ExternalEntrustmentSubmission,
  dictionaries: TenderDictionarySet,
  customers: Party[],
  brands: Party[],
): Entrustment {
  const template = submission.template
  const fields = template?.fields ?? {}
  const dictionary = (type: string, name?: string | null) =>
    uniqueMatch(dictionaries[type] || [], name, item => item.itemName)?.itemName || ''
  const customer = uniqueMatch(customers.filter(item => item.status === 'ACTIVE'), submission.customerUnitName, item => item.name)
  const brand = uniqueMatch(brands.filter(item => item.status === 'ACTIVE'), fields.contractorName, item => item.name)
  const projectId = row.allowedActions?.includes('REVIEW_ACCEPT_EXISTING_PROJECT') ? submission.projectId : null
  const bondType = fields.bondType === '免保证金' ? BOND_EXEMPTION.code : dictionary('BOND_TYPE', fields.bondType)
  return {
    ...emptyEntrustment(),
    id: row.id,
    code: row.code,
    version: row.version,
    department: row.departmentId || '',
    client: customer?.name || submission.customerUnitName || '',
    clientCustomerId: customer?.id,
    businessContact: fields.businessContact || '',
    entrustmentName: fields.entrustmentName?.trim() || '',
    projectId: projectId || '',
    projectName: submission.projectNameSnapshot || submission.declaredProjectName || '',
    businessType: dictionary('BUSINESS_CATEGORY', fields.businessCategory),
    engineeringType: dictionary('ENGINEERING_TYPE', fields.engineeringType),
    location: submission.projectLocation || '',
    registrationUrl: submission.registrationUrl || '',
    registrationDeadline: dateInput(submission.registrationDeadline),
    questionDeadline: dateInput(fields.questionDeadline),
    bondDeadline: dateInput(fields.bondDeadline),
    openingDeadline: dateInput(submission.openingDeadline),
    targetAmount: submission.projectAmount,
    bondType,
    bondAmount: amount(fields.bondAmount),
    bondAccountPartyId: '',
    bondAccountName: fields.bondAccountName || '',
    bondBankName: fields.bondBankName || '',
    bondAccountCity: fields.bondAccountCity || '',
    bondReceiptRemark: fields.bondReceiptRemark || '',
    registrationFeeRequired: yesNo(fields.registrationFeeRequired),
    registrationFee: yesNo(fields.registrationFeeRequired) ? amount(fields.registrationFee) : null,
    directorFree: yesNo(fields.directorFree),
    paymentMethod: dictionary('PAYMENT_METHOD', fields.paymentMethod),
    ownerName: submission.ownerUnitName || '',
    ownerContact: fields.ownerContact || '',
    ownerPhone: fields.ownerPhone || '',
    tenderAgentName: fields.agencyName || '',
    tenderAgentContact: fields.agencyContact || '',
    tenderAgentPhone: fields.agencyPhone || '',
    agencyName: brand?.name || fields.contractorName || '',
    agencyFinanceSubjectId: brand?.id,
    agencyContact: fields.contractorContact || '',
    agencyPhone: fields.contractorPhone || '',
    qualifications: template?.qualifications.length ? template.qualifications.map(item => ({
      name: dictionary('QUALIFICATION', item.name), level: dictionary('QUALIFICATION_LEVEL', item.level),
    })) : [{ name: '', level: '' }],
    costs: template?.costEstimates.length ? template.costEstimates.map(item => ({
      scope: dictionary('COST_SCOPE', item.scope), definition: dictionary('COST_DEFINITION', item.definition), amount: amount(item.amount),
    })) : [{ scope: '', definition: '', amount: null }],
  }
}
