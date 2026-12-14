import type { App } from 'vue'

// 聚合入口按当前 Astro 页选择安装器。独立构建直接使用各部门自己的安装器。
const installers = import.meta.glob<{ default: (app: App) => Promise<void> }>('../portals/*/install.ts')
export default async function install(app: App) {
  if (typeof document === 'undefined') return
  const portal = document.documentElement.dataset.workspace
  if (!portal) return
  const installer = installers[`../portals/${portal}/install.ts`]
  if (!installer) throw new Error(`未找到 ${portal} 工作区`)
  await (await installer()).default(app)
}
