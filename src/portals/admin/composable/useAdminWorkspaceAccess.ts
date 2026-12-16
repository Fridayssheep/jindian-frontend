import { computed, inject, onBeforeUnmount, provide, type InjectionKey } from 'vue'
import { useQueryClient } from 'vue-query'
import { workspaceCapabilitiesQueryKey } from '../../../shared/services/internalSession'
import { useGovernanceWorkspace } from '../services/useGovernanceWorkspace'

function createAdminWorkspaceAccess() {
  const { identity, capabilities, admitted: hasAdministratorGrant } = useGovernanceWorkspace()
  const client = useQueryClient()
  const admitted = computed(() => hasAdministratorGrant.value && !identity.error.value && !capabilities.error.value)
  const accountId = computed(() => identity.data.value?.accountId || '')
  const ready = computed(() => admitted.value && !identity.isFetching.value && !capabilities.isFetching.value && !!accountId.value)

  function clearWorkspace() {
    void client.cancelQueries(['admin-configuration'])
    client.removeQueries(['admin-configuration'])
    void client.invalidateQueries(['admin-governance'])
    void client.invalidateQueries(workspaceCapabilitiesQueryKey)
  }

  onBeforeUnmount(() => {
    void client.cancelQueries(['admin-configuration'])
    client.removeQueries(['admin-configuration'])
  })
  return { identity, capabilities, hasAdministratorGrant, admitted, accountId, ready, clearWorkspace }
}

type AdminWorkspaceAccess = ReturnType<typeof createAdminWorkspaceAccess>
const workspaceKey: InjectionKey<AdminWorkspaceAccess> = Symbol('admin-workspace-access')

export function provideAdminWorkspaceAccess() {
  const workspace = createAdminWorkspaceAccess()
  provide(workspaceKey, workspace)
  return workspace
}

export function useAdminWorkspaceAccess() {
  const workspace = inject(workspaceKey)
  if (!workspace) throw new Error('管理授权上下文未初始化')
  return workspace
}
