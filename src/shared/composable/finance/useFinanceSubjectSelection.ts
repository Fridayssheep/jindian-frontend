import { canonicalFinanceSubject, financeSubjectIsLeaf } from '../../mappings/financeSubjects'
import { computed, reactive, type Ref } from 'vue'
import type { FinanceSubjectDictionaryItem, FinanceSubjectSelection } from '../../types/finance/FinanceSubjects'

/** 科目与业务来源分别保存；这里只处理现有财务字典的父子关系。 */
export function useFinanceSubjectSelection(dictionaries: Readonly<Ref<readonly FinanceSubjectDictionaryItem[]>>, resourceIssue: Readonly<Ref<string>>) {
  const selection = reactive<FinanceSubjectSelection>({ primaryCode: '', secondaryCode: '', primaryName: '', secondaryName: '' })
  const matches = (type: string, value: string) => dictionaries.value.find(item => item.type === type && (item.code === value || item.legacyValue === value || item.name === value))
  const primary = computed(() => matches('FIN_PAYMENT_CATEGORY', selection.primaryCode))
  const secondary = computed(() => matches('FIN_PAYMENT_SUBCATEGORY', selection.secondaryCode))
  const active = (item: FinanceSubjectDictionaryItem | undefined) => item?.status === 'ACTIVE' && !item.historical
  const errors = computed<Record<string, string>>(() => {
    const result: Record<string, string> = {}
    if (resourceIssue.value) result.financeCategory = resourceIssue.value
    else if (!selection.primaryCode) result.financeCategory = '请选择一级财务科目'
    else if (!active(primary.value)) result.financeCategory = '所选一级财务科目已不可选用，请重新选择'
    if (!selection.secondaryCode && (primary.value?.secondaryRequired ?? !financeSubjectIsLeaf(primary.value?.code || selection.primaryCode))) result.financeSubcategory = '请选择二级财务科目'
    else if (selection.secondaryCode && (!active(secondary.value) || secondary.value?.parentCode !== primary.value?.code)) result.financeSubcategory = '请选择属于当前一级财务科目的有效二级财务科目'
    return result
  })
  function reset(details: Record<string, unknown> = {}) {
    selection.primaryCode = String(details.financeCategoryCode || details.financeCategory || '')
    selection.secondaryCode = String(details.financeSubcategoryCode || details.financeSubcategory || '')
    selection.primaryName = String(details.financeCategoryName || details.financeCategoryLabel || details.financeCategory || '')
    selection.secondaryName = String(details.financeSubcategoryName || details.financeSubcategoryLabel || details.financeSubcategory || '')
  }
  function normalizeEditable() {
    const pair = canonicalFinanceSubject(primary.value?.code || selection.primaryCode, secondary.value?.code || selection.secondaryCode)
    selection.primaryCode = pair.primary; selection.secondaryCode = pair.secondary
  }
  function details(): Record<string, unknown> {
    const primaryCode = primary.value?.code || selection.primaryCode
    const secondaryCode = secondary.value?.code || selection.secondaryCode
    return {
      financeSubjectSchemaVersion: 1,
      financeCategoryCode: primaryCode, financeSubcategoryCode: secondaryCode,
      financeCategory: primary.value?.name || selection.primaryName, financeSubcategory: secondary.value?.name || selection.secondaryName,
      financeCategoryName: primary.value?.name || selection.primaryName, financeSubcategoryName: secondary.value?.name || selection.secondaryName,
    }
  }
  const incomeTaskRequired = computed(() => (secondary.value || primary.value)?.incomeTaskRequired === true)
  const unlinkedIncomeAllowed = computed(() => !Object.keys(errors.value).length && secondary.value?.unlinkedIncomeAllowed === true)
  return { selection, errors, reset, details, normalizeEditable, incomeTaskRequired, unlinkedIncomeAllowed }
}
