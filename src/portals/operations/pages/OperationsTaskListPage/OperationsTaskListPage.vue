<script setup lang="ts">
import { ListSearchPanel, useListSearch, type SearchField } from '../../../../shared/search'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PageHeading from '../../../../shared/components/PageHeading/PageHeading.vue'
import ResourceState from '../../../../shared/components/ResourceState/ResourceState.vue'
import { statusLabel } from '../../../../shared/labels/statusCatalog'
import { useOperationsTasks } from '../../services/operationsQueries'

const router = useRouter()
const fields = [
  { key: 'keyword', type: 'text', label: '关键词', placeholder: '任务编号、任务或项目名称', maxLength: 100 },
] satisfies readonly SearchField[]
const search = useListSearch({ fields, pagination: { defaultPageSize: 20, pageSizes: [20] } })
const { draft, applied, errors, page } = search
const keyword = computed(() => String(applied.value.keyword ?? ''))
const tasks = useOperationsTasks(keyword, page)
const error = computed(() => tasks.error.value instanceof Error ? tasks.error.value.message : '')
</script>
<template>
  <section class="operations-real-list">
    <PageHeading title="监理任务"><el-button :loading="tasks.isFetching.value" @click="tasks.refetch.value()">刷新任务</el-button></PageHeading>
    <el-alert title="当前显示后端授权范围内的监理任务。监理任务由管理员创建；运营负责人可查看并确认已有品牌代付申请。" type="info" :closable="false" />
    <ListSearchPanel namespace="operations-tasks" :fields="fields"
      :draft="draft" :applied="applied" :errors="errors"
      @edit="search.edit" @query="search.apply" @reset="search.reset" @clear="search.clear" />
    <ResourceState :loading="tasks.isLoading.value" :error="error" @retry="tasks.refetch.value()">
      <el-table :data="tasks.data.value?.items || []" empty-text="当前授权范围内暂无监理任务，请联系管理员核对项目及任务配置。">
        <el-table-column prop="task.code" label="任务编号" min-width="160" />
        <el-table-column prop="name" label="监理任务" min-width="220" />
        <el-table-column prop="project.name" label="项目" min-width="180" />
        <el-table-column label="业务状态" min-width="100"><template #default="{ row }">{{ statusLabel('operations.task', row.task.status) }}</template></el-table-column>
        <el-table-column label="财务结案" min-width="100"><template #default="{ row }">{{ statusLabel('operations.financeClose', row.task.financeCloseStatus) }}</template></el-table-column>
        <el-table-column label="操作" width="120"><template #default="{ row }"><TableRowActions><ActionButton v-if="row.allowedActions.includes('READ')"   @click="router.push(`/supervision/${encodeURIComponent(row.task.id)}`)">查看任务</ActionButton></TableRowActions></template></el-table-column>
      </el-table>
      <el-pagination :current-page="page" :page-size="20" :total="tasks.data.value?.total || 0" layout="total, prev, pager, next" @current-change="page = $event" />
    </ResourceState>
  </section>
</template>
<style scoped lang="scss" src="./OperationsTaskListPage.scss"></style>
