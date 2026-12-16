<script setup lang="ts">
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { accountingApi, type AccountingSubject } from '../../../services/management/accounting'
import { api } from '../../../services/management/configuration'
import { brandOperationsCenterMappingsApi as mappingApi, type BrandOperationsCenterMapping, type MappingImpactPreview } from '../../../services/management/brandOperationsCenterMappings'
import { statusLabel } from '../../../../../shared/labels/statusCatalog'
import ProjectOperationsRefreshPanel from './ProjectOperationsRefreshPanel.vue'

const props = defineProps<{ brandSubjectId?: string }>()
const maintenance = useAdminWorkspaceAccess()

const client = useQueryClient()
const brands = useQuery(['admin-configuration', 'accounting', 'subjects'], accountingApi.subjects)
const centers = useQuery(['admin-configuration', 'mapping', 'centers'], () => api.departments('OPERATIONS_CENTER'))
const mappings = useQuery(['admin-configuration', 'mapping', 'list'], mappingApi.list)
const brandId = ref(''), departmentId = ref(''), active = ref(true), error = ref(''), notice = ref(''), page = ref(1)
const preview = ref<MappingImpactPreview | null>(null)
const refreshOpen = ref(false), editorOpen = ref(false), mappingSearch = ref('')
const filteredMappings = computed(() => (mappings.data.value || []).filter((row: BrandOperationsCenterMapping) => (row.brandSubjectName + row.operationsDepartmentName).includes(mappingSearch.value)))
function openEditor(row: BrandOperationsCenterMapping | null) { brandId.value = row?.brandSubjectId || ''; departmentId.value = row?.operationsDepartmentId || ''; active.value = row ? row.status === 'ACTIVE' : true; resetPreview(); editorOpen.value = true }
const refreshProject = ref<{ projectId: string; projectName: string; primaryTaskId: string; caseId: string | null } | null>(null)
const current = computed<BrandOperationsCenterMapping | undefined>(() => mappings.data.value?.find((row: BrandOperationsCenterMapping) => row.brandSubjectId === brandId.value))
const brandOptions = computed<AccountingSubject[]>(() => brands.data.value?.filter((row: AccountingSubject) => row.type === 'AGENT' && row.status === 'ACTIVE') || [])
const loadError = computed(() => [brands.error.value, centers.error.value, mappings.error.value].find(value => value instanceof Error))
const canPreview = computed(() => !!brandId.value && (!active.value || !!departmentId.value))
const busy = computed(() => previewMutation.isLoading.value || saveMutation.isLoading.value)
watch(() => props.brandSubjectId, value => { brandId.value = value || '' }, { immediate: true })
function resetPreview() { preview.value = null; error.value = ''; notice.value = ''; page.value = 1 }
watch([brandId, () => current.value?.version], () => {
  departmentId.value = current.value?.operationsDepartmentId || ''
  active.value = current.value ? current.value.status === 'ACTIVE' : true
  resetPreview()
})
watch([departmentId, active], resetPreview)
function failed(value: unknown) { error.value = value instanceof Error ? value.message : '对应关系维护失败，请刷新后重试'; notice.value = '' }
const previewMutation = useMutation(() => mappingApi.preview({
  brandSubjectId: brandId.value, proposedOperationsDepartmentId: departmentId.value, proposedActive: active.value,
  expectedMappingVersion: current.value?.version, page: page.value, pageSize: 20,
}), { onSuccess: value => { preview.value = value; error.value = '' }, onError: value => { preview.value = null; failed(value) } })
const saveMutation = useMutation(async () => {
  if (!preview.value || preview.value.historicalProjectsWillBeChanged) throw new Error('请先查看当前配置的存量影响。')
  if (!current.value) {
    if (!active.value) throw new Error('请先建立有效对应关系。')
    return mappingApi.create({ brandSubjectId: brandId.value, operationsDepartmentId: departmentId.value })
  }
  if (!active.value) return mappingApi.disable(current.value.mappingId, current.value.version)
  return mappingApi.update(current.value.mappingId, { operationsDepartmentId: departmentId.value, expectedVersion: current.value.version, active: true })
}, { onSuccess: async () => { preview.value = null; await client.invalidateQueries(['admin-configuration', 'mapping']); notice.value = '对应关系已保存'; error.value = ''; editorOpen.value = false }, onError: async value => { preview.value = null; failed(value); await client.invalidateQueries(['admin-configuration', 'mapping']) } })
function previewPage(value: number) { page.value = value; previewMutation.mutate() }
function openRefresh(project: { projectId: string; projectName: string; primaryTaskId: string; caseId: string | null }) {
  refreshProject.value = project
  refreshOpen.value = true
}
async function refreshed() {
  await client.invalidateQueries(['admin-configuration', 'mapping'])
  if (preview.value) previewMutation.mutate()
}
</script>
<template>
  <section class="mapping-workspace" data-testid="brand-operations-center-mappings">
    <div class="admin-toolbar"><div class="admin-toolbar__filters"><el-input v-model="mappingSearch" aria-label="搜索对应关系" placeholder="搜索品牌或运营中心" clearable :disabled="!maintenance.ready.value" /></div><div class="admin-toolbar__actions"><el-button type="primary" @click="openEditor(null)" :disabled="!maintenance.ready.value || !!loadError || busy">新增对应关系</el-button></div></div>
    <el-alert v-if="loadError" :title="(loadError as Error).message" type="error" :closable="false" />
    <p v-if="notice" role="status">{{ notice }}</p>
    <el-table v-loading="mappings.isLoading.value" :data="filteredMappings" row-key="mappingId" empty-text="尚未配置品牌与运营中心对应关系" class="jd-list-table">
      <el-table-column prop="brandSubjectName" label="品牌公司" min-width="180" /><el-table-column prop="operationsDepartmentName" label="运营中心" min-width="180" />
      <el-table-column label="状态" width="100"><template #default="{ row }"><StatusTag :status="row.status === 'ACTIVE' ? '启用' : '停用'" :tone="row.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
      <el-table-column label="操作" width="120"><template #default="{ row }"><TableRowActions><ActionButton @click="openEditor(row)" :disabled="!maintenance.ready.value || busy">修改</ActionButton></TableRowActions></template></el-table-column>
    </el-table>
    <el-drawer append-to-body v-model="editorOpen" :title="current ? '修改品牌对应关系' : '新增品牌对应关系'" size="min(820px, 100vw)" class="admin-dialog">
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <el-form label-position="top" class="mapping-form" :disabled="busy || !!loadError || !maintenance.ready.value">
        <div class="admin-form-grid"><el-form-item label="品牌公司"><el-select v-model="brandId" aria-label="配置品牌公司" filterable placeholder="选择品牌公司"><el-option v-for="brand in brandOptions" :key="brand.financeSubjectId" :value="brand.financeSubjectId" :label="brand.name" /></el-select></el-form-item><el-form-item label="运营中心"><el-select v-model="departmentId" aria-label="对应运营中心" filterable placeholder="选择运营中心" :disabled="!active"><el-option v-for="center in centers.data.value || []" :key="center.departmentId" :value="center.departmentId" :label="center.departmentName" /></el-select></el-form-item></div>
        <el-checkbox v-model="active" :disabled="!current">启用品牌对应关系</el-checkbox>
        <div class="mapping-actions button-group"><el-button :loading="previewMutation.isLoading.value" @click="page = 1; previewMutation.mutate()" :disabled="!maintenance.ready.value || !canPreview || busy">查看存量影响</el-button><el-button type="primary" :loading="saveMutation.isLoading.value" @click="saveMutation.mutate()" :disabled="!maintenance.ready.value || !preview || busy">保存对应关系</el-button></div>
      </el-form>
      <div v-if="preview" data-testid="mapping-impact-preview" class="mapping-preview">
        <div class="mapping-preview-heading"><h3>存量影响</h3><span>{{ preview.projects.total }} 个相关项目</span></div>
        <el-alert :title="preview.futureCreationBlocked ? '停用后该品牌无法承接新的监理任务；已有监理任务保留原运营中心。' : '后续监理承接使用所选运营中心，已有监理任务保留原运营中心。'" :type="preview.futureCreationBlocked ? 'warning' : 'info'" :closable="false" />
        <el-table :data="preview.projects.items" row-key="primaryTaskId" empty-text="没有相关存量投标任务" class="jd-list-table">
          <el-table-column prop="projectName" label="项目" min-width="150" /><el-table-column label="一级任务 / 案卷" min-width="190"><template #default="{ row }"><span>{{ row.primaryTaskId }}</span><small class="mapping-task-case">{{ row.caseId || '尚未生成案卷' }} · 任务版本 {{ row.primaryTaskVersion }}</small></template></el-table-column><el-table-column label="原运营中心" min-width="140"><template #default="{ row }">{{ row.operationsCenterNameSnapshot || '尚未关联' }}</template></el-table-column>
          <el-table-column label="核查结果" min-width="150"><template #default="{ row }">{{ statusLabel('foundation.mappingImpact', row.classification) }}<el-tooltip v-if="row.issues.length" :content="row.issues.join('；')" placement="top"><span class="mapping-issue" tabindex="0">查看原因</span></el-tooltip></template></el-table-column>
          <el-table-column label="操作" width="150"><template #default="{ row }"><TableRowActions><ActionButton type="primary" :aria-label="`核实并刷新${row.projectName}${row.caseId || row.primaryTaskId}运营归属`" @click="openRefresh(row)" :disabled="!maintenance.ready.value || busy">核实任务归属</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
        <el-pagination :current-page="page" :page-size="20" :total="preview.projects.total" layout="total, prev, pager, next" :disabled="busy || !maintenance.ready.value" @current-change="previewPage" />
      </div>
    </el-drawer>
    <el-dialog append-to-body v-model="refreshOpen" title="核实并刷新当前任务运营归属" width="min(920px, 94vw)" destroy-on-close @closed="refreshProject = null"><ProjectOperationsRefreshPanel v-if="refreshProject" :key="`${refreshProject.projectId}:${refreshProject.primaryTaskId}`" :project-id="refreshProject.projectId" :project-name="refreshProject.projectName" :primary-task-id="refreshProject.primaryTaskId" :case-id="refreshProject.caseId" @applied="refreshed" /></el-dialog>
  </section>
</template>
<style scoped lang="scss" src="./BrandOperationsCenterMappingWorkspace.scss"></style>
