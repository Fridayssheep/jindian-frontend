import { onBeforeUnmount, type Ref } from 'vue'

const authorizationChanged = '登录主体或授权范围已变化，请刷新后重试。'

/** 命令与显式读取绑定页面生命周期，共享查询只绑定可信授权。 */
export function useFinanceAuthorizationScope(authorizationKey: Readonly<Ref<string>>) {
  let disposed = false
  onBeforeUnmount(() => { disposed = true })
  const matchesAuthorization = (scope: string) => Boolean(scope) && scope === authorizationKey.value
  const isCurrent = (scope: string) => !disposed && matchesAuthorization(scope)
  function assertScope(scope: string) {
    if (!isCurrent(scope)) throw new Error(authorizationChanged)
  }
  async function readInAuthorizationScope<T>(scope: string, operation: () => Promise<T>): Promise<T> {
    if (!matchesAuthorization(scope)) throw new Error(authorizationChanged)
    const result = await operation()
    if (!matchesAuthorization(scope)) throw new Error(authorizationChanged)
    return result
  }
  async function inScope<T>(operation: () => Promise<T>): Promise<T> {
    const scope = authorizationKey.value
    assertScope(scope)
    const result = await operation()
    assertScope(scope)
    return result
  }
  return { authorizationKey, isCurrent, assertScope, inScope, readInAuthorizationScope }
}

export type FinanceAuthorizationScope = ReturnType<typeof useFinanceAuthorizationScope>
