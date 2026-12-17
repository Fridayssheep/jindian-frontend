<script setup lang="ts">
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, unref } from 'vue'
import { useQuery } from 'vue-query'
import { useRouter } from 'vue-router'
import { currentWorkspaceCapabilitiesState, hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { listDispositionRequests, dispositionLabel, financeRequestError, type DispositionRequest } from '../../../services/financeDispositionApi'
import './TaskFinancialReviewLinks.scss'

const router = useRouter()
const authorizedDepartment = computed(() => {
  const state = currentWorkspaceCapabilitiesState.value
  if (hasInternalSession.value && state?.status === 'ready'
    && state.capabilities.allowedActions.includes('READ_FINANCE_DISPOSITION_QUEUE')) return state.departmentId
  return ''
})
const enabled = computed(() => Boolean(authorizedDepartment.value))
const requests = useQuery({
  queryKey: computed(() => ['internal', 'finance', 'disposition-requests', 'queue', internalAuthorizationKey(), authorizedDepartment.value] as const),
  queryFn: ({ queryKey }) => {
    const departmentId = queryKey[5]
    if (!departmentId || departmentId !== authorizedDepartment.value) throw new DOMException('办理部门已变化', 'AbortError')
    return listDispositionRequests()
  },
  enabled,
  retry: false,
})
const rows = computed<DispositionRequest[]>(() => (requests.data.value || []).filter((row: DispositionRequest) => row.allowedActions.some(action => ['APPROVE', 'CONFIRM', 'RETURN'].includes(action))))
</script>

<template>
  <section v-if="enabled && (rows.length || requests.error.value)" class="task-financial-review-links" data-testid="task-financial-review-links">
    <h3>任务待审核事项</h3>
    <el-alert v-if="requests.error.value" type="error" :title="financeRequestError(requests.error.value, '任务待审核事项加载失败')" :closable="false"><ActionButton @click="unref(requests.refetch)()">重试</ActionButton></el-alert>
    <ul v-else><li v-for="row in rows" :key="row.id"><span>{{ row.taskName || '关联任务' }} · {{ row.code === 'EXEMPT_INCOME' ? '已入账委托金减免' : dispositionLabel(row.code) }} · {{ dispositionLabel(row.state) }}</span><ActionButton @click="router.push({ path: `/tasks/${encodeURIComponent(row.taskId)}`, query: { taskTab: 'review' } })">查看任务审核</ActionButton></li></ul>
  </section>
</template>
