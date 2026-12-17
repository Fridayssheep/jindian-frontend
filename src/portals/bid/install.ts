import { createPortalQueryClient } from '../../shared/query/createPortalQueryClient'
import { installPortalPlugins } from '../../shared/bootstrap/installPortalPlugins'
import { registerInternalQueryClient } from './services/internalQueryCache'
import { initializeInternalSessionSync } from './services/identityaccess/session'
import { workspaceWith } from '../../shared/bootstrap/installWorkspace'

export default workspaceWith(async () => {
  const queryClient = createPortalQueryClient()
  registerInternalQueryClient(queryClient)
  const { router } = await import('./router')
  return {
    router,
    setup(app) {
      installPortalPlugins(app, router, queryClient)
      initializeInternalSessionSync()
    },
  }
})
