<script setup lang="ts">
import { computed, watch } from 'vue'
import { useQuery } from 'vue-query'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { getInternalTenderTask } from '../../services/task/tenderTasks'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { type InternalTenderWorkTaskRow } from '../../services/task/tenderTaskTypes'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'

const route = useRoute()
const router = useRouter()
const taskId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const taskQuery = useQuery<InternalTenderWorkTaskRow, Error>({
  queryKey: computed(() => ['internal', 'tender', 'task-route-redirect', taskId.value, internalAuthorizationKey()]),
  queryFn: () => getInternalTenderTask(taskId.value),
  enabled: computed(() => hasInternalSession.value && Boolean(taskId.value)),
  retry: false,
})
const loading = computed(() => hasInternalSession.value && taskQuery.isFetching.value)
const errorMessage = computed(() => taskQuery.error.value instanceof Error ? taskQuery.error.value.message : '')

watch(() => taskQuery.data.value, task => {
  if (!task) return
  if (task.deleted || !task.caseId) {
    ElMessage.warning('该二级任务已不可用，请从我的任务列表重新选择。')
    void router.replace('/tasks')
    return
  }

  const requestedTab = route.query.taskTab
  const query = {
    taskId: task.taskId,
    ...(typeof requestedTab === 'string' && ['details', 'operations', 'complete', 'review'].includes(requestedTab)
      ? { taskTab: requestedTab }
      : {}),
  }
  void router.replace({ path: `/tenders/${encodeURIComponent(task.caseId)}`, query })
}, { immediate: true })

</script>

<template>
  <main class="task-route-redirect-page">
    <section class="panel task-route-redirect-card" aria-live="polite">
      <el-skeleton v-if="loading" :rows="3" animated />
      <el-result v-else-if="!hasInternalSession" icon="warning" title="需要登录" sub-title="登录后才能打开所属投标任务。" />
      <el-result v-else-if="errorMessage" icon="error" title="无法打开二级任务" :sub-title="errorMessage" />
      <el-result v-else icon="info" title="正在打开所属投标任务" sub-title="二级任务详情已移入一级任务右侧抽屉。" />
    </section>
  </main>
</template>

<style scoped lang="scss" src="./TaskRouteRedirectPage.scss"></style>
