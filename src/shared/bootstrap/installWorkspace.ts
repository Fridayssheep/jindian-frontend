import type { App } from 'vue'
import type { Router } from 'vue-router'
import { installPortalPlugins } from './installPortalPlugins'
import { createPortalQueryClient } from '../query/createPortalQueryClient'

// Hash 路由依赖浏览器地址，仅在 Astro 挂载业务组件时初始化。
export function workspaceWith(loadRouter: () => Promise<{ router: Router; setup?: (app: App) => void }>) {
  return async (app: App): Promise<void> => {
    if (typeof window === 'undefined') return
    const workspace = await loadRouter()
    if (workspace.setup) workspace.setup(app)
    else installPortalPlugins(app, workspace.router, createPortalQueryClient())
  }
}
