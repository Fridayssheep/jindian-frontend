import { watch } from 'vue'
import { internalAuthorizationKey } from './internalTenderQueries'
import { useBidWorkspaceStore } from '../stores/workspace'

export function useBidWorkspace() {
  const store = useBidWorkspaceStore()
  watch(internalAuthorizationKey, scope => store.setScope(scope), { immediate: true, flush: 'sync' })
  return store
}
