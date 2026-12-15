import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { useLoginStore } from '../../../shared/stores/login'
import { getOperationsTask, listOperationsTasks, type OperationsTask, type OperationsTaskPage } from './operationsApi'

export const operationsKeys = {
  all: (scope: string) => ['operations', 'internal', scope] as const,
  list: (scope: string, keyword: string, page: number) => [...operationsKeys.all(scope), 'tasks', keyword, page] as const,
  detail: (scope: string, id: string) => [...operationsKeys.all(scope), 'task', id] as const,
  participants: (scope: string, id: string) => [...operationsKeys.all(scope), 'participants', id] as const,
  finance: (scope: string, id: string) => [...operationsKeys.all(scope), 'finance', id] as const,
  payment: (scope: string, id: string) => [...operationsKeys.all(scope), 'payment', id] as const,
  attachments: (scope: string, id: string) => [...operationsKeys.all(scope), 'attachments', id] as const,
}
export const operationsQueryOptions = { staleTime: 15_000, cacheTime: 300_000, retry: false } as const
export function useOperationsTasks(keyword: Ref<string>, page: Ref<number>) {
  const login = useLoginStore()
  return useQuery<OperationsTaskPage, Error>({ queryKey: computed(() => operationsKeys.list(login.authorizationKey, keyword.value, page.value)),
    queryFn: () => listOperationsTasks(keyword.value, page.value), enabled: computed(() => login.authenticated), ...operationsQueryOptions })
}
export function useOperationsTask(id: Ref<string>) {
  const login = useLoginStore()
  return useQuery<OperationsTask, Error>({ queryKey: computed(() => operationsKeys.detail(login.authorizationKey, id.value)),
    queryFn: () => getOperationsTask(id.value), enabled: computed(() => login.authenticated && Boolean(id.value)), ...operationsQueryOptions })
}
