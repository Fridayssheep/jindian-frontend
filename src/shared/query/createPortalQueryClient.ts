import { QueryClient } from 'vue-query'

/** 每次调用创建独立缓存；门户与登录入口不共享客户端实例。 */
export function createPortalQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  })
}
