<script setup lang="ts">
import { computed } from 'vue'
import PortalShell from '../../shared/components/PortalShell/PortalShell.vue'
import type { InternalIdentity } from '../../shared/services/internalSession'
import { usePortalSessionBoundary } from '../../shared/composable/auth/usePortalSessionBoundary'
import { adminMenus as menus } from './services/governanceCatalog'
import AdminAuthorizationStatus from './components/AdminAuthorizationStatus/AdminAuthorizationStatus.vue'
import { provideAdminWorkspaceAccess } from './composable/useAdminWorkspaceAccess'

const { identity, capabilities } = provideAdminWorkspaceAccess()
const currentIdentity = computed<InternalIdentity | null>(() => identity.error.value ? null : identity.data.value || null)
usePortalSessionBoundary({ portal: 'admin', identity: currentIdentity }, async () => {
  await identity.refetch.value()
  await capabilities.refetch.value()
})
</script>
<template><PortalShell title="管理控制台" organization="集团管理" :menus="menus" home-path="/organization/departments"><template #session-context><AdminAuthorizationStatus /></template></PortalShell></template>
