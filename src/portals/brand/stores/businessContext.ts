import { defineStore } from 'pinia'
import { ref } from 'vue'

/** 仅保存当前会话内的品牌部门选择；候选和主体只来自 Vue Query 的可信上下文。 */
export const useBrandBusinessContextStore = defineStore('brand-business-context', () => {
  const selectedDepartmentId = ref('')
  const selectionInvalid = ref(false)
  function select(next: string): void {
    selectedDepartmentId.value = next
    selectionInvalid.value = false
  }
  function invalidateSelection(): void {
    // 先标记失效再清选择，避免同步 watcher 把空选择误判为首次单候选并自动切换。
    selectionInvalid.value = true
    selectedDepartmentId.value = ''
  }
  function clear(): void {
    selectedDepartmentId.value = ''
    selectionInvalid.value = false
  }
  return { selectedDepartmentId, selectionInvalid, select, invalidateSelection, clear }
})
