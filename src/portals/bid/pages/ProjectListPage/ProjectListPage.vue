<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ListExportButton from '../../../../shared/components/ListExportButton/ListExportButton.vue'
import { ListSearchPanel, type SearchField, type SearchValue } from '../../../../shared/search'
import SectionHeading from '../../../../shared/components/SectionHeading/SectionHeading.vue'
import ResourceState from '../../../../shared/components/ResourceState/ResourceState.vue'
import StatusTag from '../../../../shared/components/StatusTag/StatusTag.vue'
import DetailDrawer from '../../../../shared/components/DetailDrawer/DetailDrawer.vue'
import { useProjectLibraryQuery } from '../../services/projectLibraryQueries'
import { useInternalTenderDictionaryQuery } from '../../services/internalTenderQueries'
import { hasInternalSession, hasWorkspaceAction, internalIntegrationEnabled, internalApiDisabledMessage } from '../../services/identityaccess/sessionScope'
import { type InternalTenderDictionaryItem } from '../../services/tender/entrustments'
import { type LibraryProject, type ProjectValue, listFields, groups, display, projectDisplay } from '../../projectLibrary'

const route = useRoute(), router = useRouter()
const canCreateProject = computed(() => hasWorkspaceAction('CREATE_PROJECT'))
const projectQuery = useProjectLibraryQuery()
const businessCategories = useInternalTenderDictionaryQuery('BUSINESS_CATEGORY')
const engineeringTypes = useInternalTenderDictionaryQuery('ENGINEERING_TYPE')
const categoryOptions = computed(() => ({ '业务大类': businessCategories.data.value || [], '工程类型': engineeringTypes.data.value || [] }))
const categoryError = computed(() => Boolean(businessCategories.error.value || engineeringTypes.error.value))
function fieldDisplay(field: string, value: ProjectValue | undefined): ProjectValue | undefined {
  if (['业务大类', '项目类型', '工程类型', '项目工程类别'].includes(field)) {
    if (!value) return '未记录'
    const dictionary = ['业务大类', '项目类型'].includes(field) ? businessCategories.data.value : engineeringTypes.data.value
    const label = dictionary?.find((item: InternalTenderDictionaryItem) => item.itemCode === value)?.itemName || projectDisplay(value)
    return typeof label === 'string' && /[\u4e00-\u9fff]/.test(label) ? label : '分类待确认'
  }
  return projectDisplay(value)
}
const projects = computed<LibraryProject[]>(() => hasInternalSession.value ? projectQuery.data.value ?? [] : [])
const loading = computed(() => hasInternalSession.value && projectQuery.isLoading.value)
const error = computed(() => !internalIntegrationEnabled ? internalApiDisabledMessage
  : !hasInternalSession.value ? '当前尚未登录，请重新登录后查看项目。'
  : projectQuery.error.value instanceof Error ? projectQuery.error.value.message : '')
const defaults = () => ({ keyword: '', keywordField: '项目名称', '工程类型': '', '业务大类': '', '项目所在地': '' })
type Filters = ReturnType<typeof defaults>
const form = reactive<Filters>(defaults()), applied = ref<Filters>(defaults())
const filterFields = computed<SearchField[]>(() => [
  { key: 'keyword', label: '关键词', type: 'text', placeholder: '输入所选字段的关键词' },
  { key: 'keywordField', label: '检索字段', type: 'select', clearable: false,
    options: ['项目名称', '项目号', '项目所在地'].map(value => ({ value, label: value })) },
  { key: '项目所在地', label: '项目所在地', type: 'text' },
  ...(['业务大类', '工程类型'] as const).map(key => ({
    key, label: key === '工程类型' ? '工程类别' : key, type: 'select' as const, advanced: true,
    options: categoryOptions.value[key].map((item: InternalTenderDictionaryItem) => ({ value: item.itemCode, label: item.itemName })),
  })),
])
const searchApplied = computed(() => ({
  keyword: applied.value.keyword || undefined,
  '项目所在地': applied.value['项目所在地'] || undefined,
  '业务大类': applied.value['业务大类'] || undefined,
  '工程类型': applied.value['工程类型'] || undefined,
}))
const filterKeys = Object.keys(defaults()) as (keyof Filters)[]
const page = ref(1), size = ref(20)
const queryFields: Record<keyof Filters, string> = { keyword: 'keyword', keywordField: 'keywordField', '工程类型': 'engineeringTypeCode', '业务大类': 'businessCategoryCode', '项目所在地': '项目所在地' }
const retiredQueryKeys = ['项目类型','工程类型','业务大类','状态','存放状态','是否获奖','合同乙方','工程责任部门','合同中标总监','min','max','signedStart','signedEnd','paidStart','paidEnd','省','市','县']
const hasRetiredFilters = computed(() => retiredQueryKeys.some(key => Boolean(route.query[key])))
function readQuery() {
  const next = defaults()
  for (const key of Object.keys(next) as (keyof Filters)[]) if (typeof route.query[queryFields[key]] === 'string') next[key] = route.query[queryFields[key]] as string
  if (!['项目号','项目名称','项目所在地'].includes(next.keywordField)) next.keywordField = '项目名称'
  applied.value = next; Object.assign(form, next)
  page.value = Math.max(1, Math.floor(Number(route.query.page) || 1))
  size.value = [10,20,50].includes(Number(route.query.size)) ? Number(route.query.size) : 20
}
readQuery()
watch(() => route.query, readQuery)
function reload() { if (internalIntegrationEnabled && hasInternalSession.value) void projectQuery.refetch.value() }
const filtered = computed(() => projects.value.filter(project => {
  const filter = applied.value, fields = project.fields
  if (filter.keyword && !String(fields[filter.keywordField] ?? '').includes(filter.keyword.trim())) return false
  if (filter['项目所在地'] && !String(fields['项目所在地'] ?? '').includes(filter['项目所在地'].trim())) return false
  return (['工程类型','业务大类'] as const).every(key => !filter[key] || fields[key] === filter[key])
}))
const currentPage = computed(() => Math.min(page.value, Math.max(1, Math.ceil(filtered.value.length / size.value))))
const rows = computed(() => filtered.value.slice((currentPage.value - 1) * size.value, currentPage.value * size.value))
const selected = computed(() => projects.value.find(project => project.id === route.params.id))
const drawer = computed({ get: () => Boolean(route.params.id), set: (value: boolean) => { if (!value) void router.push({ path: '/projects', query: route.query }) } })
function navigate(filters: Filters, nextPage = 1, nextSize = size.value) {
  const query: Record<string, string> = { page: String(nextPage), size: String(nextSize) }
  for (const key of Object.keys(filters) as (keyof Filters)[]) if (filters[key]) query[queryFields[key]] = filters[key]
  void router.push({ path: '/projects', query })
}
function editSearch(key: string, value: SearchValue | undefined) {
  const field = filterKeys.find(field => field === key)
  if (field) form[field] = typeof value === 'string' ? value : defaults()[field]
}
function search() { navigate({ ...form, keyword: form.keyword.trim(), '项目所在地': form['项目所在地'].trim() }) }
function clearFilter(key: string) {
  const field = filterKeys.find(field => field === key)
  if (field) navigate({ ...applied.value, [field]: defaults()[field] })
}
function reset() { Object.assign(form, defaults()); navigate(defaults()) }
function open(project: LibraryProject) { void router.push({ path: `/projects/${project.id}`, query: route.query }) }
function csvCell(value: ProjectValue | undefined) { const text = String(value ?? ''); return '"' + (/^[=+\-@\t\r]/.test(text) ? "'" + text : text).replaceAll('"','""') + '"' }
function exportCsv() {
  const csv = '\uFEFF' + [listFields.map(csvCell).join(','), ...filtered.value.map(project => listFields.map(field => csvCell(fieldDisplay(field, project.fields[field]))).join(','))].join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), link = document.createElement('a')
  link.href = url; link.download = '公共项目.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>
<template>
  <template v-if="hasRetiredFilters || categoryError">
    <el-alert v-if="hasRetiredFilters" type="info" title="旧项目筛选条件已不适用于当前基础资料，已忽略；可按业务大类、工程类别和所在地重新筛选。" :closable="false" />
    <el-alert v-if="categoryError" type="warning" title="分类字典暂时无法读取，项目基础资料仍可查看；请刷新后重试分类筛选。" :closable="false" />
  </template>
  <ListSearchPanel namespace="public-projects" label="公共项目筛选" :fields="filterFields"
    :draft="form" :applied="searchApplied" :errors="{}" :loading="loading"
    @edit="editSearch" @query="search" @reset="reset" @clear="clearFilter">
    <template #actions>
      <ListExportButton :disabled="loading || !!error || !filtered.length" @click="exportCsv" />
      <el-button v-if="canCreateProject" type="primary" @click="router.push('/projects/new')">新建公共项目</el-button>
    </template>
  </ListSearchPanel>
  <ResourceState :loading="loading" :error="error" @retry="reload">
    <section class="panel project-library-table">
      <el-table class="jd-list-table" :data="rows" stripe border row-key="id" height="520" scrollbar-always-on empty-text="暂无匹配项目">
        <el-table-column label="项目号" width="130" fixed class-name="project-code-column"><template #default="{ row }"><button class="table-link project-code-cell" :title="String(row.fields['项目号'] ?? '')" @click="open(row)">{{ row.fields['项目号'] }}</button></template></el-table-column>
        <el-table-column label="项目名称" min-width="190" fixed><template #default="{ row }"><button class="table-link" @click="open(row)">{{ row.fields['项目名称'] }}</button></template></el-table-column>
        <el-table-column v-for="field in listFields.filter(item => !['项目号','项目名称'].includes(item))" :key="field" :label="field" min-width="130"><template #default="{ row }">{{ display(fieldDisplay(field, row.fields[field])) }}</template></el-table-column>
      </el-table>
      <div class="pagination-row jd-list-pagination"><span>共 {{ filtered.length }} 个项目</span><el-pagination :current-page="currentPage" :page-size="size" :total="filtered.length" :page-sizes="[10,20,50]" layout="sizes, prev, pager, next, jumper" @update:current-page="navigate(applied,$event)" @update:page-size="navigate(applied,1,$event)" /></div>
    </section>
  </ResourceState>
  <DetailDrawer v-model="drawer" title="项目资料" size="min(1200px, 96vw)" class="library-drawer">
    <ResourceState :loading="loading" :error="error" @retry="reload"><template v-if="selected">
      <div class="library-detail-heading"><div><h2>{{ selected.fields['项目名称'] }}</h2><span>{{ selected.fields['项目编号'] }}</span></div><StatusTag :status="String(projectDisplay(selected.fields['状态']))" tone="info" /></div>
      <section v-for="(fields,title) in groups" :key="title" class="panel library-detail-section"><SectionHeading :title="String(title)" /><dl class="library-descriptions"><div v-for="field in fields" :key="field" :class="{ 'library-wide': field === '项目名称' }"><dt>{{ field }}</dt><dd>{{ display(fieldDisplay(field, selected.fields[field])) }}</dd></div></dl></section>
    </template><el-empty v-else description="项目不存在" /></ResourceState>
  </DetailDrawer>
</template>
<style scoped lang="scss" src="./ProjectListPage.scss"></style>
