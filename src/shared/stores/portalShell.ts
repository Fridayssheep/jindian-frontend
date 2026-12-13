import { defineStore } from 'pinia'

/** 中性布局状态由各入口的 Pinia 实例隔离，不保存业务或会话数据。 */
export const usePortalShellStore = defineStore('portal-shell', {
  state: () => ({ collapsed: false }),
})
