<script setup lang="ts">
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, ref } from 'vue'
import { useQuery } from 'vue-query'
import { financeDictionaryApi } from '../../../services/management/financeDictionaries'

const maintenance = useAdminWorkspaceAccess()
const toolUrl = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:5184/?workspace=finance' : ''
const type = ref('FIN_PAYMENT_CATEGORY')
const query = useQuery(['admin-configuration', 'finance-dictionaries'], financeDictionaryApi.list) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof financeDictionaryApi.list>> | undefined> }
const items = computed(() => query.data.value?.items.filter(item => item.type === type.value) || [])
</script>
<template>
  <section class="admin-resource finance-dictionary">
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters"><el-select v-model="type" aria-label="财务字典类型" :disabled="!maintenance.ready.value" filterable><el-option v-for="entry in query.data.value?.types || []" :key="entry.code" :value="entry.code" :label="entry.name" /></el-select><StatusTag status="只读" tone="info" /></div>
      <details v-if="toolUrl" class="finance-dictionary-more"><summary>更多</summary><ActionButton tag="a" :href="toolUrl">字典诊断工具</ActionButton></details>
    </div>
    <ResourceState :loading="query.isLoading.value" :error="(query.error.value as Error)?.message || ''" :empty="!items.length" empty-description="当前类型暂无选项" @retry="query.refetch.value()">
      <el-table class="jd-list-table" :data="items" empty-text="暂无选项" row-key="code">
        <el-table-column label="名称" min-width="180" prop="name" />
        <el-table-column label="编码" min-width="160" prop="code" show-overflow-tooltip />
        <el-table-column label="状态" width="110"><template #default="{ row }"><StatusTag :status="row.historical ? '历史兼容' : row.status === 'ACTIVE' ? '启用' : '停用'" :tone="row.status === 'ACTIVE' && !row.historical ? 'success' : 'info'" /></template></el-table-column>
        <el-table-column label="排序" width="90" prop="sortOrder" />
      </el-table>
    </ResourceState>
  </section>
</template>
<style scoped lang="scss" src="./FinanceDictionaryWorkspace.scss"></style>
