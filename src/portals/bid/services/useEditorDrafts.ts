import { watch } from 'vue'
import { internalAuthorizationKey } from './internalTenderQueries'
import { editorDraftKey, useEditorDraftStore, type DraftStorage } from '../stores/editorDrafts'

export function useEditorDrafts() {
  const store = useEditorDraftStore()
  const ownerScope = internalAuthorizationKey()
  watch(internalAuthorizationKey, scope => store.setScope(scope), { immediate: true, flush: 'sync' })
  const active = () => internalAuthorizationKey() === ownerScope
  return {
    key: (kind: string, resource: string) => active() ? editorDraftKey(ownerScope, kind, resource) : '',
    read: (key: string, medium: DraftStorage) => active() ? store.read(key, medium) : null,
    write: (key: string, raw: string, medium: DraftStorage) => { if (active()) store.write(key, raw, medium) },
    remove: (key: string, medium: DraftStorage) => { if (active()) store.remove(key, medium) },
  }
}
