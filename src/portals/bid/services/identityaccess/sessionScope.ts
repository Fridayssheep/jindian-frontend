import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { useBidBusinessContextStore } from '../../stores/businessContext'
import { isInternalApiEnabled } from '../internalApiFeature'
import { broadcastInternalSessionInvalidation, clearInternalProtectedQueries, sameInternalQueryIdentity, transitionInternalIdentity } from '../internalQueryCache'
import { computed, ref, shallowRef } from 'vue'

export interface InternalIdentity {
  accountId: string
  personId: string
  displayName: string
  grants: Array<{ departmentId: string | null; departmentType?: string | null; roleCode: string; dataScope: string }>
}

export interface WorkspaceCapabilities {
  allowedActions: string[]
  defaultWorkspace: string | null
}

export const enabled = isInternalApiEnabled({
  isDevelopment: import.meta.env.DEV,
  portalKey: 'bid',
  productionOptIn: import.meta.env.PROD && import.meta.env.VITE_BID_INTERNAL_API_ENABLED === 'true',
})

export const internalApiDisabledMessage = '当前投标门户未启用内部 API 服务；本页不会读取或写入演示数据。'

export const internalIntegrationEnabled = enabled

export const internalIdentity = ref<InternalIdentity | null>(null)

type WorkspaceCapabilitiesState =
  | { status: 'loading'; departmentId: string; controller: AbortController }
  | { status: 'ready'; departmentId: string; capabilities: WorkspaceCapabilities }
  | { status: 'error'; departmentId: string; message: string }

export function selectedBusinessDepartment(): string {
  try {
    return useBidBusinessContextStore().selectedDepartmentId
  } catch {
    // 未安装 Pinia 的纯函数测试不发送伪造目标；业务页面由上下文门禁保证先选择。
    return ''
  }
}

export const workspaceCapabilitiesState = shallowRef<WorkspaceCapabilitiesState | null>(null)

export const currentWorkspaceCapabilitiesState = computed(() => {
  const state = workspaceCapabilitiesState.value
  return state?.departmentId === selectedBusinessDepartment() ? state : null
})

export const workspaceCapabilities = computed(() => {
  const state = currentWorkspaceCapabilitiesState.value
  return state?.status === 'ready' ? state.capabilities : null
})

export function resetWorkspaceCapabilitiesState(): void {
  const current = workspaceCapabilitiesState.value
  if (current?.status === 'loading') current.controller.abort()
  workspaceCapabilitiesState.value = null
}

export const hasInternalSession = computed(() => internalIdentity.value !== null)

export function hasWorkspaceAction(action: string): boolean {
  return workspaceCapabilities.value?.allowedActions.includes(action) === true
}

export async function invalidateInternalSession(expectedIdentity: InternalIdentity | null): Promise<void> {
  const interaction = useSessionInteractionStore()
  if (!sameInternalQueryIdentity(expectedIdentity, internalIdentity.value)) return
  const revision = ++internalSessionLifecycle.revision
  internalSessionLifecycle.load = undefined
  interaction.checkingSession = false
  const previous = internalIdentity.value
  resetWorkspaceCapabilitiesState()
  await transitionInternalIdentity(previous, null, next => { internalIdentity.value = next }, () => revision === internalSessionLifecycle.revision)
  await clearInternalProtectedQueries()
  if (revision !== internalSessionLifecycle.revision) return
  interaction.sessionError = '登录状态已失效，请重新连接后端。'
  if (previous) broadcastInternalSessionInvalidation()
}

export const internalSessionLifecycle = { load: undefined as Promise<void> | undefined, revision: 0 }
