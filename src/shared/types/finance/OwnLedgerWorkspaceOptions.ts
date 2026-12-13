import type { Ref } from 'vue'
import type { OwnLedgerApi } from './OwnLedgerApi'
import type { BrandTaskAssistance } from './OwnLedgerAssistance'
import type { BusinessContext } from '../identityaccess/businessContext'
import type { InternalIdentity } from '../../services/internalSession'
import type { OwnLedgerWorkspaceState } from '../../composable/finance/ownLedgerWorkspaceState'

export interface OwnLedgerWorkspaceOptions {
  api: OwnLedgerApi
  routePrefix: string
  cacheKey: string
  writeBlockedReason?: () => string
  workspace: OwnLedgerWorkspaceState
  getTaskAssistance: (id: string, signal?: AbortSignal) => Promise<BrandTaskAssistance>
  context: {
    identityQuery: { data: Readonly<Ref<InternalIdentity | undefined>> }
    contextsQuery: {
      isLoading: Readonly<Ref<boolean>>
      error: Readonly<Ref<unknown>>
      refetch: Readonly<Ref<() => Promise<unknown>>>
    }
    selectedContext: Readonly<Ref<BusinessContext | null>>
  }
}
