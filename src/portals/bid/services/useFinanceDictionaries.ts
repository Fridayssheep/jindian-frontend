import { dictionaryQueryOptions, referenceQueryKeys } from './referenceQueryPolicy'
import { internalAuthorizationKey } from './internalTenderQueries'
import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { hasInternalSession } from './identityaccess/sessionScope'
import { listFinanceDictionaries, listPaymentRequestCategories, type FinanceDictionaryItem } from './finance/directory'

export function useFinanceDictionaries(departmentScopeEnabled: Readonly<Ref<boolean>> = computed(() => false)) {
  const query = useQuery<FinanceDictionaryItem[], Error>({ queryKey: computed(() => referenceQueryKeys.financeDictionaries(internalAuthorizationKey())), queryFn: () => listFinanceDictionaries(), enabled: hasInternalSession, ...dictionaryQueryOptions })
  const paymentCategories = useQuery<FinanceDictionaryItem[], Error>({ queryKey: computed(() => referenceQueryKeys.paymentCategories(internalAuthorizationKey())), queryFn: () => listPaymentRequestCategories(), enabled: hasInternalSession, ...dictionaryQueryOptions })
  const departmentQuery = useQuery<FinanceDictionaryItem[], Error>({ queryKey: computed(() => [...referenceQueryKeys.financeDictionaries(internalAuthorizationKey()), 'DEPARTMENT']), queryFn: () => listFinanceDictionaries('DEPARTMENT'), enabled: computed(() => hasInternalSession.value && departmentScopeEnabled.value), ...dictionaryQueryOptions })
  const departmentPaymentCategories = useQuery<FinanceDictionaryItem[], Error>({ queryKey: computed(() => [...referenceQueryKeys.paymentCategories(internalAuthorizationKey()), 'DEPARTMENT']), queryFn: () => listPaymentRequestCategories('DEPARTMENT'), enabled: computed(() => hasInternalSession.value && departmentScopeEnabled.value), ...dictionaryQueryOptions })
  const items = computed<FinanceDictionaryItem[]>(() => query.data.value || [])
  function options(type: string, parent?: string) { return items.value.filter(i => i.type === type && i.status === 'ACTIVE' && !i.historical && (parent === undefined || i.parentCode === parent)) }
  function code(type: string, value: string, parent?: string) { return items.value.find(i => i.type === type && (i.code === value || i.legacyValue === value) && (parent === undefined || i.parentCode === parent))?.code || value }
  function label(type: string, value: string, snapshot?: unknown) { return String(snapshot || items.value.find(i => i.type === type && (i.code === value || i.legacyValue === value))?.name || value || '—') }
  function requireReady() { if(!query.data.value || query.error.value) throw new Error('财务字典未加载成功，请刷新后重试') }
  function requirePaymentCategoriesReady() { if(!paymentCategories.data.value || paymentCategories.error.value) throw new Error('请款财务科目配置未加载成功，请刷新后重试') }
  function departmentOptions(type: string, parent?: string) { return (departmentQuery.data.value || []).filter((i: FinanceDictionaryItem) => i.type === type && i.status === 'ACTIVE' && !i.historical && (parent === undefined || i.parentCode === parent)) }
  function departmentCode(type: string, value: string, parent?: string) { return (departmentQuery.data.value || []).find((i: FinanceDictionaryItem) => i.type === type && (i.code === value || i.legacyValue === value) && (parent === undefined || i.parentCode === parent))?.code || value }
  function requireDepartmentReady() { if (!departmentQuery.data.value || departmentQuery.error.value || !departmentPaymentCategories.data.value || departmentPaymentCategories.error.value) throw new Error('部门费用财务科目配置未加载成功，请刷新后重试') }
  return { query, paymentCategories, departmentQuery, departmentPaymentCategories, items, options, code, label, departmentOptions, departmentCode, requireReady, requirePaymentCategoriesReady, requireDepartmentReady }
}
