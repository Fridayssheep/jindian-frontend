import type { ExternalEntrustmentInput } from '../../services/externalEntrustment'
import { externalTemplateSections } from '../../shared/config/externalEntrustmentTemplate'
import { tenderEntrustmentOptions } from '../../shared/config/tenderEntrustmentOptions'

export type TemplateValues = Record<string, string>

export function customerSections(details: TemplateValues) {
  const hasBond = tenderEntrustmentOptions.bondType.includes(details.bondType ?? '')
  return externalTemplateSections
    .filter(section => section.id !== 'bank' || hasBond)
    .map(section => ({
      id: section.id,
      title: section.customerTitle ?? section.title,
      fields: section.fields
        .filter(field => !field.hideOnCustomerForm
          && (field.when !== 'bond' || hasBond)
          && (field.when !== 'registrationFee' || details.registrationFeeRequired === '是'))
        .map(field => ({ ...field, label: field.customerLabel ?? field.label })),
    }))
}

export function createDraft() {
  return {
    reporterName: '', reporterPhone: '', ownerUnitName: '', declaredProjectName: '',
    projectAmount: '', registrationUrl: '', registrationDeadline: '', openingDeadline: '',
    details: {} as TemplateValues,
    qualifications: [{ id: 1, name: '', level: '' }],
    costs: [{ id: 2, scope: '', definition: '', amount: '' }],
  }
}

type Validation = { input: ExternalEntrustmentInput } | { error: string }
const money = /^\d{1,12}(?:\.\d{1,4})?$/
const moneyError = '须为非负数，最多 12 位整数和 4 位小数。'

export function buildEntrustmentInput(form: ReturnType<typeof createDraft>, projectLocation: string): Validation {
  const reporterName = form.reporterName.trim()
  const reporterPhone = form.reporterPhone.trim().replace(/（/g, '(').replace(/）/g, ')')
  if (!reporterName) return { error: '请填写报备人姓名。' }
  if (!/^\+?[\d ()-]+$/.test(reporterPhone) || !/^\d{7,15}$/.test(reporterPhone.replace(/\D/g, ''))) {
    return { error: '请输入有效的报备客户联系方式（7 至 15 位数字）。' }
  }
  if (!form.declaredProjectName.trim()) return { error: '请填写项目名称。' }
  const projectAmount = form.projectAmount.trim()
  if (projectAmount && !money.test(projectAmount)) return { error: '项目标的额' + moneyError }

  // 只提交客户当前看得见的模板字段，保留项目和单位原文供主管核对。
  const fields: TemplateValues = {}
  for (const section of customerSections(form.details)) {
    for (const field of section.fields) {
      const value = form.details[field.key]
      if (!value?.trim()) continue
      if (field.kind === 'money' && !money.test(value.trim())) return { error: field.label + moneyError }
      fields[field.key] = value
    }
  }
  const qualifications = form.qualifications
    .map(({ name, level }) => ({ name: name.trim(), level: level.trim() }))
    .filter(row => row.name || row.level)
  const costEstimates = form.costs
    .map(({ scope, definition, amount }) => ({ scope: scope.trim(), definition: definition.trim(), amount: amount.trim() }))
    .filter(row => row.scope || row.definition || row.amount)
  if (costEstimates.some(row => row.amount && !money.test(row.amount))) return { error: '工程造价金额' + moneyError }

  const input: ExternalEntrustmentInput = {
    reporterName,
    reporterPhone,
    projectInputMode: 'DECLARED_NEW',
    declaredProjectName: form.declaredProjectName,
  }
  if (form.ownerUnitName.trim()) input.ownerUnitName = form.ownerUnitName
  if (projectLocation) input.projectLocation = projectLocation
  if (projectAmount) input.projectAmount = projectAmount
  if (form.registrationUrl.trim()) input.registrationUrl = form.registrationUrl
  if (form.registrationDeadline) input.registrationDeadline = form.registrationDeadline
  if (form.openingDeadline) input.openingDeadline = form.openingDeadline
  if (Object.keys(fields).length || qualifications.length || costEstimates.length) {
    input.template = { fields, qualifications, costEstimates }
  }
  return { input }
}
