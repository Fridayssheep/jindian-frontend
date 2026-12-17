import { paymentRequestAccountComplete, paymentRequestLinesValid } from '../../../../shared/composable/finance/usePaymentRequestForm'
import { applyFinancePayeeDetails, financePayeeDisplayName } from '../../../../shared/mappings/financePayee'
import { canonicalFinanceSubject } from '../../../../shared/mappings/financeSubjects'
import type { bindBidFinanceCommands } from '../../services/financeWorkflowAdapter'

type DraftCommands = Pick<ReturnType<typeof bindBidFinanceCommands>, 'createInternalFinancePayment' | 'getInternalFinanceRecord' | 'updateInternalFinanceRecord'>
import type { PaymentRequestCreationContext } from '../../types/finance/PaymentRequestCreationTypes'

/** 创建或续存请款草稿；页面负责身份、字典就绪检查及成功后的缓存刷新。 */
export async function savePaymentRequestDraft(context: PaymentRequestCreationContext, commands: DraftCommands) {
  const { createInternalFinancePayment, getInternalFinanceRecord, updateInternalFinanceRecord } = commands
  const { form, task, taskId, departmentId, subject, hasFinanceSubcategories, departmentExpense,
    registrationRelationshipTask, mappingConfirmed, relationshipMappingCode, accounts,
    paymentAccountSubjectId, entrusted: entrustedChoice, draftId, buildRegistrationRelationships } = context
  if (taskId && !task) throw new Error('来源任务尚未加载，请稍后重试。')
  if (!form.financeCategory || (hasFinanceSubcategories && !form.financeSubcategory))
    throw new Error('请选择一级财务科目及适用的二级财务科目。')
  if (departmentExpense && (taskId || task || registrationRelationshipTask))
    throw new Error('部门日常费用不能关联投标任务。')
  if (departmentExpense && (form.financeCategory !== 'ADMIN_EXPENSE' || !['ADMIN_EXPENSE_01', 'ADMIN_EXPENSE_04'].includes(form.financeSubcategory)))
    throw new Error('部门日常费用仅支持工资或日常办公费用分类。')
  if (!financePayeeDisplayName(form) || !paymentRequestAccountComplete(form))
    throw new Error('请完整填写实际收款对象及收款账户信息。')
  const feeLines = departmentExpense
    ? form.feeLines.map(line => ({ remark: line.remark, amount: line.amount }))
    : form.feeLines.map(line => ({
      ...line,
      caseId: line.caseId || task?.caseId || undefined,
      taskId: line.taskId || task?.taskId || undefined,
      taskName: line.taskName || (task && task.taskId === line.taskId ? task.taskName || task.taskCode : line.taskName),
    }))
  if (!feeLines.length) throw new Error('请至少填写一条费用明细。')
  if (!paymentRequestLinesValid(feeLines) || !departmentExpense && feeLines.some(line => !('taskId' in line) || !line.taskId))
    throw new Error('请为每条费用明细选择财务二级任务并填写金额。')
  if (!departmentExpense && registrationRelationshipTask && typeof form.registrationEntrusted === 'boolean'
    && mappingConfirmed)
    form.registrationRelationships = buildRegistrationRelationships()
  const paymentAccountReferenceId = form.paymentAccountReferenceId.trim()
  const selectedPaymentAccount = accounts?.find((item) => item.accountReferenceId === paymentAccountReferenceId
    && item.subjectId === paymentAccountSubjectId)
  const entrusted = entrustedChoice
  const relationshipSelected = registrationRelationshipTask && typeof form.registrationEntrusted === 'boolean'
  const details: Record<string, unknown> = {
    paymentSchemaVersion: departmentExpense ? 3 : 4,
    applicationDate: form.applicationDate,
    ...(!departmentExpense ? { sourceTaskId: taskId || '' } : {}),
    // 候选尚未加载不代表取消选卡；后端按任务及付款主体核验稳定引用。
    ...(paymentAccountReferenceId ? { accountReferenceId: paymentAccountReferenceId } : {}),
    paymentSubjectId: selectedPaymentAccount?.subjectId || paymentAccountSubjectId,
    paymentAccountReferenceId,
    paymentAccountName: form.paymentAccountName,
    paymentMaskedAccountNumber: form.paymentBankCard,
    paymentBankName: form.paymentBankName,
    financeCategory: form.financeCategory,
    financeSubcategory: form.financeSubcategory,
    financeCategoryCode: form.financeCategory,
    financeSubcategoryCode: form.financeSubcategory,
    ...(!departmentExpense && typeof entrusted === 'boolean' ? { entrusted } : {}),
    ...(!departmentExpense && relationshipSelected ? {
      relationshipInputVersion: 3,
      relationshipMappingCode,
      registrationRelationships: form.registrationRelationships,
    } : {}),
    linkedTask: !departmentExpense,
    businessRemark: form.businessRemark,
    ...(form.payeeBankCity ? { payeeBankCity: form.payeeBankCity } : {}),
    receiptRemark: form.receiptRemark,
    feeLines,
  }
  if (departmentExpense) {
    for (const key of ['projectId', 'caseId', 'taskId', 'relationshipInputVersion', 'relationshipMappingCode', 'registrationRelationships', 'taskResponsibilityPlan', 'paymentPlan', 'paymentPlanPrepared', 'allocations'])
      delete details[key]
  }
  applyFinancePayeeDetails(details, form)
  const isBondPayment = registrationRelationshipTask && task
  const accounting = canonicalFinanceSubject(form.financeCategory, form.financeSubcategory)
  const command = {
    subjectId: subject.subjectId,
    subjectName: subject.subjectName,
    departmentId: departmentId || task?.departmentId || '',
    typeCode: isBondPayment ? 'BID_BOND' : 'PAYMENT_REQUEST',
    invoiceMode: form.invoiceMode,
    counterpartyName: financePayeeDisplayName(form),
    ...(!departmentExpense && isBondPayment ? { sourceType: 'BID_BOND_REQUIREMENT', sourceId: task.caseId, caseId: task.caseId, taskId: task.taskId } : {}),
    ...(!departmentExpense && !isBondPayment && task && accounting.primary === 'MAIN_COST' && accounting.secondary === 'MAIN_COST_11' ? { taskId: task.taskId, caseId: task.caseId } : {}),
    amount: form.amount,
    details,
  }
  if (draftId) {
    const existing = await getInternalFinanceRecord('PAYMENT', draftId)
    return updateInternalFinanceRecord('PAYMENT', existing.id, existing.version, command)
  }
  return createInternalFinancePayment(command)
}
