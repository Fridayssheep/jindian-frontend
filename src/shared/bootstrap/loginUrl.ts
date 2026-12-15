/** 使用当前 Astro 文档给出的部门登录页，独立部署仍保留原有的 /login.html。 */
export function redirectToLogin(): void {
  window.location.replace(document.documentElement.dataset.loginUrl || '/login.html')
}
