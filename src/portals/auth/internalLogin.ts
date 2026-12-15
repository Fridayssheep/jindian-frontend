import {
  getInternalIdentity,
  InternalAuthError,
  isUnauthenticated,
  loginInternalAccount,
} from '../../shared/services/internalSession'

function showMessage(element: HTMLElement, message: string): void {
  element.textContent = message
  element.hidden = !message
}

function showBidLogoutError(): void {
  const target = document.querySelector<HTMLElement>('[data-testid="logout-error"]')
  if (!target) return
  try {
    const message = sessionStorage.getItem('bid-logout-error') ?? ''
    sessionStorage.removeItem('bid-logout-error')
    showMessage(target, message)
  } catch {
    // 浏览器禁用存储时仍可正常校验会话和登录。
  }
}

function sessionErrorMessage(error: unknown): string {
  if (error instanceof InternalAuthError && error.code?.startsWith('PORTAL_')) return error.message
  return isUnauthenticated(error) ? '' : '无法验证内部会话，请检查认证服务后重试。'
}

export function bindInternalLogin(form: HTMLFormElement): void {
  const username = form.querySelector<HTMLInputElement>('#internal-username')
  const password = form.querySelector<HTMLInputElement>('#internal-password')
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')
  const status = form.querySelector<HTMLElement>('[role="status"]')
  const sessionError = form.querySelector<HTMLElement>('[data-session-error]')
  const loginError = form.querySelector<HTMLElement>('[data-login-error]')
  const destination = form.dataset.destination
  if (!username || !password || !submit || !status || !sessionError || !loginError || !destination) {
    throw new Error('登录表单缺少必要字段。')
  }
  const actionLabel = submit.textContent
  let navigating = false
  const enterPortal = () => {
    password.value = ''
    window.location.replace(destination)
    navigating = true
  }

  showBidLogoutError()
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const account = username.value.trim()
    if (submit.disabled || !account || !password.value) return
    showMessage(loginError, '')
    username.disabled = password.disabled = submit.disabled = true
    submit.textContent = '正在连接…'
    try {
      const identity = await loginInternalAccount(account, password.value)
      if (identity) enterPortal()
    } catch (error) {
      showMessage(loginError, error instanceof Error ? error.message : '登录失败，请重试。')
    } finally {
      if (!navigating) {
        username.disabled = password.disabled = submit.disabled = false
        submit.textContent = actionLabel
      }
    }
  })

  // 检查期间允许填写，但不能在旧会话结果返回前发出登录请求。
  void getInternalIdentity().then(identity => {
    if (identity) enterPortal()
  }).catch((error: unknown) => {
    showMessage(sessionError, sessionErrorMessage(error))
  }).finally(() => {
    status.hidden = true
    submit.disabled = navigating
  })
}
