import type { QueryClient } from 'vue-query'

export interface InternalQueryIdentity {
  accountId: string
  personId: string
  displayName: string
  grants: Array<{ departmentId: string | null; departmentType?: string | null; roleCode: string; dataScope: string }>
}

const INTERNAL_QUERY_PREFIX = ['internal'] as const
export const projectLibraryQueryPrefix = ['internal', 'projects', 'library'] as const
const INTERNAL_SESSION_CHANNEL = 'jindian-internal-session'
const INTERNAL_SESSION_INVALIDATION = 'identity-invalidated'
let internalQueryClient: QueryClient | undefined
let internalSessionChannel: BroadcastChannel | undefined
const invalidationListeners = new Set<() => void>()

export function registerInternalQueryClient(queryClient: QueryClient): void {
  internalQueryClient = queryClient
}

export async function invalidateInternalProjectLibrary(): Promise<void> {
  await internalQueryClient?.invalidateQueries(projectLibraryQueryPrefix)
}

export async function clearInternalProtectedQueries(): Promise<void> {
  if (!internalQueryClient) return
  await internalQueryClient.cancelQueries(INTERNAL_QUERY_PREFIX)
  internalQueryClient.removeQueries(INTERNAL_QUERY_PREFIX)
}

function getInternalSessionChannel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === 'undefined') return undefined
  if (!internalSessionChannel) {
    internalSessionChannel = new BroadcastChannel(INTERNAL_SESSION_CHANNEL)
    internalSessionChannel.addEventListener('message', event => {
      if (event.data?.type !== INTERNAL_SESSION_INVALIDATION) return
      for (const listener of invalidationListeners) listener()
    })
  }
  return internalSessionChannel
}

export function subscribeToInternalSessionInvalidation(listener: () => void): () => void {
  const channel = getInternalSessionChannel()
  if (!channel) return () => undefined
  invalidationListeners.add(listener)
  return () => {
    invalidationListeners.delete(listener)
    if (invalidationListeners.size === 0 && internalSessionChannel) {
      internalSessionChannel.close()
      internalSessionChannel = undefined
    }
  }
}

/** Sends a fixed invalidation signal only; identity and business data stay in memory/on the server. */
export function broadcastInternalSessionInvalidation(): void {
  getInternalSessionChannel()?.postMessage({ type: INTERNAL_SESSION_INVALIDATION })
}

function authorizationFingerprint(identity: InternalQueryIdentity | null): string {
  if (!identity) return ''
  const grants = identity.grants
    .map(grant => `${grant.departmentType ?? ''}\u0000${grant.departmentId ?? ''}\u0000${grant.roleCode}\u0000${grant.dataScope}`)
    .sort()
  return JSON.stringify([identity.accountId, identity.personId, grants])
}

export function sameInternalQueryIdentity(left: InternalQueryIdentity | null, right: InternalQueryIdentity | null): boolean {
  return authorizationFingerprint(left) === authorizationFingerprint(right)
}

export async function transitionInternalIdentity(
  previous: InternalQueryIdentity | null,
  next: InternalQueryIdentity | null,
  publish: (identity: InternalQueryIdentity | null) => void,
  isCurrent: () => boolean = () => true,
): Promise<void> {
  if (!sameInternalQueryIdentity(previous, next)) {
    // Disable protected queries before clearing so observers cannot render the old identity's data.
    publish(null)
    await clearInternalProtectedQueries()
    if (next !== null && isCurrent()) publish(next)
    return
  }
  if (isCurrent()) publish(next)
}

export function shouldInvalidateInternalSession(status: number): boolean {
  return status === 401
}
