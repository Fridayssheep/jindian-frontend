import { redirectToLogin } from '../../shared/bootstrap/loginUrl'
import { createRouter, createWebHashHistory, type RouteLocationNormalized } from 'vue-router'
import AppLayout from './layouts/AppLayout/AppLayout.vue'
import { legacyRoutes } from './legacyRoutes'
import { internalIdentity, internalIntegrationEnabled, workspaceCapabilities } from './services/identityaccess/sessionScope'
import { refreshInternalSession } from './services/identityaccess/session'
import { canAccessBidWorkspacePath } from './services/workspaceCapabilities'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/', component: AppLayout, redirect: '/entrustments/data', children: legacyRoutes }],
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to: RouteLocationNormalized) => {
  if (internalIntegrationEnabled && !internalIdentity.value) await refreshInternalSession()
  if (internalIdentity.value) {
    // 等待当前部门的能力或重试时，由布局承接状态并在能力就绪后校验当前路由。
    const capabilities = workspaceCapabilities.value
    if (!capabilities) return true
    if (!canAccessBidWorkspacePath(to.path, capabilities)) {
      const landing = capabilities.defaultWorkspace
      if (!landing || !canAccessBidWorkspacePath(landing, capabilities)) {
        redirectToLogin()
        return false
      }
      return landing
    }
  }
  return true
})
