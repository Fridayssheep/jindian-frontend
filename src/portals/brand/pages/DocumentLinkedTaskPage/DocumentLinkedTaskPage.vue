<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from 'vue-query'
import PageHeading from '../../../../shared/components/PageHeading/PageHeading.vue'
import ResourceState from '../../../../shared/components/ResourceState/ResourceState.vue'
import TaskNodeSummaryTable from '../../../../shared/components/tasks/TaskNodeSummaryTable/TaskNodeSummaryTable.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { statusLabel } from '../../../../shared/labels/statusCatalog'
import { useLoginStore } from '../../../../shared/stores/login'
import { useBrandBusinessContextStore } from '../../stores/businessContext'
import { getBrandPrimaryTask, type BrandPrimaryTaskDetail } from '../../services/primaryTaskAssistance'
import { getBrandTaskAssistance, type BrandTaskAssistance } from '../../services/taskAssistance'

const props = defineProps<{ level: 'primary' | 'work' }>()
const route = useRoute(), login = useLoginStore(), context = useBrandBusinessContextStore()
const id = computed(() => String(route.params.id || '').trim())
type LinkedTask = { primary: BrandPrimaryTaskDetail; work?: never } | { work: BrandTaskAssistance; primary?: never }
const query = useQuery<LinkedTask, Error>({
  queryKey: computed(() => ['brand', 'document-linked-task', login.authorizationKey, props.level, id.value]),
  queryFn: async ({ signal }) => props.level === 'primary'
    ? { primary: await getBrandPrimaryTask(id.value, signal) }
    : { work: await getBrandTaskAssistance(id.value, signal) },
  enabled: computed(() => Boolean(login.authenticated && context.selectedDepartmentId && id.value)),
  retry: false,
})
const primary = computed(() => query.error.value ? undefined : query.data.value?.primary)
const work = computed(() => query.error.value ? undefined : query.data.value?.work)
const primaryNodeSummaryRows = computed(() => (primary.value?.nodes || []).map((node: BrandPrimaryTaskDetail['nodes'][number]) => ({
  id: node.taskId,
  code: node.taskNumber,
  name: node.taskName,
  statusLabel: statusLabel('bid.tenderTask', node.status),
})))
const error = computed(() => query.error.value?.message || '')
</script>

<template>
  <section>
    <PageHeading :title="level === 'primary' ? '一级任务详情' : '二级任务详情'" />
    <ResourceState :loading="query.isLoading.value" :error="error" :empty="!primary && !work" empty-description="暂无可读取的任务资料" @retry="query.refetch.value()">
      <div class="panel" v-if="primary">
        <el-descriptions :column="2">
          <el-descriptions-item label="项目">{{ primary.summary.projectName }}</el-descriptions-item>
          <el-descriptions-item label="一级任务编号">{{ primary.summary.primaryTaskNumber }}</el-descriptions-item>
          <el-descriptions-item label="任务类型">{{ statusLabel('task.primaryTaskType', primary.summary.primaryTaskTypeCode) }}</el-descriptions-item>
          <el-descriptions-item label="任务状态">{{ statusLabel('task.primaryTask', primary.summary.primaryTaskStatus) }}</el-descriptions-item>
          <el-descriptions-item label="品牌">{{ primary.summary.brandNameSnapshot }}</el-descriptions-item>
          <el-descriptions-item label="运营中心">{{ primary.summary.operationsCenterNameSnapshot || '未指定' }}</el-descriptions-item>
        </el-descriptions>
        <h2>二级任务</h2>
        <TaskNodeSummaryTable :rows="primaryNodeSummaryRows" layout="detail" empty-text="暂无二级任务">
          <template #name="{ row }"><router-link :to="`/tasks/work/${encodeURIComponent(row.id)}`" custom v-slot="{ href, navigate }"><ActionButton tag="a" :href="href" @click="navigate">{{ row.name }}</ActionButton></router-link></template>
        </TaskNodeSummaryTable>
      </div>
      <div class="panel" v-else-if="work">
        <el-descriptions :column="2">
          <el-descriptions-item label="项目">{{ work.projectName }}</el-descriptions-item>
          <el-descriptions-item label="二级任务编号">{{ work.taskNumber }}</el-descriptions-item>
          <el-descriptions-item label="任务名称">{{ work.taskName }}</el-descriptions-item>
          <el-descriptions-item label="任务状态">{{ statusLabel('bid.tenderTask', work.taskStatus) }}</el-descriptions-item>
          <el-descriptions-item label="一级任务"><router-link :to="`/tasks/primary/${encodeURIComponent(work.sourceIdentity.primaryTaskId)}`" custom v-slot="{ href, navigate }"><ActionButton tag="a" :href="href" @click="navigate">查看一级任务</ActionButton></router-link></el-descriptions-item>
        </el-descriptions>
      </div>
    </ResourceState>
  </section>
</template>
