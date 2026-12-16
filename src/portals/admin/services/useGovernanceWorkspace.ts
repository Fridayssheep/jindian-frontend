import { computed } from 'vue'
import { useQuery } from 'vue-query'
import {
  getInternalIdentity,
  getWorkspaceCapabilities,
  internalIdentityQueryKey,
  workspaceCapabilitiesQueryKey,
  type InternalIdentity,
  type WorkspaceCapabilities,
} from '../../../shared/services/internalSession'

export function useGovernanceWorkspace() {
  const identity = useQuery<InternalIdentity>(internalIdentityQueryKey, getInternalIdentity, { retry: false })
  const capabilities = useQuery<WorkspaceCapabilities>({
    queryKey: computed(() => [...workspaceCapabilitiesQueryKey, 'admin', identity.data.value?.accountId || 'anonymous']),
    queryFn: getWorkspaceCapabilities,
    enabled: computed(() => Boolean(identity.data.value?.accountId) && !identity.error.value),
    retry: false,
  })
  const admitted = computed(() => !identity.error.value
    && !capabilities.error.value
    && capabilities.data.value?.allowedActions?.includes('OPEN_ADMIN_WORKSPACE') === true)
  return { identity, capabilities, admitted }
}
