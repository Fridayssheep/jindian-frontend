import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import type { SystemLedgerDictionaryItem } from '../../../../shared/types/finance/SystemLedger'
import { readBrandLedgerDictionaries } from './systemLedger'
/** 查询结果仍归品牌 Vue Query；共享视图仅消费最小字典契约。 */
export function useSystemLedgerDictionaries(enabled: Readonly<Ref<boolean>>, authorizationKey: Readonly<Ref<string>>) {
  const query = useQuery({ queryKey: computed(() => ['brand', 'finance', 'ledger-dictionaries', authorizationKey.value]), queryFn: readBrandLedgerDictionaries, enabled, retry: false, staleTime: 30000 })
  const dictionaries = computed<SystemLedgerDictionaryItem[]>(() => query.data.value?.dictionaries || [])
  const paymentCategories = { ...query, data: computed(() => query.data.value?.paymentRequestCategories) }
  return { query, paymentCategories,
    options: (type: string, parent?: string) => dictionaries.value.filter(item => item.type === type && item.status === 'ACTIVE' && !item.historical && (parent === undefined || item.parentCode === parent)),
    label: (type: string, code: string) => dictionaries.value.find(item => item.type === type && item.code === code)?.name || '分类资料不可用',
  }
}
