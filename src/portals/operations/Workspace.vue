<script setup lang="ts">
import { computed, unref } from 'vue'
import { useQuery } from 'vue-query'
import PortalShell from '../../shared/components/PortalShell/PortalShell.vue'
import {
  getInternalIdentity,
  getWorkspaceCapabilities,
  internalIdentityQueryKey,
  workspaceCapabilitiesQueryKey,
  type InternalIdentity,
  type WorkspaceCapabilities,
} from '../../shared/services/internalSession'
import { usePortalSessionBoundary } from '../../shared/composable/auth/usePortalSessionBoundary'

const identity = useQuery<InternalIdentity, Error>(internalIdentityQueryKey, getInternalIdentity, { retry: false })
const currentIdentity = computed<InternalIdentity | null>(() => identity.error.value ? null : identity.data.value || null)
const login = usePortalSessionBoundary({ portal: 'operations', identity: currentIdentity }, async () => {
  await unref(identity.refetch)()
  await unref(capabilities.refetch)()
})
const capabilities = useQuery<WorkspaceCapabilities, Error>({
  queryKey: computed(() => [...workspaceCapabilitiesQueryKey, 'operations', login.authorizationKey]),
  queryFn: getWorkspaceCapabilities,
  enabled: computed(() => login.authenticated && !identity.error.value && Boolean(currentIdentity.value)),
  retry: false,
})
const checking = computed(() => identity.isLoading.value
  || (login.authenticated && !identity.error.value && capabilities.isLoading.value))
const admitted = computed(() => login.authenticated
  && !identity.error.value
  && !capabilities.error.value
  && capabilities.data.value?.allowedActions?.includes('OPEN_OPERATIONS_WORKSPACE') === true)
const menus = [{ path: '/supervision', label: '监理任务', icon: 'OfficeBuilding' }, { path: '/account-sets', label: '公共业务资料', icon: 'FolderOpened' }]
</script>
<template>
  <PortalShell title="运营中心门户" organization="运营中心" :menus="admitted ? menus : []" context-label="受保护业务数据">
    <router-view v-if="admitted" :key="login.authorizationKey + String($route.query.taskId || '')" />
    <p v-else-if="checking" role="status">正在核验运营账号…</p>
    <p v-else role="alert">当前账号没有有效的运营中心授权，请退出后使用对应账号登录。</p>
  </PortalShell>
</template>
