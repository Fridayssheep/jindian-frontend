import { computed } from 'vue'
import { useQuery } from 'vue-query'
import { hasInternalSession, internalIntegrationEnabled } from './identityaccess/sessionScope'
import { internalAuthorizationKey } from './internalTenderQueries'
import { getProjectLibrary } from './projectLibrary'
import { projectLibraryQueryPrefix } from './internalQueryCache'
import type { LibraryProject } from '../projectLibrary'

/** 授权范围变化时使用独立缓存；服务端数据只由 Vue Query 保存。 */
export function useProjectLibraryQuery() {
  return useQuery<LibraryProject[], Error>({
    queryKey: computed(() => [...projectLibraryQueryPrefix, internalAuthorizationKey()]),
    queryFn: ({ signal }) => getProjectLibrary(signal),
    enabled: computed(() => internalIntegrationEnabled && hasInternalSession.value),
    staleTime: 30_000,
    cacheTime: 5 * 60_000,
    keepPreviousData: false,
    retry: false,
  })
}
