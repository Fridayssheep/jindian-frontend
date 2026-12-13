import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useLoginStore } from '../../stores/login'
import type { FinanceCommands, FinanceRegistrationOptions, FinanceWorkflowRecord } from '../../types/finance/FinanceWorkflowTypes'
import { useFinanceAuthorizationScope } from './registration/useFinanceAuthorizationScope'
import { useFinanceRegistrationQueries } from './registration/useFinanceRegistrationQueries'
import { useFinanceRegistrationCommands } from './registration/useFinanceRegistrationCommands'

/** 公共入口只组合授权范围、读取与办理，保持门户现有调用契约。 */
export function useFinanceRegistration<Row extends FinanceWorkflowRecord, Commands extends FinanceCommands>(
  kind: 'PAYMENT' | 'INCOME', options: FinanceRegistrationOptions<Row, Commands>,
) {
  const { authorizationKey, currentSubject } = storeToRefs(useLoginStore())
  const prefix = computed(() => ['internal', 'finance-workflows', options.adapter.cacheKey, authorizationKey.value, kind])
  const scope = useFinanceAuthorizationScope(authorizationKey)
  const { recordsQuery, recordQuery, readRecord } = useFinanceRegistrationQueries(options, prefix, scope)
  const { commands, mutation } = useFinanceRegistrationCommands(options, prefix, scope)
  return { kind, recordsQuery, recordQuery, commands, mutation, readRecord, authorizationKey, currentSubject, prefix }
}
