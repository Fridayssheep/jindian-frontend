import { watch } from 'vue'
import { useLoginStore } from '../../../shared/stores/login'
import { useBrandFinanceWorkspaceStore } from '../stores/financeWorkspace'

/** 复用门户绑定的可信会话范围，授权变化时清空本地筛选。 */
export function useBrandFinanceWorkspace() {
  const store = useBrandFinanceWorkspaceStore()
  const login = useLoginStore()
  watch(() => login.authorizationKey, scope => store.setScope(scope), { immediate: true, flush: 'sync' })
  return store
}
