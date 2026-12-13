import { unref, watch, type Ref } from 'vue'
import { useMutation, useQueryClient } from 'vue-query'
import type { FinanceCommands, FinanceRegistrationOptions, FinanceWorkflowRecord } from '../../../types/finance/FinanceWorkflowTypes'
import type { FinanceAuthorizationScope } from './useFinanceAuthorizationScope'

/** 写入前复核最新动作与版本，完成后仅刷新仍有效的授权范围。 */
export function useFinanceRegistrationCommands<Row extends FinanceWorkflowRecord, Commands extends FinanceCommands>(
  options: FinanceRegistrationOptions<Row, Commands>, prefix: Readonly<Ref<string[]>>, scope: FinanceAuthorizationScope,
) {
  const client = useQueryClient()
  const { authorizationKey } = scope
  const mutation = useMutation<unknown, Error, { name: keyof Commands; args: unknown[]; scope: string }>(async input => {
    scope.assertScope(input.scope)
    const required = options.adapter.actionFor(input.name, input.args)
    if (required) {
      const latest = await scope.inScope(() => options.adapter.get(required.id))
      if (!latest.allowedActions?.includes(required.action)) throw new Error('当前记录没有此操作权限，请刷新后重试。')
      if (required.version !== undefined && latest.version !== required.version) throw new Error('记录已被其他人更新，请刷新后重试。')
    }
    scope.assertScope(input.scope)
    const command = options.adapter.commands[input.name] as unknown as (...args: unknown[]) => Promise<unknown>
    const result = await command(...input.args)
    scope.assertScope(input.scope)
    return result
  }, { retry: false, onSettled: async (_data, _error, input) => {
    if (!scope.isCurrent(input.scope)) return
    await Promise.all([client.invalidateQueries(prefix.value), ...(options.adapter.invalidate || []).map(key => client.invalidateQueries([...key]))])
  } })
  // 仅保存当前实例的在途办理标记，不保存记录或复制查询缓存。
  const inFlight = new Set<string>()
  // 包装保持门户原函数签名。变更状态、身份保护与失效逻辑只在此处维护。
  const commands = Object.fromEntries(Object.keys(options.adapter.commands).map(name => [name,
    async (...args: unknown[]) => {
      const authorization = authorizationKey.value
      scope.assertScope(authorization)
      const required = options.adapter.actionFor(name, args)
      const key = JSON.stringify([authorization, required?.id || `新建:${name}`])
      if (inFlight.has(key)) throw new Error('当前记录正在办理，请勿重复提交。')
      inFlight.add(key)
      try {
        const result = await mutation.mutateAsync({ name, args, scope: authorization })
        scope.assertScope(authorization)
        return result
      } finally { inFlight.delete(key) }
    },
  ])) as unknown as Commands
  watch(authorizationKey, () => unref(mutation.reset)(), { flush: 'sync' })
  return { commands, mutation }
}
