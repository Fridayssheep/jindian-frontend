<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from 'vue-query'
import TaskOverview from '../../../../../shared/components/tasks/TaskOverview/TaskOverview.vue'
import SecondaryTaskTable from '../../../../../shared/components/tasks/SecondaryTaskTable/SecondaryTaskTable.vue'
import ParticipantCards from '../../../../../shared/components/participants/ParticipantCards/ParticipantCards.vue'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import type { PrimaryTaskTypeCode, PrimaryTaskTypeOption, SecondaryTaskNode, SecondaryTaskTypeOption, TaskDisplaySnapshot, TaskQueryResult, TaskTemplateOption, TaskTemplateVersionSnapshot } from '../../../../../shared/types/tasks/TaskTemplateContract'
import { taskTemplateMockAdapter as adapter, taskTemplateMockKeys as keys } from '../../../services/taskTemplateMockAdapter'

/** 开发接入样例，不注册业务路由，不创建任务或调用资金接口。 */
const isDevelopment = import.meta.env.DEV
const type = ref<PrimaryTaskTypeCode>('TENDER')
const selectedTemplateId = ref('')
const unrecorded = ref(false)
watch(type, () => { selectedTemplateId.value = '' }, { flush: 'sync' })
const options = { retry: false, staleTime: 30_000, cacheTime: 300_000 }
const types = useQuery<TaskQueryResult<PrimaryTaskTypeOption[]>, Error>({ queryKey: keys.types, queryFn: () => adapter.listPrimaryTypes(), enabled: isDevelopment, ...options })
const secondary = useQuery<TaskQueryResult<SecondaryTaskTypeOption[]>, Error>({ queryKey: computed(() => keys.secondaryTypes(type.value)), queryFn: () => adapter.listSecondaryTypes(type.value), enabled: isDevelopment, ...options })
const templates = useQuery<TaskQueryResult<TaskTemplateOption[]>, Error>({ queryKey: computed(() => keys.templates(type.value)), queryFn: () => adapter.listTemplates(type.value), enabled: isDevelopment, ...options })
const selected = computed(() => templates.data.value?.data.find((item: TaskTemplateOption) => item.templateId === selectedTemplateId.value)?.publishedVersion ?? null)
const template = useQuery<TaskQueryResult<TaskTemplateVersionSnapshot>, Error>({ queryKey: computed(() => keys.version(type.value, selected.value)),
  queryFn: () => {
    if (!selected.value) throw new Error('请先选择模板版本')
    return adapter.getTemplateVersion(type.value, selected.value)
  }, enabled: computed(() => isDevelopment && !!selected.value), ...options })
const id = computed(() => `mock-${type.value}-${unrecorded.value ? 'unrecorded' : 'v1'}`)
const task = useQuery<TaskDisplaySnapshot, Error>({ queryKey: computed(() => keys.task(id.value)), queryFn: () => adapter.getTask(id.value), enabled: isDevelopment, ...options })
const nodes = computed<SecondaryTaskNode[]>(() => task.data.value?.nodes ?? [])
const secondaryNames = computed(() => secondary.data.value?.data.map((item: SecondaryTaskTypeOption) => item.taskName).join('、') || '暂无可用类型')
const queries = [types, secondary, templates, template, task]
const error = computed(() => queries.map(query => query.error.value).find(Boolean)?.message ?? '')
const loading = computed(() => queries.some(query => query.isFetching.value))
function retry() { for (const query of queries) if (query.error.value) void query.refetch.value() }
</script>

<template>
  <section v-if="isDevelopment" data-testid="task-template-preview">
    <p>{{ task.data.value?.source.label || '开发模拟数据 · 只读展示' }}</p>
    <el-select v-model="type" aria-label="一级任务类型">
      <el-option v-for="item in types.data.value?.data" :key="item.code" :label="item.name" :value="item.code" :disabled="!item.allowedActions.includes('SELECT')" />
    </el-select>
    <el-select v-model="selectedTemplateId" clearable aria-label="新任务模板" placeholder="选择模拟模板">
      <el-option v-for="item in templates.data.value?.data" :key="item.templateId" :value="item.templateId" :label="item.name" :disabled="!item.publishedVersion || !item.allowedActions.includes('SELECT')" />
    </el-select>
    <el-checkbox v-model="unrecorded">查看模板版本未记录的历史任务</el-checkbox>
    <ResourceState :loading="loading" :error="error" :empty="!task.data.value" @retry="retry">
      <p>可用二级类型：{{ secondaryNames }}</p>
      <p v-if="template.data.value" data-testid="selected-template-version">新选择版本：v{{ template.data.value.data.versionNo }}；包含 {{ template.data.value.data.steps.length }} 个模板节点</p>
      <template v-if="task.data.value">
        <p data-testid="bound-template-version">已有任务版本：{{ task.data.value.summary.template ? `v${task.data.value.summary.template.versionNo}` : '未记录' }}（选择新模板不会改写）</p>
        <TaskOverview v-bind="task.data.value.summary.overview">
          <template #responsible><span>任务负责人</span><strong>{{ task.data.value.summary.responsibleName || '未提供' }}</strong></template>
        </TaskOverview>
        <ParticipantCards :items="task.data.value.participants" />
        <SecondaryTaskTable :rows="nodes">
          <template #status-detail="{ row }"><span v-for="item in row.unavailableActions" :key="item.action">{{ item.reason }}</span></template>
        </SecondaryTaskTable>
      </template>
    </ResourceState>
  </section>
  <p v-else>任务模板模拟预览仅在开发环境可用。</p>
</template>
