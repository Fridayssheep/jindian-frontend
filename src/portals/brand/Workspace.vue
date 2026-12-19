<script setup lang="ts">
import { useBrandFinanceWorkspace } from './services/useBrandFinanceWorkspace'
import { computed, onBeforeUnmount, onMounted, unref } from 'vue'
import { usePortalSessionBoundary } from '../../shared/composable/auth/usePortalSessionBoundary'
import PortalShell from '../../shared/components/PortalShell/PortalShell.vue'
import BusinessContextSelector from '../../shared/components/identityaccess/BusinessContextSelector/BusinessContextSelector.vue'
import { useBrandBusinessContext } from './composable/identityaccess/useBrandBusinessContext'
import BusinessDocumentUploadHost from '../../shared/components/documents/BusinessDocumentUploadHost/BusinessDocumentUploadHost.vue'
import { brandDocumentCenterAdapter } from './services/documents/archive'
const {
  identityQuery,
  identity,
  contextsQuery,
  contexts,
  selectedDepartmentId,
  selectDepartment,
  selectedContext,
  accountingContext,
  requiresSelection,
  selectionInvalid,
} = useBrandBusinessContext()
useBrandFinanceWorkspace()
const login = usePortalSessionBoundary({
  portal: 'brand',
  identity,
  accountingContext,
}, () => unref(identityQuery.refetch)())
function revalidateBrandContexts() {
  if (document.visibilityState === 'hidden' || !identity.value) return
  // 返回门户时重新核验，先前发出的候选读取可能仍包含已撤销的部门。
  void contextsQuery.refetch.value({ cancelRefetch: true })
}
onMounted(() => {
  window.addEventListener('focus', revalidateBrandContexts)
  document.addEventListener('visibilitychange', revalidateBrandContexts)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', revalidateBrandContexts)
  document.removeEventListener('visibilitychange', revalidateBrandContexts)
})
const admitted = computed(() => login.authenticated && Boolean(selectedContext.value))
// 身份或品牌部门变化时取消待处理上传，避免跨主体提交。
const uploadScopeKey = computed(() => `${login.authorizationKey}|${selectedDepartmentId.value}`)
const contextLabel = computed(() => selectedContext.value ? `当前品牌：${selectedContext.value.subjectName}` : '')
const noContexts = computed(() => Boolean(identityQuery.data.value) && !contextsQuery.isLoading.value && !contextsQuery.error.value && !contexts.value.length)
const error = computed(() => {
  const identityError = identityQuery.error.value
  if (identityError) return identityError instanceof Error ? identityError.message : '当前身份核验失败。'
  const contextError = contextsQuery.error.value
  if (contextError) return contextError instanceof Error ? contextError.message : '品牌业务目标核验失败。'
  if (noContexts.value) return '当前账号没有可用品牌业务部门，或品牌部门/核算主体尚未配置。'
  if (selectionInvalid.value) return '原品牌部门授权已失效，请重新选择品牌部门。'
  if (requiresSelection.value) return '请选择要办理的品牌部门。'
  return ''
})
const menus = [
  { path: '/people', label: '人员管理', group: '部门管理', icon: 'User' },
  { path: '/account-sets', label: '账套管理', group: '部门管理', icon: 'Wallet' },
  { path: '/finance/payment-requests', label: '请款登记', group: '财务协同', icon: 'CreditCard' },
  { path: '/finance/income-registrations', label: '收款登记', group: '财务协同', icon: 'Collection' },
  { path: '/finance/ledger', label: '系统台账', group: '财务协同', icon: 'Notebook' },
  { path: '/finance/ledger/obligations', label: '主体账户往来', group: '财务协同', icon: 'Connection' },
]
</script>
<template>
  <PortalShell title="品牌公司门户" organization="品牌公司" home-path="/finance/payment-requests" :menus="admitted ? menus : []" :context-label="contextLabel">
    <template #session-context>
      <BusinessContextSelector v-if="contexts.length > 0 && (contexts.length > 1 || selectionInvalid)" :contexts="contexts" :model-value="selectedDepartmentId" :loading="contextsQuery.isLoading.value" @update:model-value="selectDepartment" />
    </template>
    <BusinessDocumentUploadHost v-if="admitted" :adapter="brandDocumentCenterAdapter" :scope-key="uploadScopeKey">
      <router-view :key="login.authorizationKey" />
    </BusinessDocumentUploadHost>
    <p v-else-if="identityQuery.isLoading.value || contextsQuery.isLoading.value" role="status">正在核验账号所属品牌…</p>
    <el-empty v-else-if="noContexts" description="当前账号没有可用品牌业务部门，或品牌部门/核算主体尚未配置。" />
    <p v-else-if="error" role="alert">{{ error }}</p>
  </PortalShell>
</template>
