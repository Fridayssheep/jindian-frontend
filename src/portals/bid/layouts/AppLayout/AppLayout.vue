<script setup lang="ts">
import { redirectToLogin } from '../../../../shared/bootstrap/loginUrl'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { useSidebarStore } from '../../stores/sidebar'
import { useRoute, useRouter } from 'vue-router'
import * as icons from '@element-plus/icons-vue'
import { bidUserManualMenu, menus, portalTitle, portalKey, type Menu } from '../../config'
import PortalBackButton from '../../../../shared/components/PortalBackButton/PortalBackButton.vue'
import AccountManageMenu from '../../../../shared/components/auth/AccountManageMenu/AccountManageMenu.vue'
import ChangePasswordDialog from '../../../../shared/components/auth/ChangePasswordDialog/ChangePasswordDialog.vue'
import BusinessContextSelector from '../../../../shared/components/identityaccess/BusinessContextSelector/BusinessContextSelector.vue'
import { changeInternalPassword, logoutInternal, refreshWorkspaceCapabilities } from '../../services/identityaccess/session'
import {
  currentWorkspaceCapabilitiesState,
  internalIdentity,
  internalIntegrationEnabled,
  workspaceCapabilities,
} from '../../services/identityaccess/sessionScope'
import { identityRoles, isSystemAdministrator } from '../../services/authorization'
import { canAccessBidWorkspacePath, isStagedOrRetiredBidPath, requiredActionForBidPath } from '../../services/workspaceCapabilities'
import { useBidBusinessContext } from '../../composable/identityaccess/useBidBusinessContext'
const { sessionError: internalSessionError, logoutRedirecting: logoutBusy } = storeToRefs(useSessionInteractionStore())
const route = useRoute()
const router = useRouter()
const {
  contexts: businessContexts,
  contextsQuery: businessContextsQuery,
  selectedDepartmentId,
  selectDepartment,
  selectedContext,
  requiresSelection,
  selectionInvalid,
} = useBidBusinessContext()
const businessContextError = computed(() => {
  const error = businessContextsQuery.error.value
  if (!error) return ''
  return error instanceof Error ? error.message : '投标办理部门核验失败。'
})
const noBusinessContexts = computed(() => Boolean(internalIdentity.value)
  && !businessContextsQuery.isLoading.value
  && !businessContextError.value
  && businessContexts.value.length === 0)
// 账套管理沿用自身范围解析；新财务上下文门禁只拦截财务办理页，不能顺带挡住项目库管理员的合法账套入口。
const financeRoute = computed(() => route.path === '/finance' || route.path.startsWith('/finance/'))
const financeContextBlocked = computed(() => portalKey === 'bid' && financeRoute.value && !selectedContext.value)
const financeContextMessage = computed(() => {
  if (businessContextError.value) return `投标办理部门核验失败：${businessContextError.value}`
  if (selectionInvalid.value) return '原投标办理部门授权已失效，请重新选择投标办理部门。'
  if (requiresSelection.value) return '请选择要办理的投标部门。'
  return '正在核验投标办理部门…'
})
const isProductionBuild = import.meta.env.PROD
const visibleMenus = computed<Menu[]>(() => {
  const backendIdentity = hasBackendBidSession.value ? internalIdentity.value : null
  const financeItems: Menu[] = portalKey !== 'bid' ? [] : [
    { path: '/finance/payment-requests', label: '请款登记', group: '财务协同', icon: 'CreditCard', staged: true },
    { path: '/finance/income-registrations', label: '收款登记', group: '财务协同', icon: 'Collection', staged: true },
    { path: '/finance/ledger', label: '系统台账', group: '财务协同', icon: 'Notebook', staged: false },
    { path: '/finance/ledger/obligations', label: '主体账户往来', group: '财务协同', icon: 'Connection', staged: false },
  ]
  const candidate = menus.filter(item => item.group !== '财务协同' && !isStagedOrRetiredBidPath(item.path)).concat(financeItems)
  if (portalKey === 'bid') candidate.push(bidUserManualMenu)
  return backendIdentity
    ? candidate.filter(item => canAccessBidWorkspacePath(item.path, workspaceCapabilities.value))
    : candidate.filter(item => item.path !== '/tasks' && item.path !== '/finance/ledger' && item.path !== '/finance/ledger/obligations')
})
const hasBackendBidSession = computed(() => portalKey === 'bid' && internalIntegrationEnabled && internalIdentity.value !== null)
const capabilitiesError = computed(() => {
  const state = currentWorkspaceCapabilitiesState.value
  return hasBackendBidSession.value && state?.status === 'error' ? state.message : ''
})
const capabilitiesPending = computed(() => hasBackendBidSession.value
  && (!currentWorkspaceCapabilitiesState.value || currentWorkspaceCapabilitiesState.value.status === 'loading'))
const isDepartmentRoute = computed(() => financeRoute.value
  || ['OPEN_ACCOUNT_SET', 'OPEN_PEOPLE', 'OPEN_DOCUMENTS'].includes(requiredActionForBidPath(route.path)))

const visibleWorkspacePath = computed<string | undefined>(previous => {
  if (!hasBackendBidSession.value) return route.path
  const capabilities = workspaceCapabilities.value
  if (capabilities) return canAccessBidWorkspacePath(route.path, capabilities) ? route.path : undefined
  // 正在核验目标时，只保留当前已打开且无部门依赖的门户页面。
  return !isDepartmentRoute.value && previous === route.path ? previous : undefined
})

watch(
  [hasBackendBidSession, selectedDepartmentId],
  ([authenticated]) => {
    if (authenticated && !currentWorkspaceCapabilitiesState.value) void refreshWorkspaceCapabilities()
  },
  { immediate: true, flush: 'sync' },
)
watch(
  [hasBackendBidSession, workspaceCapabilities, () => route.path],
  ([authenticated, capabilities, path]) => {
    if (!authenticated || !capabilities || canAccessBidWorkspacePath(path, capabilities)) return
    const landing = capabilities.defaultWorkspace
    if (landing && canAccessBidWorkspacePath(landing, capabilities)) {
      void router.replace(landing)
    } else {
      redirectToLogin()
    }
  },
  { immediate: true },
)
const topbarUserName = computed(() => {
  if (hasBackendBidSession.value) return internalIdentity.value!.displayName
  if (!isProductionBuild) return '未连接后端'
  if (!internalIntegrationEnabled) return '服务未启用'
  return internalIdentity.value?.displayName || '尚未连接后端会话'
})
const topbarRoleLabel = computed(() => {
  if (hasBackendBidSession.value) return backendRoleLabel(internalIdentity.value)
  if (!isProductionBuild) return '等待真实会话'
  if (!internalIntegrationEnabled) return '不可用'
  return internalIdentity.value ? '后端会话' : '等待会话'
})
const topbarContextLabel = computed(() => {
  if (portalKey !== 'bid' || !hasBackendBidSession.value) return ''
  if (selectedContext.value) return `当前投标部门：${selectedContext.value.departmentName}`
  if (businessContextsQuery.isLoading.value) return '当前投标部门：核验中'
  if (businessContextError.value) return '当前投标部门：核验失败'
  if (noBusinessContexts.value) return '当前投标部门：未配置'
  return '当前投标部门：待选择'
})
function backendRoleLabel(identity: typeof internalIdentity.value) {
  if (!identity) return '后端会话'
  if (isSystemAdministrator(identity)) return '超级管理员'
  const roles = identityRoles(identity)
  if (roles.has('FINANCE')) return '财务人员'
  if (roles.has('BID_SUPERVISOR')) return '投标主管'
  if (roles.has('PROJECT_LIBRARY_ADMIN')) return '项目库管理员'
  if (roles.has('BID_STAFF')) return '投标执行人'
  return '已登录用户'
}
function localizedLogoutError(value: unknown): string {
  const message = value instanceof Error ? value.message.trim() : typeof value === 'string' ? value.trim() : ''
  return /[\u3400-\u9fff]/.test(message) && !/[A-Za-z]/.test(message)
    ? message
    : '网络或会话状态异常，请重新登录。'
}
const changePasswordOpen = ref(false)
function openChangePassword() {
  changePasswordOpen.value = true
}
async function logout() {
  if (logoutBusy.value) return
  logoutBusy.value = true
  try {
    if (hasBackendBidSession.value) await logoutInternal()
    redirectToLogin()
  } catch (error) {
    const rawLogoutMessage = error instanceof Error ? error.message.trim() : ''
    const logoutMessage = localizedLogoutError(error)
    const refreshMessage = internalSessionError.value.trim()
    const feedback = [
      `退出登录未完成：${logoutMessage}`,
      ...(refreshMessage && refreshMessage !== rawLogoutMessage ? [`会话重新验证失败：${localizedLogoutError(refreshMessage)}`] : []),
    ].join('；')
    try { sessionStorage.setItem('bid-logout-error', feedback) } catch { /* Keep the login redirect available when storage is blocked. */ }
    redirectToLogin()
  } finally {
    logoutBusy.value = false
  }
}
const media = window.matchMedia('(max-width: 820px)')
const resizing = ref(false)
const compact = ref(media.matches)
const sidebar = useSidebarStore()
const { collapsed, sidebarWidth, openGroup } = storeToRefs(sidebar)
sidebar.syncViewport(compact.value)
const iconOnly = computed(() => collapsed.value && !compact.value)
const shellStyle = computed(() => ({ '--sidebar-width': `${collapsed.value ? 56 : sidebarWidth.value}px` }))
function toggleSidebar() { stopResize?.(); sidebar.toggleSidebar() }
function saveWidth(value: number) { sidebar.saveWidth(value) }
let stopResize: (() => void) | null = null
function startResize(event: PointerEvent) {
  if (collapsed.value || compact.value || event.button !== 0) return
  event.preventDefault(); stopResize?.(); resizing.value = true
  const startX = event.clientX, width = sidebarWidth.value
  const cursor = document.body.style.cursor, selection = document.body.style.userSelect
  document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none'
  const move = (e: PointerEvent) => saveWidth(width + e.clientX - startX)
  const stop = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop)
    document.body.style.cursor = cursor; document.body.style.userSelect = selection; stopResize = null; resizing.value = false
  }
  stopResize = stop
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop); window.addEventListener('blur', stop)
}
function syncViewport() { stopResize?.(); compact.value = media.matches; sidebar.syncViewport(compact.value) }
media.addEventListener('change', syncViewport)
onBeforeUnmount(() => { stopResize?.(); media.removeEventListener('change', syncViewport) })
const groupIcons: Record<string, string> = { '工作台': 'Notebook', '项目管理': 'FolderOpened', '投标管理': 'Briefcase', '财务协同': 'Wallet', '部门管理': 'User', '系统管理': 'Setting', '保证金协作': 'CreditCard' }
const groups = computed(() => {
  const result: { name: string; key: string; items: typeof menus }[] = []
  const grouped = new Map<string, { name: string; key: string; items: typeof menus }>()
  for (const item of visibleMenus.value) {
    if (!item.group) {
      result.push({ name: '', key: item.path, items: [item] })
      continue
    }
    const existing = grouped.get(item.group)
    if (existing) {
      existing.items.push(item)
      continue
    }
    const group = { name: item.group, key: item.path, items: [item] }
    grouped.set(item.group, group)
    result.push(group)
  }
  return result
})
const breadcrumbs = computed(() => {
  const item = [...visibleMenus.value].sort((a,b)=>b.path.length-a.path.length).find(x=>active(x.path))
  const result = [{ label: portalTitle, path: visibleMenus.value[0]?.path || '/entrustments/data' }]
  if (item?.group) result.push({ label: item.group, path: visibleMenus.value.find(x=>x.group===item.group)!.path })
  if (item) result.push({ label: item.label, path: item.path })
  if (!item || route.path !== item.path) result.push({ label: String(route.meta.title || '详情'), path: route.path })
  return result
})
function toggleGroup(name: string) { openGroup.value = openGroup.value === name ? '' : name }
function active(path: string) {
  const menuPath = path.split('?')[0] || path
  if (path === '/entrustments' && (route.path === '/filing-tasks' || route.path.startsWith('/filing-tasks/'))) return true
  if (menuPath === '/finance/payment-requests') return route.path === menuPath || route.path === `${menuPath}/data` || (/^\/finance\/payment-requests\/[^/]+$/.test(route.path) && !/^\/finance\/payment-requests\/(review|invoice-review|payment-confirmation|finance-review)(\/|$)/.test(route.path))
  if (menuPath === '/finance/income-registrations') return route.path === menuPath || route.path === menuPath + '/data' || route.path.startsWith(menuPath + '/') && !/^\/finance\/income-registrations\/(all|confirmation|review)(\/|$)/.test(route.path)
  if (menuPath === '/finance/ledger') return route.path === menuPath
  if (path === '/finance') {
    const segment = route.path.split('/')[2] || ''
    const hasDedicatedFinanceMenu = ['ledger', 'settlements', 'payment-requests', 'income-registrations'].includes(segment)
    return route.path === path || (/^\/finance\/[^/]+$/.test(route.path) && !hasDedicatedFinanceMenu)
  }
  return route.path === menuPath || route.path.startsWith(menuPath + '/')
}
let lastSyncedRoutePath = ''
watch([() => route.path, visibleMenus], ([path]) => {
  const targetGroup = path.startsWith('/finance') ? '财务协同' : visibleMenus.value.find(item => active(item.path))?.group || ''
  if (path !== lastSyncedRoutePath) {
    openGroup.value = targetGroup
    lastSyncedRoutePath = path
  } else if (!openGroup.value && targetGroup) {
    openGroup.value = targetGroup
  }
}, { immediate: true })
function icon(name: string) { return icons[name as keyof typeof icons] || icons.Document }
</script>

<template><div class="app-shell" :class="{ collapsed, compact, resizing }" :style="shellStyle"><aside class="sidebar"><div class="brand"><div class="brand-title">{{ portalTitle }}<small>企业业务协同平台</small></div><button class="sidebar-toggle" :aria-label="collapsed ? '展开侧栏' : '收起侧栏'" :title="collapsed ? '展开侧栏' : '收起侧栏'" :aria-expanded="!collapsed" @click="toggleSidebar"><el-icon><component :is="icons.ArrowLeft" /></el-icon></button></div><el-scrollbar class="navigation-scroll"><nav class="side-nav" aria-label="主导航">
<section v-for="group in groups" :key="group.key">
<button v-if="group.name" class="nav-group-toggle" :class="{ 'is-open': openGroup === group.name }" :aria-label="group.name" :aria-expanded="openGroup === group.name" :title="iconOnly ? group.name : undefined" @click="toggleGroup(group.name)">
<el-icon class="parent-icon"><component :is="icon(groupIcons[group.name] || 'Setting')" /></el-icon><span class="group-label">{{ group.name }}</span><el-icon class="group-arrow"><component :is="icons.ArrowRight" /></el-icon>
</button>
<div class="group-content" :class="{ 'is-open': !group.name || openGroup === group.name }" :inert="!!group.name && openGroup !== group.name"><div class="group-content-inner">
<router-link v-for="item in group.items" :key="item.path" :to="item.path" class="nav-item" :class="{ active: active(item.path), 'group-child': !!group.name }" :aria-label="item.label" :aria-current="active(item.path) ? 'page' : undefined" :title="iconOnly ? item.label : undefined"><el-icon><component :is="icon(item.icon)" /></el-icon><span class="menu-label">{{ item.label }}</span></router-link>
</div></div></section></nav></el-scrollbar><div v-if="!iconOnly" class="sidebar-bottom">内部工作空间 <span class="online-dot" /></div><span v-if="!collapsed && !compact" class="sidebar-resizer" role="separator" aria-label="调整侧栏宽度" aria-orientation="vertical" :aria-valuenow="sidebarWidth" :aria-valuemin="168" :aria-valuemax="336" tabindex="0" title="拖拽调整侧栏宽度" @pointerdown="startResize" @keydown.left.prevent="saveWidth(sidebarWidth-12)" @keydown.right.prevent="saveWidth(sidebarWidth+12)" /></aside><div class="main-shell"><header class="topbar"><PortalBackButton /><nav class="breadcrumb" aria-label="当前位置"><template v-for="(crumb,index) in breadcrumbs" :key="index"><span v-if="index" aria-hidden="true">/</span><router-link :to="crumb.path" :aria-current="index===breadcrumbs.length-1?'page':undefined">{{ crumb.label }}</router-link></template></nav><div class="topbar-actions"><BusinessContextSelector v-if="portalKey === 'bid' && businessContexts.length > 0 && (businessContexts.length > 1 || selectionInvalid)" :contexts="businessContexts" :model-value="selectedDepartmentId" :loading="businessContextsQuery.isLoading.value" @update:model-value="selectDepartment" /><span v-if="portalKey === 'bid' && topbarContextLabel" class="org-label">{{ topbarContextLabel }}</span><span v-else-if="!isProductionBuild" class="org-label">{{ portalKey === 'admin' ? '集团管理' : '品牌公司' }}</span><div class="user-avatar">{{ topbarUserName.slice(0,1) }}</div><div class="user-label"><strong>{{ topbarUserName }}</strong><small>{{ topbarRoleLabel }}</small></div><AccountManageMenu v-if="portalKey === 'bid'" :logout-loading="logoutBusy" :can-change-password="hasBackendBidSession" @change-password="openChangePassword" @logout="logout" /></div></header><main class="workspace" id="main-content"><div class="workspace-content">
<div v-if="capabilitiesError" class="business-context-gate" data-testid="workspace-capabilities-error">
  <el-alert type="error" :title="`工作区权限能力加载失败：${capabilitiesError}`" :closable="false" show-icon />
  <el-button type="primary" @click="refreshWorkspaceCapabilities">重试</el-button>
</div>
<p v-if="capabilitiesPending && !visibleWorkspacePath" class="business-context-gate" role="status">正在核验当前投标工作区权限…</p>
<div v-else-if="visibleWorkspacePath && financeContextBlocked" class="business-context-gate" data-testid="bid-business-context-gate"><p v-if="businessContextsQuery.isLoading.value" role="status">正在核验投标办理部门…</p><el-empty v-else-if="noBusinessContexts" description="当前账号没有可用投标业务部门，或投标部门/核算主体尚未配置。" /><p v-else role="alert">{{ financeContextMessage }}</p></div>
<router-view v-else-if="visibleWorkspacePath" :key="['projects', 'project-detail'].includes(String(route.name)) ? 'project-library' : ['entrustment-data', 'entrustment-detail'].includes(String(route.name)) ? 'entrustment-data' : route.name === 'tender-cases' || route.path.startsWith('/finance/payment-requests') || route.path.startsWith('/finance/income-registrations') ? route.path : route.fullPath" /></div></main><footer class="app-footer"><span>今典 · 业务协同</span></footer></div><ChangePasswordDialog v-model="changePasswordOpen" :submit-password="changeInternalPassword" /></div></template>

<style scoped lang="scss" src="./AppLayout.scss"></style>
