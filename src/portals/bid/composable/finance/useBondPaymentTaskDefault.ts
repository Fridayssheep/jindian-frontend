import { computed, ref, watch, type ComputedRef } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessageBox } from 'element-plus'
import { financePayeeMissingItems, financeUnitDirectoryAccountCategory, maskFinanceAccountNumber } from '../../../../shared/mappings/financePayee'
import { normalizeBankAccountNumber } from '../../../../shared/mappings/financeBankAccount'
import type { FinancePayeeSelectionFields } from '../../../../shared/types/finance/FinancePayee'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { getCaseWorkingDetails, saveCaseWorkingDetails, type CaseWorkingChanges, type CaseWorkingUpdate } from '../../services/task/caseWorkingDetails'

type DefaultAccount = NonNullable<CaseWorkingChanges['bondAccount']>
type Write = { caseId: string; scope: string; input: CaseWorkingUpdate }

export function useBondPaymentTaskDefault(caseId: ComputedRef<string>, form: FinancePayeeSelectionFields & {
  payeeBankCity?: string; receiptRemark?: string
}) {
  const client = useQueryClient()
  const checked = ref(false)
  const queryKey = computed(() => ['internal', 'tender', 'case-working-details', caseId.value, internalAuthorizationKey()])
  const details = useQuery({
    queryKey, queryFn: () => getCaseWorkingDetails(caseId.value),
    enabled: computed(() => Boolean(caseId.value)), retry: false,
  })
  const canSave = computed(() => Boolean(caseId.value && details.data.value?.allowedActions.includes('EDIT_WORKING_DETAILS')
    && !details.data.value.lockedFields?.bondAccount && form.payeeType === 'UNIT'))
  const candidate = computed<DefaultAccount | undefined>(() => {
    if (!canSave.value || financePayeeMissingItems(form).length) return
    const kind = financeUnitDirectoryAccountCategory(form.payeeCounterpartyCategory) ? form.payeeCounterpartyCategory : null
    if (form.payeeCounterpartyObjectId && !kind) return
    const reference = form.payeeAccountReferenceId || null
    const number = normalizeBankAccountNumber(form.payeeBankCard)
    if (reference ? !kind || !form.payeeCounterpartyObjectId : !/^\d{8,30}$/.test(number)) return
    return {
      partyKind: kind && form.payeeCounterpartyObjectId ? kind : null,
      partyId: form.payeeCounterpartyObjectId || null, accountReferenceId: reference,
      accountName: form.payeeAccountName.trim(), bankName: form.payeeBankName.trim(),
      ...(reference ? {} : { accountNumber: number }),
      city: form.payeeBankCity?.trim() || null, receiptRemark: form.receiptRemark?.trim() || null,
    }
  })
  watch([caseId, internalAuthorizationKey, canSave], () => { checked.value = false })
  const mutation = useMutation((write: Write) => saveCaseWorkingDetails(write.caseId, write.input), { retry: false })

  async function prepare(): Promise<Write | false | undefined> {
    if (!checked.value) return
    const bank = candidate.value
    const model = details.data.value
    if (!bank || !model || details.isError.value) throw new Error('请核对本笔完整的单位收款账户，或取消保存为任务默认值。')
    const previous = model.values.bondAccount
    const write: Write = {
      caseId: caseId.value, scope: internalAuthorizationKey(),
      input: { changes: { bondAccount: bank }, originalValues: { bondAccount: previous } },
    }
    if (previous) {
      const describe = (name: string | null, bankName: string | null, number: string | null, city: string | null, remark: string | null) =>
        [name, bankName, number, city, remark].filter(Boolean).join(' · ') || '未填写'
      const before = describe(previous.accountName, previous.bankName, previous.maskedAccountNumber, previous.city, previous.receiptRemark)
      const after = describe(bank.accountName, bank.bankName, maskFinanceAccountNumber(form.payeeBankCard), bank.city, bank.receiptRemark)
      try {
        await ElMessageBox.confirm(`原账户：${before}。新账户：${after}。确认用于当前一级任务的后续请款？`,
          '确认修改任务默认账户', { confirmButtonText: '确认修改', cancelButtonText: '返回核对', closeOnClickModal: false })
      } catch { return false }
    }
    if (write.caseId !== caseId.value || write.scope !== internalAuthorizationKey() || bank !== candidate.value || !checked.value)
      throw new Error('任务或账户已变化，请重新核对。')
    return write
  }

  async function persist(write: Write) {
    if (write.scope !== internalAuthorizationKey() || write.caseId !== caseId.value) throw new Error('办理范围已变化。')
    try {
      const result = await mutation.mutateAsync(write)
      if (write.scope === internalAuthorizationKey()) client.setQueryData(['internal', 'tender', 'case-working-details', write.caseId, write.scope], result)
      await client.invalidateQueries(['internal', 'tender', 'task-finance-relationships'])
    } catch (error) {
      await client.invalidateQueries(['internal', 'tender', 'case-working-details', write.caseId])
      throw error
    }
  }
  return { checked, canSave, candidate, prepare, persist }
}
