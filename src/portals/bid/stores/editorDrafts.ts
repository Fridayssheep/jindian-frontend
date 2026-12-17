import { defineStore } from 'pinia'

export type DraftStorage = 'local' | 'session'
export function editorDraftKey(scope: string, kind: string, resource: string): string {
  return scope && scope !== 'anonymous' ? `bid:editor-draft:v2:${JSON.stringify([scope, kind, resource])}` : ''
}
function storage(kind: DraftStorage) { return kind === 'local' ? localStorage : sessionStorage }

/** 草稿快照独立于表单与服务端缓存；沿用原存储介质，不恢复无范围的历史键。 */
export const useEditorDraftStore = defineStore('bid-editor-drafts', {
  state: () => ({ scope: '', snapshots: {} as Record<string, string>, removed: {} as Record<string, boolean> }),
  actions: {
    setScope(scope: string) {
      if (this.scope === scope) return
      this.snapshots = {}
      this.removed = {}
      this.scope = scope
    },
    owns(key: string) {
      if (!key || !this.scope || this.scope === 'anonymous') return false
      if (!key.startsWith('bid:editor-draft:v2:')) return false
      try { return JSON.parse(key.slice('bid:editor-draft:v2:'.length))[0] === this.scope } catch { return false }
    },
    remember(id: string, raw: string) {
      this.snapshots[id] = raw
      const keys = Object.keys(this.snapshots)
      if (keys.length > 32) delete this.snapshots[keys[0]!]
    },
    read(key: string, medium: DraftStorage): string | null {
      const id = `${medium}:${key}`
      if (!this.owns(key) || this.removed[id]) return null
      if (this.snapshots[id]) return this.snapshots[id]
      try {
        const raw = storage(medium).getItem(key)
        if (raw) { JSON.parse(raw); this.remember(id, raw) }
        return raw
      } catch { return null }
    },
    write(key: string, raw: string, medium: DraftStorage) {
      if (!this.owns(key)) return
      JSON.parse(raw)
      const id = `${medium}:${key}`
      delete this.removed[id]
      this.remember(id, raw)
      storage(medium).setItem(key, raw)
    },
    remove(key: string, medium: DraftStorage) {
      if (!this.owns(key)) return
      const id = `${medium}:${key}`
      delete this.snapshots[id]
      this.removed[id] = true
      try { storage(medium).removeItem(key) } catch { /* 不阻断已成功的后端保存，本入口不再恢复该草稿。 */ }
    },
  },
})
