import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { withCallableQueryActions } from '../../../query/withCallableQueryActions'
import type { FinanceCommands, FinanceRegistrationOptions, FinanceWorkflowRecord } from '../../../types/finance/FinanceWorkflowTypes'
import type { FinanceAuthorizationScope } from './useFinanceAuthorizationScope'

/** 共享列表和详情由查询观察者取消，显式读取同时遵循发起页面的生命周期。 */
export function useFinanceRegistrationQueries<Row extends FinanceWorkflowRecord, Commands extends FinanceCommands>(
  options: FinanceRegistrationOptions<Row, Commands>, prefix: Readonly<Ref<string[]>>, scope: FinanceAuthorizationScope,
) {
  const enabled = computed(() => Boolean(scope.authorizationKey.value) && options.enabled.value)
  const recordsQuery = withCallableQueryActions(useQuery<Row[], Error, Row[], string[]>({
    queryKey: computed(() => [...prefix.value, 'records']),
    queryFn: ({ queryKey: [, , , authorization], signal }) =>
      scope.readInAuthorizationScope(authorization, () => options.adapter.list(signal)),
    enabled: computed(() => enabled.value && (options.listEnabled?.value ?? true)), retry: false,
  }))
  const recordQuery = withCallableQueryActions(useQuery<Row, Error, Row, string[]>({
    queryKey: computed(() => [...prefix.value, 'record', options.recordId.value]),
    queryFn: ({ queryKey: [, , , authorization, , , id], signal }) =>
      scope.readInAuthorizationScope(authorization, () => options.adapter.get(id, signal)),
    enabled: computed(() => enabled.value && Boolean(options.recordId.value)), retry: false,
  }))
  const readRecord = (id: string) => scope.inScope(() => options.adapter.get(id))
  return { recordsQuery, recordQuery, readRecord }
}
