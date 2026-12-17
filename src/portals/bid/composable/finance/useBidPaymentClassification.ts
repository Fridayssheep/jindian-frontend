import { canonicalFinanceSubject } from '../../../../shared/mappings/financeSubjects'
import { computed, watch, type Ref } from 'vue'
import type { FinanceDictionaryItem } from '../../services/finance/directory'
import type { InternalFinanceWorkflow } from '../../services/finance/types'
import type { useFinanceDictionaries } from '../../services/useFinanceDictionaries'
import type { getFinanceTaskClassificationPolicy } from '../../../../shared/mappings/FinanceRelationshipMapping'

/** 投标请款分类选项与历史值保护；不创建新查询，不反向筛选任务。 */
export function useBidPaymentClassification(options: {
  dictionaries: ReturnType<typeof useFinanceDictionaries>
  departmentExpense: Readonly<Ref<boolean>>
  editable: Readonly<Ref<boolean>>
  form: { financeCategory: string; financeSubcategory: string }
  record: Readonly<Ref<InternalFinanceWorkflow | undefined>>
  taskClassificationPolicy: Readonly<Ref<ReturnType<typeof getFinanceTaskClassificationPolicy>>>
}) {
  const { dictionaries, departmentExpense, editable, form, record, taskClassificationPolicy } = options
  watch([taskClassificationPolicy, record, dictionaries.items, editable] as const, ([classification, , , canEdit]) => {
    if (!canEdit || departmentExpense.value) return
    const policy = classification?.accountingSubjectPolicy
    const pair = policy?.control === 'FIXED_BY_TASK' && policy.choices[0]
      ? policy.choices[0] : canonicalFinanceSubject(form.financeCategory, form.financeSubcategory)
    form.financeCategory = pair.primary; form.financeSubcategory = pair.secondary
  }, { immediate: true, flush: 'post' })
  const financeCategories = computed(() => {
    let options = (departmentExpense.value
      ? dictionaries.departmentPaymentCategories.data.value || []
      : dictionaries.paymentCategories.data.value || []).filter((i: FinanceDictionaryItem) => i.status === 'ACTIVE' && !i.historical).map((i: FinanceDictionaryItem) => ({ value: i.code, label: i.name, disabled: false }))
    const mappedCategory = taskClassificationPolicy.value?.primaryCategory
    if (!departmentExpense.value && mappedCategory?.allowedCodes?.length) {
      for (const code of mappedCategory.allowedCodes) if (!options.some((item: { value: string }) => item.value === code))
        options.push({ value: code, label: dictionaries.label('FIN_PAYMENT_CATEGORY', code, '科目名称待确认'), disabled: false })
      const allowed = new Set(mappedCategory.allowedCodes)
      options = options.filter((item: { value: string }) => allowed.has(item.value))
    }
    if (!departmentExpense.value && record.value && form.financeCategory && !options.some((i: { value: string; label: string; disabled: boolean }) => i.value === form.financeCategory)) {
      const historical = dictionaries.items.value.find((i: FinanceDictionaryItem) => i.type === 'FIN_PAYMENT_CATEGORY' && (i.code === form.financeCategory || i.legacyValue === form.financeCategory))
      // Keep the option value equal to the hydrated form value. Dictionary data can
      // arrive after the request record, and changing to the canonical code here
      // would make a legacy label-backed value appear unselected in the form.
      options.push({ value: form.financeCategory, label: `${historical?.name || form.financeCategory}（历史记录保留）`, disabled: true })
    }
    const locked = !departmentExpense.value && mappedCategory?.control === 'FIXED_BY_TASK' ? mappedCategory.code || '' : ''
    return locked ? options.filter((item: { value: string }) => item.value === locked) : options
  })
  const financeSubcategories = computed(() => {
    const parent = departmentExpense.value
      ? dictionaries.departmentCode('FIN_PAYMENT_CATEGORY', form.financeCategory)
      : dictionaries.code('FIN_PAYMENT_CATEGORY', form.financeCategory)
    const mappedSubcategory = taskClassificationPolicy.value?.secondaryCategory
    if (!departmentExpense.value && mappedSubcategory?.control === 'FIXED_BY_TASK' && mappedSubcategory.code) {
      const item = dictionaries.options('FIN_PAYMENT_SUBCATEGORY', parent).find((i: FinanceDictionaryItem) => i.code === mappedSubcategory.code)
      return [{ value: mappedSubcategory.code, label: item?.name || dictionaries.label('FIN_PAYMENT_SUBCATEGORY', mappedSubcategory.code, '科目名称待确认'), disabled: false }]
    }
    if (!departmentExpense.value && mappedSubcategory?.control === 'FIXED_BY_PRIMARY_CATEGORY') {
      const code = mappedSubcategory.codeByPrimaryCategory?.[form.financeCategory]
      if (!code) return []
      const item = dictionaries.options('FIN_PAYMENT_SUBCATEGORY', parent).find((i: FinanceDictionaryItem) => i.code === code)
      return [{ value: code, label: item?.name || dictionaries.label('FIN_PAYMENT_SUBCATEGORY', code, code), disabled: false }]
    }
    const currentCategory = financeCategories.value.find((i: { value: string; label: string; disabled: boolean }) => i.value === form.financeCategory)
    if (currentCategory?.disabled) {
      const historical = dictionaries.items.value.find((i: FinanceDictionaryItem) => i.type === 'FIN_PAYMENT_SUBCATEGORY' && (i.code === form.financeSubcategory || i.legacyValue === form.financeSubcategory) && i.parentCode === parent)
      return form.financeSubcategory ? [{ value: form.financeSubcategory, label: `${historical?.name || form.financeSubcategory}（历史记录保留）`, disabled: true }] : []
    }
    const excluded = new Set(mappedSubcategory?.excludedCodes || [])
    const available = departmentExpense.value
      ? dictionaries.departmentOptions('FIN_PAYMENT_SUBCATEGORY', parent)
      : dictionaries.options('FIN_PAYMENT_SUBCATEGORY', parent)
    const choices = taskClassificationPolicy.value?.accountingSubjectPolicy?.choices
    return available.filter((item: FinanceDictionaryItem) =>
      !excluded.has(item.code)
      && (item.code !== 'CURRENT_ACCOUNT_01' || choices?.some(pair => pair.primary === parent && pair.secondary === item.code))
      && (!choices?.length || choices.some(pair => pair.primary === parent && (pair.secondary === '*' || pair.secondary === item.code))),
    ).map((item: FinanceDictionaryItem) => ({ value: item.code, label: item.name, disabled: false }))
  })
  // 回填按一级、二级顺序赋值；同步处理一级变化，避免延迟 watcher 清掉随后回填的二级。
  watch(()=>form.financeCategory,(category,previous)=>{
    if(category===previous)return
    if (departmentExpense.value) {
      form.financeSubcategory = ''
      return
    }
    const persistedCategory = record.value
      ? (departmentExpense.value ? dictionaries.departmentCode('FIN_PAYMENT_CATEGORY', String(record.value.details?.financeCategoryCode || record.value.details?.financeCategory || '')) : dictionaries.code('FIN_PAYMENT_CATEGORY', String(record.value.details?.financeCategoryCode || record.value.details?.financeCategory || '')))
      : ''
    const persistedChild = String(record.value?.details?.financeSubcategoryCode || record.value?.details?.financeSubcategory || '')
    if (record.value && (category === persistedCategory || category === canonicalFinanceSubject(persistedCategory, persistedChild).primary)) return
    const policy=taskClassificationPolicy.value?.secondaryCategory
    if(policy?.control==='FIXED_BY_TASK')return
    if(policy?.control==='FIXED_BY_PRIMARY_CATEGORY'){
      form.financeSubcategory=policy.codeByPrimaryCategory?.[category]||''
      return
    }
    form.financeSubcategory=''
  }, { flush: 'sync' })
  return { financeCategories, financeSubcategories }
}
