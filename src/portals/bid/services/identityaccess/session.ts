import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { broadcastInternalSessionInvalidation, clearInternalProtectedQueries, subscribeToInternalSessionInvalidation, transitionInternalIdentity } from '../internalQueryCache'
import { api, csrfHeaders } from '../http/client'
import { ApiError } from '../http/errors'
import {
  enabled,
  internalApiDisabledMessage,
  internalIdentity,
  internalSessionLifecycle,
  currentWorkspaceCapabilitiesState,
  resetWorkspaceCapabilitiesState,
  selectedBusinessDepartment,
  workspaceCapabilitiesState,
} from './sessionScope'
import type { InternalIdentity, WorkspaceCapabilities } from './sessionScope'

export interface InternalEntrustmentDefaults {
  contactPhone: string | null
  departments: Array<{ departmentId: string; departmentCode: string; departmentName: string }>
}

export function getInternalEntrustmentDefaults(): Promise<InternalEntrustmentDefaults> {
  return api<InternalEntrustmentDefaults>('/auth/me/entrustment-defaults')
}

function getInternalWorkspaceCapabilities(departmentId: string, signal: AbortSignal): Promise<WorkspaceCapabilities> {
  const path = departmentId
    ? `/auth/me/workspace-capabilities?selectedDepartmentId=${encodeURIComponent(departmentId)}`
    : '/auth/me/workspace-capabilities'
  return api<WorkspaceCapabilities>(path, { signal })
}

function formatWorkspaceCapabilitiesError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim()
  return '无法加载工作区权限能力，请稍后重试。'
}

async function loadWorkspaceCapabilities(revision: number): Promise<() => void> {
  const departmentId = selectedBusinessDepartment()
  const previous = workspaceCapabilitiesState.value
  if (previous?.status === 'loading') previous.controller.abort()
  const pending = { status: 'loading' as const, departmentId, controller: new AbortController() }
  workspaceCapabilitiesState.value = pending
  const isCurrent = () => revision === internalSessionLifecycle.revision && currentWorkspaceCapabilitiesState.value === pending
  try {
    const capabilities = await getInternalWorkspaceCapabilities(departmentId, pending.controller.signal)
    return () => {
      if (isCurrent()) workspaceCapabilitiesState.value = { status: 'ready', departmentId, capabilities }
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error
    return () => {
      if (isCurrent()) workspaceCapabilitiesState.value = { status: 'error', departmentId, message: formatWorkspaceCapabilitiesError(error) }
    }
  }
}

async function publishAuthenticatedIdentity(identity: InternalIdentity, revision: number): Promise<void> {
  const publishCapabilities = await loadWorkspaceCapabilities(revision)
  if (revision !== internalSessionLifecycle.revision) return
  await transitionInternalIdentity(internalIdentity.value, identity, next => {
    if (next) publishCapabilities()
    internalIdentity.value = next
  }, () => revision === internalSessionLifecycle.revision)
}

let stopSessionInvalidationListener: (() => void) | undefined

export async function refreshInternalSession(): Promise<void> {
  const interaction = useSessionInteractionStore()
  if (!enabled) return
  if (!internalSessionLifecycle.load) {
    interaction.checkingSession = true
    const revision = internalSessionLifecycle.revision
    let load!: Promise<void>
    load = api<InternalIdentity>('/auth/me')
      .then(async identity => {
        if (revision !== internalSessionLifecycle.revision) return
        await publishAuthenticatedIdentity(identity, revision)
        if (revision === internalSessionLifecycle.revision) interaction.sessionError = ''
      })
      .catch(async error => {
        if (revision !== internalSessionLifecycle.revision) return
        resetWorkspaceCapabilitiesState()
        await transitionInternalIdentity(internalIdentity.value, null, next => { internalIdentity.value = next }, () => revision === internalSessionLifecycle.revision)
        if (revision !== internalSessionLifecycle.revision) return
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) interaction.sessionError = ''
        else interaction.sessionError = (error as Error).message
      })
      .finally(() => {
        if (internalSessionLifecycle.load === load) {
          internalSessionLifecycle.load = undefined
          interaction.checkingSession = false
        }
      })
    internalSessionLifecycle.load = load
  }
  await internalSessionLifecycle.load
}

export async function refreshWorkspaceCapabilities(): Promise<void> {
  if (!enabled || !internalIdentity.value) return
  const revision = internalSessionLifecycle.revision
  try {
    const publishCapabilities = await loadWorkspaceCapabilities(revision)
    publishCapabilities()
  } catch (error) {
    // HTTP 统一处理有效请求的 401，会同步作废当前会话。
    if (!(error instanceof ApiError && error.status === 401)) throw error
  }
}

async function handleRemoteSessionInvalidation(): Promise<void> {
  const interaction = useSessionInteractionStore()
  const revision = ++internalSessionLifecycle.revision
  internalSessionLifecycle.load = undefined
  interaction.checkingSession = false
  resetWorkspaceCapabilitiesState()
  await transitionInternalIdentity(internalIdentity.value, null, next => { internalIdentity.value = next }, () => revision === internalSessionLifecycle.revision)
  await clearInternalProtectedQueries()
  if (revision !== internalSessionLifecycle.revision) return
  interaction.sessionError = ''
  await refreshInternalSession()
}

export function initializeInternalSessionSync(): void {
  if (!enabled || stopSessionInvalidationListener) return
  stopSessionInvalidationListener = subscribeToInternalSessionInvalidation(() => { void handleRemoteSessionInvalidation() })
}

export async function loginInternal(username: string, password: string): Promise<void> {
  const interaction = useSessionInteractionStore()
  if (!enabled) throw new Error(internalApiDisabledMessage)
  if (interaction.loggingIn) throw new Error('正在登录，请稍候。')
  interaction.loggingIn = true
  const revision = ++internalSessionLifecycle.revision
  try {
    internalSessionLifecycle.load = undefined
    interaction.checkingSession = false
    interaction.sessionError = ''
    resetWorkspaceCapabilitiesState()
    await transitionInternalIdentity(internalIdentity.value, null, next => { internalIdentity.value = next }, () => revision === internalSessionLifecycle.revision)
    await clearInternalProtectedQueries()
    if (revision !== internalSessionLifecycle.revision) throw new Error('登录状态已变化，请重新连接后端。')
    broadcastInternalSessionInvalidation()
    const headers = await csrfHeaders()
    headers['Content-Type'] = 'application/json'
    await api('/auth/login', { method: 'POST', headers, body: JSON.stringify({ username, password }) })
    const identity = await api<InternalIdentity>('/auth/me')
    if (revision !== internalSessionLifecycle.revision) throw new Error('登录状态已变化，请重新连接后端。')
    await publishAuthenticatedIdentity(identity, revision)
    if (revision !== internalSessionLifecycle.revision) throw new Error('登录状态已变化，请重新连接后端。')
    broadcastInternalSessionInvalidation()
  } catch (error) {
    if (revision === internalSessionLifecycle.revision) interaction.sessionError = error instanceof Error ? error.message : '登录失败，请稍后重试。'
    throw error
  } finally {
    interaction.loggingIn = false
  }
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export async function changeInternalPassword(payload: ChangePasswordPayload): Promise<void> {
  const headers = await csrfHeaders()
  headers['Content-Type'] = 'application/json'
  await api<void>('/auth/me/password', {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  }, 'void')
}

export async function logoutInternal(): Promise<void> {
  const interaction = useSessionInteractionStore()
  if (!enabled || interaction.logoutInProgress) return
  interaction.logoutInProgress = true
  try {
    const revision = ++internalSessionLifecycle.revision
    internalSessionLifecycle.load = undefined
    interaction.checkingSession = false
    resetWorkspaceCapabilitiesState()
    await transitionInternalIdentity(internalIdentity.value, null, next => { internalIdentity.value = next }, () => revision === internalSessionLifecycle.revision)
    await clearInternalProtectedQueries()
    interaction.sessionError = ''
    broadcastInternalSessionInvalidation()
    try {
      await api('/auth/logout', { method: 'POST', headers: { ...(await csrfHeaders()) } })
    } catch (error) {
      if (!(error instanceof ApiError && (error.status === 401 || error.status === 403))) {
        if (revision === internalSessionLifecycle.revision) await refreshInternalSession()
        broadcastInternalSessionInvalidation()
        throw error
      }
    }
    const completedLogoutRevision = ++internalSessionLifecycle.revision
    internalSessionLifecycle.load = undefined
    resetWorkspaceCapabilitiesState()
    await transitionInternalIdentity(internalIdentity.value, null, next => { internalIdentity.value = next }, () => completedLogoutRevision === internalSessionLifecycle.revision)
    await clearInternalProtectedQueries()
    interaction.sessionError = ''
    broadcastInternalSessionInvalidation()
  } finally {
    interaction.logoutInProgress = false
  }
}
