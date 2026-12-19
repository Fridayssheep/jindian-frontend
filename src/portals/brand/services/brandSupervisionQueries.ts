import { computed } from 'vue'
import type { QueryClient } from 'vue-query'
import { useBrandBusinessContext } from '../composable/identityaccess/useBrandBusinessContext'
import { brandSupervisionKeys } from './brandSupervision'
import type { BrandSupervisionSnapshot, BrandSupervisionTask } from './brandSupervisionModel'

/** 使用可信品牌部门与主体范围，不另建身份或品牌缓存。 */
export function useBrandSupervisionScope() {
  const { identity, selectedContext } = useBrandBusinessContext()
  const scope = computed(() => identity.value && selectedContext.value ? JSON.stringify([
    identity.value.accountId,
    selectedContext.value.departmentId,
    selectedContext.value.subjectId,
    selectedContext.value.departmentVersion,
    selectedContext.value.linkVersion,
    selectedContext.value.subjectVersion,
  ]) : '')
  return {
    scope,
    brandName: computed(() => selectedContext.value?.subjectName || '当前品牌'),
    enabled: computed(() => Boolean(scope.value)),
  }
}
export function cacheBrandSupervisionSnapshot(client: QueryClient, scope: string, result: BrandSupervisionSnapshot, actor?: string) {
  client.setQueryData(brandSupervisionKeys.detail(scope, result.task.id, actor), result)
  const list = client.getQueryData<BrandSupervisionTask[]>(brandSupervisionKeys.list(scope))
  if (list) client.setQueryData(brandSupervisionKeys.list(scope), list.map(task => task.id === result.task.id ? result.task : task))
}
