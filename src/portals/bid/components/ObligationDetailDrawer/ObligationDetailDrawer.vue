<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import ObligationDetailView from '../../../../shared/components/finance/ObligationDetailView/ObligationDetailView.vue'
import { useObligationDetail } from '../../../../shared/composable/finance/useObligationDetail'
import type { ObligationDetailSummary } from '../../../../shared/types/finance/SystemLedger'
import { getInternalFinanceObligation } from '../../services/finance/obligations'
import { hasInternalSession, internalIdentity } from '../../services/identityaccess/sessionScope'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { listOrganizationDepartments, listOrganizationPersons, type OrganizationPerson } from '../../services/organizationApi'
const props = withDefaults(defineProps<{ modelValue: boolean; obligationId: string; summary?: ObligationDetailSummary | null }>(), { summary: null })
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const router = useRouter()
const model = useObligationDetail(props, {
  enabled: hasInternalSession, authorizationKey: computed(internalAuthorizationKey), cacheKey: 'internal',
  adapter: {
    readDetail: getInternalFinanceObligation,
    readDirectory: async (departmentId, actorIds) => {
      const [departments, actorNames] = await Promise.all([listOrganizationDepartments('').catch(() => []), resolveActorNames(departmentId, actorIds)])
      return { departmentName: departments.find(item => item.departmentId === departmentId)?.departmentName || '', actorNames }
    },
    openTask: id => { void router.push(`/tasks/${encodeURIComponent(id)}`) },
    openRequest: id => { void router.push(`/finance/payment-requests/${encodeURIComponent(id)}`) },
    openSuccessor: id => { void router.push(`/finance/obligations/${encodeURIComponent(id)}`) },
  },
})
async function resolveActorNames(deptId: string, ids: string[]): Promise<Record<string, string>> {
  const unresolved = new Set(ids)
  const names: Record<string, string> = {}
  const current = internalIdentity.value
  if (current?.accountId && unresolved.has(current.accountId) && current.displayName.trim()) {
    names[current.accountId] = current.displayName.trim()
    unresolved.delete(current.accountId)
  }
  if (!deptId || !unresolved.size) return names

  try {
    let page = 1
    let total = Number.POSITIVE_INFINITY
    let loaded = 0
    while (loaded < total && unresolved.size) {
      const result = await listOrganizationPersons(deptId, '', page, 100)
      const people: OrganizationPerson[] = result.results.items
      for (const person of people) {
        if (person.accountId && unresolved.has(person.accountId) && person.displayName.trim()) {
          names[person.accountId] = person.displayName.trim()
          unresolved.delete(person.accountId)
        }
      }
      loaded += people.length
      total = result.results.total
      if (!people.length) break
      page += 1
    }
  } catch {
    // Directory access is optional for historical labels; never expose account IDs as names.
  }
  return names
}
</script>
<template><ObligationDetailView :model="model" :model-value="modelValue" :summary="summary" @update:model-value="emit('update:modelValue', $event)" /></template>
