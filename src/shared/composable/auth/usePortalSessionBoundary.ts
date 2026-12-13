import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useQueryClient } from 'vue-query'
import { internalIdentityFingerprint, useLoginStore, type LoginSessionSource } from '../../stores/login'
import { internalIdentityQueryKey } from '../../services/internalSession'

/** 由门户拥有身份来源；授权范围变化时取消并移除本门户受保护查询。 */
export function usePortalSessionBoundary(source: LoginSessionSource, refresh?: () => Promise<unknown>) {
  const client = useQueryClient()
  const login = useLoginStore()
  const invalidated = ref(false)
  const ended = ref(false)
  const unbind = login.bindSessionSource({ ...source, identity: computed(() => invalidated.value || ended.value ? null : source.identity.value) })
  const stop = watch(() => login.authorizationKey, (next, previous) => {
    if (!previous || next === previous) return
    const identityKey = next ? internalIdentityFingerprint(source.identity.value) : ''
    const protectedQueries = { predicate: (query: { queryKey: readonly unknown[] }) =>
      JSON.stringify(query.queryKey) !== JSON.stringify(internalIdentityQueryKey)
      && !(identityKey && query.queryKey.includes('business-contexts') && query.queryKey.includes(identityKey))
      && !(identityKey && query.queryKey.includes('accounting-context') && query.queryKey.includes(identityKey)) }
    void client.cancelQueries(protectedQueries)
    client.removeQueries(protectedQueries)
  }, { flush: 'sync' })
  const invalidate = () => {
    if (invalidated.value) return
    invalidated.value = true
    void (refresh ? refresh() : client.invalidateQueries(internalIdentityQueryKey)).catch(() => undefined).finally(() => { invalidated.value = false })
  }
  const endSession = () => { ended.value = true }
  window.addEventListener('jindian:internal-session-invalidated', invalidate)
  window.addEventListener('jindian:internal-session-ended', endSession)
  onBeforeUnmount(() => {
    stop()
    unbind()
    window.removeEventListener('jindian:internal-session-invalidated', invalidate)
    window.removeEventListener('jindian:internal-session-ended', endSession)
  })
  return login
}
