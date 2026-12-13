import { computed, onBeforeUnmount, unref, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { useLoginStore } from '../../stores/login'
import { withCallableQueryActions } from '../../query/withCallableQueryActions'
import type { FinanceCommands, FinanceWorkflowRecord } from '../../types/finance/FinanceWorkflowTypes'

export interface SettlementAdapter<Basis, Snapshot extends FinanceWorkflowRecord, Commands extends FinanceCommands> {
  cacheKey: string
  basis(taskId: string): Promise<Basis>
  current(taskId: string): Promise<Snapshot | null>
  history(id: string): Promise<Snapshot[]>
  commands: Commands
  actionFor(name: keyof Commands, args: unknown[]): { id: string; action: string; version?: number } | null
  invalidate?: readonly (readonly unknown[])[]
}

/** 结款只编排依据、计算快照和获准动作；责任、现金、未结余额仍由服务端各自核算。 */
export function useSettlement<Basis, Snapshot extends FinanceWorkflowRecord, Commands extends FinanceCommands>(options: {
  adapter: SettlementAdapter<Basis, Snapshot, Commands>
  taskId: Readonly<Ref<string>>
  enabled: Readonly<Ref<boolean>>
  basisEnabled?: Readonly<Ref<boolean>>
}) {
  const { authorizationKey, currentSubject } = storeToRefs(useLoginStore())
  const client = useQueryClient()
  let disposed = false
  onBeforeUnmount(() => { disposed = true })
  const enabled = computed(() => Boolean(authorizationKey.value && options.taskId.value) && options.enabled.value)
  const basisEnabled = computed(() => enabled.value && (options.basisEnabled?.value ?? true))
  const prefix = computed(() => ['internal', 'finance-workflows', options.adapter.cacheKey, authorizationKey.value, 'SETTLEMENT', options.taskId.value])
  function assertScope(scope: string, taskId: string) {
    if (disposed || !scope || scope !== authorizationKey.value || taskId !== options.taskId.value) throw new Error('登录主体、授权范围或结款任务已变化，请刷新后重试。')
  }
  async function read<T>(operation: () => Promise<T>): Promise<T> {
    const scope = authorizationKey.value, taskId = options.taskId.value
    assertScope(scope, taskId)
    const result = await operation()
    assertScope(scope, taskId)
    return result
  }
  const basisQuery = withCallableQueryActions(useQuery<Basis, Error>({ queryKey: computed(() => [...prefix.value, 'basis']), queryFn: () => read(() => options.adapter.basis(options.taskId.value)), enabled: basisEnabled, retry: false }))
  const currentQuery = withCallableQueryActions(useQuery<Snapshot | null, Error>({ queryKey: computed(() => [...prefix.value, 'current']), queryFn: () => read(() => options.adapter.current(options.taskId.value)), enabled, retry: false }))
  const historyQuery = withCallableQueryActions(useQuery<Snapshot[], Error>({ queryKey: computed(() => [...prefix.value, 'history', currentQuery.data.value?.id]), queryFn: () => read(() => options.adapter.history(currentQuery.data.value!.id)), enabled: computed(() => enabled.value && Boolean(currentQuery.data.value?.id)), retry: false }))
  const mutation = useMutation<unknown, Error, { name: keyof Commands; args: unknown[]; scope: string; taskId: string }>(async input => {
    assertScope(input.scope, input.taskId)
    const required = options.adapter.actionFor(input.name, input.args)
    if (required) {
      const snapshot = await read(() => options.adapter.current(input.taskId))
      if (!snapshot || snapshot.id !== required.id || !snapshot.allowedActions?.includes(required.action)) throw new Error('当前结款记录没有此操作权限，请刷新后重试。')
      if (required.version !== undefined && snapshot.version !== required.version) throw new Error('结款记录已被其他人更新，请刷新后重试。')
    }
    assertScope(input.scope, input.taskId)
    const command = options.adapter.commands[input.name] as unknown as (...args: unknown[]) => Promise<unknown>
    const result = await command(...input.args)
    assertScope(input.scope, input.taskId)
    return result
  }, { retry: false, onSettled: async (_data, _error, input) => {
    if (disposed || input.scope !== authorizationKey.value || input.taskId !== options.taskId.value) return
    await Promise.all([client.invalidateQueries(prefix.value), ...(options.adapter.invalidate || []).map(key => client.invalidateQueries([...key]))])
  } })
  const commands = Object.fromEntries(Object.keys(options.adapter.commands).map(name => [name, async (...args: unknown[]) => {
    const scope = authorizationKey.value, taskId = options.taskId.value
    assertScope(scope, taskId)
    const result = await mutation.mutateAsync({ name, args, scope, taskId })
    assertScope(scope, taskId)
    return result
  }])) as unknown as Commands
  watch([authorizationKey, options.taskId], () => unref(mutation.reset)(), { flush: 'sync' })
  return { basisQuery, currentQuery, historyQuery, commands, mutation, authorizationKey, currentSubject, prefix }
}
