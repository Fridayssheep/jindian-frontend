import type { App } from 'vue'
import { createPinia } from 'pinia'
import type { Router } from 'vue-router'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import '../styles/buttons.scss'
import { VueQueryPlugin, type QueryClient } from 'vue-query'

/** 只安装共同插件；路由、客户端和会话初始化由各门户提供。 */
export function installPortalPlugins(app: App, router: Router, queryClient: QueryClient) {
  return app.use(createPinia()).use(VueQueryPlugin, { queryClient }).use(ElementPlus, { locale: zhCn }).use(router)
}
