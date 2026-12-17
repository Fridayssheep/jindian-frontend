import { accessToken, getPartnerSession, logout, publicPath, type PartnerSession } from '../../services/public/partnerAuth'
import { bindPartnerCatalog } from './partnerCatalog'

function resolveRoute() {
  if (location.pathname.replace(/\/$/, '') !== publicPath('').replace(/\/$/, '')) return
  if (!/^#\/projects\/?(?:\?|$)/.test(location.hash)) {
    history.replaceState(null, '', `${location.pathname}${location.search}#/projects`)
  }
}

export async function openDirectory(root: HTMLElement) {
  if (!accessToken()) return location.replace(publicPath('login.html'))
  resolveRoute()
  window.addEventListener('hashchange', resolveRoute)

  const message = root.querySelector<HTMLElement>('.public-session-message')!
  const account = root.querySelector<HTMLElement>('.public-session-bar span')!
  const signOut = root.querySelector<HTMLButtonElement>('.public-session-bar button')!
  let identity: PartnerSession
  try {
    identity = (await getPartnerSession()).data
    if (!identity || typeof identity.displayName !== 'string' || !Array.isArray(identity.capabilities)) {
      return logout()
    }
  } catch {
    message.setAttribute('role', 'alert')
    message.textContent = '当前合作方会话不可用，正在返回登录页。'
    return logout()
  }
  account.textContent = `合作方会话：${identity.displayName}`
  account.hidden = signOut.hidden = false
  signOut.addEventListener('click', logout)

  if (new URLSearchParams(location.search).get('mode') === 'demo') {
    message.textContent = '正在加载合成示例…'
    const module = await import('./demoCatalog').catch(() => null)
    if (!module) {
      message.setAttribute('role', 'alert')
      message.textContent = '合成示例加载失败，请刷新页面重试。'
      return
    }
    message.replaceWith(root.querySelector<HTMLTemplateElement>('#demo-catalog')!.content)
    module.bindDemoCatalog(root)
    return
  }
  if (!identity.capabilities.includes('PROJECT_SEARCH')) {
    message.setAttribute('role', 'alert')
    message.textContent = '当前合作方没有项目查询权限。'
    return
  }
  message.replaceWith(root.querySelector<HTMLTemplateElement>('#partner-catalog')!.content)
  bindPartnerCatalog(root)
}
