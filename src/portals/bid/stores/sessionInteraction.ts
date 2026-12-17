import { defineStore } from 'pinia'

/** 仅保存本入口的会话交互状态；身份与权限仍由后端会话提供。 */
export const useSessionInteractionStore = defineStore('bid-session-interaction', {
  state: () => ({
    checkingSession: false,
    loggingIn: false,
    logoutInProgress: false,
    logoutRedirecting: false,
    sessionError: '',
  }),
  getters: {
    busy: state => state.checkingSession || state.loggingIn || state.logoutInProgress || state.logoutRedirecting,
  },
})
