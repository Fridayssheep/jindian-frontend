<script setup lang="ts">
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, ref, watch } from 'vue'
import { useQuery } from 'vue-query'
import { findInternalProjectCandidates, listInternalProjectLibrary } from '../../services/foundation/projects'
import { hasInternalSession, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { type InternalTenderDictionaryItem } from '../../services/tender/entrustments'
import { internalAuthorizationKey, useInternalTenderDictionaryQuery } from '../../services/internalTenderQueries'
import type { Project } from '../../types'
import ResourceState from '../../../../shared/components/ResourceState/ResourceState.vue'
import { withCallableQueryActions } from '../../../../shared/query/withCallableQueryActions'
const visible = defineModel<boolean>()
const emit = defineEmits<{ select: [Project] }>()
const useBackend = computed(() => internalIntegrationEnabled)
const keyword = ref(''), appliedKeyword = ref('')
const page = ref(1)
const pageSize = 10
const candidatesKey = computed(() => ['internal', 'projects', 'picker', internalAuthorizationKey(), appliedKeyword.value])
const businessCategories = useInternalTenderDictionaryQuery('BUSINESS_CATEGORY')
const engineeringTypes = useInternalTenderDictionaryQuery('ENGINEERING_TYPE')
function classificationLabel(code: string | null | undefined, engineering = false) {
  if (!code) return '未记录'
  return (engineering ? engineeringTypes.data.value : businessCategories.data.value)?.find((item: InternalTenderDictionaryItem) => item.itemCode === code)?.itemName || '分类待确认'
}
async function findCandidates(): Promise<Project[]> {
  if (!hasInternalSession.value) throw new Error('请先登录后再查询项目。')
  return appliedKeyword.value
    ? findInternalProjectCandidates(appliedKeyword.value)
    : listInternalProjectLibrary({ status: 'ACTIVE' })
}
const candidatesQuery = withCallableQueryActions(useQuery<Project[], Error>({
  queryKey: candidatesKey,
  queryFn: findCandidates,
  enabled: computed(() => Boolean(visible.value && useBackend.value && hasInternalSession.value)),
  retry: false,
}))
const rows = computed<Project[]>(() => hasInternalSession.value
  ? (candidatesQuery.data.value ?? []).filter((project: Project) => project.active && !project.archived)
  : [])
const pageRows = computed(() => rows.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const loading = computed(() => candidatesQuery.isFetching.value)
const searchError = computed(() => !useBackend.value ? '暂时无法查询项目，请稍后重试。'
  : !hasInternalSession.value ? '请先登录后再查询项目。'
  : candidatesQuery.error.value instanceof Error ? candidatesQuery.error.value.message : '')
watch(visible, open => {
  if (!open) return
  keyword.value = ''
  appliedKeyword.value = ''
  page.value = 1
}, { flush: 'sync' })
watch(rows, () => { page.value = Math.min(page.value, Math.max(1, Math.ceil(rows.value.length / pageSize))) })
function search() {
  if (!useBackend.value || !hasInternalSession.value) return
  page.value = 1
  const nextKeyword = keyword.value.trim()
  if (nextKeyword === appliedKeyword.value) {
    if (!loading.value) void candidatesQuery.refetch()
  } else appliedKeyword.value = nextKeyword
}
</script>
<template>
  <el-dialog v-model="visible" title="关联已有项目" width="820px" align-center append-to-body>
    <div class="inline-search">
      <el-input v-model="keyword" clearable placeholder="输入项目名称，如“滨河”" aria-label="项目查询条件" @keyup.enter="search" @clear="search" />
      <el-button type="primary" :disabled="!useBackend || !hasInternalSession" :loading="loading" @click="search">查询项目</el-button>
    </div>
    <div class="project-picker-results">
      <ResourceState :loading="loading" :error="searchError" :empty="!rows.length" :empty-description="appliedKeyword ? '未找到匹配项目，请调整项目名称后重试' : '暂无可关联的有效项目'" @retry="candidatesQuery.refetch()">
        <el-table :data="pageRows" max-height="360">
          <el-table-column prop="name" label="项目名称" min-width="220" />
          <el-table-column prop="location" label="所在地" min-width="190" />
          <el-table-column label="业务大类" min-width="150"><template #default="{ row }">{{ classificationLabel(row.businessCategoryCode) }}</template></el-table-column>
          <el-table-column label="工程类别" min-width="150"><template #default="{ row }">{{ classificationLabel(row.engineeringTypeCode, true) }}</template></el-table-column>
          <el-table-column label="操作" width="85"><template #default="{ row }"><TableRowActions><ActionButton @click="emit('select', row); visible = false">选择</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
        <el-pagination v-if="rows.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="rows.length" layout="total, prev, pager, next" class="project-picker-pagination" />
      </ResourceState>
    </div>
    <template #footer><el-button @click="visible = false">取消</el-button></template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./ProjectPicker.scss"></style>
