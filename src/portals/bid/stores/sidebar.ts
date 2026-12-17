import { defineStore } from 'pinia'

function saved(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function persist(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* 存储不可用时仍允许本次交互。 */ }
}
const clamp = (value: number) => Math.min(336, Math.max(168, value))

export const useSidebarStore = defineStore('bid-sidebar', {
  state: () => {
    const storedWidth = Number(saved('sidebar-width'))
    return {
      collapsed: saved('sidebar-collapsed') === 'true',
      sidebarWidth: clamp(Number.isFinite(storedWidth) && storedWidth > 0 ? storedWidth : 208),
      openGroup: '',
    }
  },
  actions: {
    toggleSidebar() {
      this.collapsed = !this.collapsed
      persist('sidebar-collapsed', String(this.collapsed))
    },
    saveWidth(value: number) {
      this.sidebarWidth = clamp(value)
      persist('sidebar-width', String(this.sidebarWidth))
    },
    syncViewport(compact: boolean) {
      this.collapsed = compact || saved('sidebar-collapsed') === 'true'
    },
  },
})
