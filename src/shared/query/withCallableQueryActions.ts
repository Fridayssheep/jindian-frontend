import { unref } from 'vue'

/** vue-query 1.x 将 refetch 包在 Ref 中；向业务编排暴露稳定的可调用动作。 */
export function withCallableQueryActions<T extends { refetch: (...args: never[]) => unknown }>(query: T): T {
  return { ...query, refetch: (...args: never[]) => unref(query.refetch)(...args) } as T
}
