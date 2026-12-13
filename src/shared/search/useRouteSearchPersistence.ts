import { useRoute, useRouter } from 'vue-router'
import type { SearchPersistence } from './useListSearch'

export function useRouteSearchPersistence(namespace: string): SearchPersistence {
  const route = useRoute()
  const router = useRouter()
  const path = route.path
  const key = `search.${namespace}`
  const active = () => route.path === path
  const read = () => active() && typeof route.query[key] === 'string' ? route.query[key] : null
  let pending: string | null | undefined
  let revision = 0
  return {
    active,
    read,
    write(token) {
      if (!active() || token === pending || (pending === undefined && token === read())) return
      pending = token
      const writeRevision = ++revision
      const query = { ...route.query }
      if (token === null) delete query[key]
      else query[key] = token
      void router.replace({ path, query, hash: route.hash }).finally(() => {
        if (revision === writeRevision) pending = undefined
      })
    },
  }
}
