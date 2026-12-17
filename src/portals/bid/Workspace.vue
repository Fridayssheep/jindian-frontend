<script setup lang="ts">
import { redirectToLogin } from '../../shared/bootstrap/loginUrl'
import { useBidWorkspace } from './services/useBidWorkspace'
import { useEditorDrafts } from './services/useEditorDrafts'
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from './stores/sessionInteraction'
import { useRoute } from 'vue-router'
import { usePortalSessionBoundary } from '../../shared/composable/auth/usePortalSessionBoundary'
import { internalIdentity, hasInternalSession, internalIntegrationEnabled } from './services/identityaccess/sessionScope'
import { refreshInternalSession } from './services/identityaccess/session'
import { useBidBusinessContext } from './composable/identityaccess/useBidBusinessContext'
import BusinessDocumentUploadHost from '../../shared/components/documents/BusinessDocumentUploadHost/BusinessDocumentUploadHost.vue'
import { bidDocumentCenterAdapter } from './services/documents/archive'

const route = useRoute()
useBidWorkspace()
useEditorDrafts()
const businessContext = useBidBusinessContext()
const login = usePortalSessionBoundary({
  portal: 'bid',
  identity: internalIdentity,
  accountingContext: businessContext.accountingContext,
}, refreshInternalSession)
const { checkingSession, logoutInProgress } = storeToRefs(useSessionInteractionStore())
const sessionReady = computed(() => internalIntegrationEnabled && hasInternalSession.value && login.authenticated)
// 身份或业务部门变化时取消待处理上传，避免把 A 范围的请求发到 B。
const uploadScopeKey = computed(() => `${login.authorizationKey}|${businessContext.selectedDepartmentId.value}`)

async function checkSession(): Promise<void> {
  if (!internalIntegrationEnabled) return
  await refreshInternalSession()
  if (!hasInternalSession.value) redirectToLogin()
}

function revalidateBusinessContexts() {
  if (document.visibilityState === 'hidden') return
  if (internalIdentity.value && !businessContext.contextsQuery.isFetching.value) void businessContext.contextsQuery.refetch.value()
}

onMounted(() => {
  void checkSession()
  window.addEventListener('focus', revalidateBusinessContexts)
  document.addEventListener('visibilitychange', revalidateBusinessContexts)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', revalidateBusinessContexts)
  document.removeEventListener('visibilitychange', revalidateBusinessContexts)
})
watch(() => route.fullPath, () => {
  if (internalIntegrationEnabled && !hasInternalSession.value && !checkingSession.value) void checkSession()
})
watch(hasInternalSession, authenticated => {
  if (internalIntegrationEnabled && !authenticated && !logoutInProgress.value && !checkingSession.value) redirectToLogin()
})
</script>

<template>
  <BusinessDocumentUploadHost v-if="sessionReady" :adapter="bidDocumentCenterAdapter" :scope-key="uploadScopeKey">
    <router-view :key="login.authorizationKey" />
  </BusinessDocumentUploadHost>
  <main v-if="!sessionReady && checkingSession" class="portal-auth-loading" aria-live="polite">正在验证内部会话…</main>
  <main v-if="!sessionReady && !checkingSession" class="portal-auth-loading" aria-live="polite">当前投标门户未启用内部 API，请使用真实联调配置启动。</main>
</template>

<style scoped>
.portal-auth-loading { min-height: 100vh; display: grid; place-items: center; color: #58738f; background: #f3f5f8; font: 14px 'Microsoft YaHei', 'PingFang SC', Arial, sans-serif; }
</style>
