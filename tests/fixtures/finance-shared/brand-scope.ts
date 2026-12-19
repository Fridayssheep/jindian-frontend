// Test-only mirror of the brand App query boundary. HTTP is explicitly mocked.
import { computed, defineComponent, h } from 'vue'
import type { QueryClient } from 'vue-query'
import { useBrandBusinessContext } from '../../../src/portals/brand/composable/identityaccess/useBrandBusinessContext'
import { useBrandSupervisionScope } from '../../../src/portals/brand/services/brandSupervisionQueries'
import { usePortalSessionBoundary } from '../../../src/shared/composable/auth/usePortalSessionBoundary'
import { internalIdentityQueryKey, type InternalIdentity } from '../../../src/shared/services/internalSession'

const ScopedChild = defineComponent({
  setup() {
    const scope = useBrandSupervisionScope()
    return () => h('section', [
      h('output', { 'data-testid': 'brand-scope' }, scope.scope.value),
      h('output', { 'data-testid': 'brand-name' }, scope.brandName.value),
      h('output', { 'data-testid': 'brand-enabled' }, String(scope.enabled.value)),
    ])
  },
})

export function brandScopeFixture(client: QueryClient) {
  return defineComponent({
    setup() {
      const {
        identityQuery: identity,
        contextsQuery,
        selectedContext,
        accountingContext,
        selectionInvalid,
        selectDepartment,
      } = useBrandBusinessContext()
      const login = usePortalSessionBoundary({
        portal: 'brand',
        identity: computed(() => identity.error.value ? null : identity.data.value || null),
        accountingContext,
      }, () => identity.refetch.value())
      const admitted = computed(() => login.authenticated && Boolean(selectedContext.value))
      ;(window as unknown as { brandScopeFixture: unknown }).brandScopeFixture = {
        setIdentity(value: InternalIdentity) { client.setQueryData(internalIdentityQueryKey, value) },
        selectContext(value: string) { selectDepartment(value) },
        refetchIdentity() { return identity.refetch.value() },
        refetchContext() { return contextsQuery.refetch.value() },
        snapshot() { return { authenticated: login.authenticated, admitted: admitted.value, selectionInvalid: selectionInvalid.value,
          queryKeys: client.getQueryCache().getAll().map(query => query.queryKey),
          queryData: client.getQueryCache().getAll().map(query => query.state.data) } },
      }
      return () => h('main', [h('h1', '品牌主体缓存独立验收（模拟接口）'),
        h('output', { 'data-testid': 'brand-admitted' }, String(admitted.value)),
        h('output', { 'data-testid': 'brand-selection-invalid' }, String(selectionInvalid.value)),
        admitted.value ? h(ScopedChild, { key: login.authorizationKey }) : h('p', '当前品牌尚未核验'),
      ])
    },
  })
}
