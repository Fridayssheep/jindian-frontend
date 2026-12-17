<script setup lang="ts">
import { ListSearchPanel, useListSearch, type SearchField } from '../../../../shared/search'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { computed } from 'vue'
import { useQuery } from 'vue-query'
import { useRoute, useRouter } from 'vue-router'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import { hasInternalSession, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { listOrganizationDepartments, type OrganizationDepartment } from '../../services/organizationApi'
import { useContractHandoverFactQuery, useContractHandoverFactsQuery, type ContractHandoverFact } from '../../services/contractTrackingApi'
import { statusLabel as enumStatusLabel, statusOptions, statusTagMeta } from '../../../../shared/labels/statusCatalog'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../../shared/types/ui/TableRowActions'
import { awardNoticeContentUrl } from '../../services/task/tenderAttachmentLinks'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const contractRowActions: Array<TableRowActionItem & { key: 'details' }> = [{ key: 'details', label: '查看详情', emphasis: 'secondary' }]
const route = useRoute()
const router = useRouter()
const sourceCaseId = computed(() => String(route.params.contractId || ''))
const handoverStatusOptions = statusOptions('bid.contractHandover', ['PENDING_HANDOVER', 'HANDED_OVER'])
const departmentsQuery = useQuery<OrganizationDepartment[], Error>({
  queryKey: ['contract-handover-departments'],
  queryFn: () => listOrganizationDepartments(''),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const departments = computed(() => departmentsQuery.data.value || [])
const fields = computed<SearchField[]>(() => [
  { key: 'keyword', label: '关键词', type: 'text', placeholder: '任务编号、项目或中标单位' },
  { key: 'handoverStatus', label: '移交状态', type: 'select', options: handoverStatusOptions, applyOnChange: true },
  { key: 'implementationDepartmentId', label: '实施部门', type: 'select', filterable: true, applyOnChange: true,
    options: departments.value.map((item: OrganizationDepartment) => ({ value: item.departmentId, label: item.departmentName })),
    optionsReady: !departmentsQuery.isFetching.value,
    retryOptions: departmentsQuery.error.value ? () => departmentsQuery.refetch() : undefined },
  { key: 'caseId', label: '来源任务 ID', type: 'text', advanced: true },
])
const search = useListSearch({ fields, pagination: { defaultPageSize: 20, pageSizes: [10, 20, 50] } })
const { draft, applied, errors, page, pageSize } = search
const filters = computed(() => ({ page: page.value, pageSize: pageSize.value,
  keyword: String(applied.value.keyword ?? ''), handoverStatus: String(applied.value.handoverStatus ?? ''),
  implementationDepartmentId: String(applied.value.implementationDepartmentId ?? ''), caseId: String(applied.value.caseId ?? ''),
}))
const listQuery = useContractHandoverFactsQuery(filters)
const detailQuery = useContractHandoverFactQuery(sourceCaseId)
const activeQuery = computed(() => sourceCaseId.value ? detailQuery : listQuery)
const error = computed(() => activeQuery.value.error.value as Error | null)
const errorMessage = computed(() => error.value?.message || '')
const forbidden = computed(() => errorMessage.value.includes('无权') || errorMessage.value.includes('没有权限'))
const missingApi = computed(() => !sourceCaseId.value && (errorMessage.value.includes('Not Found') || errorMessage.value.includes('404')))
const fact = computed(() => detailQuery.data.value)
const rows = computed(() => listQuery.data.value?.items || [])
const total = computed(() => listQuery.data.value?.total || 0)

function departmentName(id: string | null) { return departments.value.find((item: OrganizationDepartment) => item.departmentId === id)?.departmentName || id || '未填写' }
function date(value: string | null) { return value ? new Date(value).toLocaleString('zh-CN') : '尚未发生' }
function money(row: ContractHandoverFact) { return row.awardAmount == null ? (row.awardAmountText || '未填写') : `¥${Number(row.awardAmount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}` }
function statusLabel(value: ContractHandoverFact['handoverStatus']) { return enumStatusLabel('bid.contractHandover', value) }
function openDetail(id: string) { router.push(`/contracts/${encodeURIComponent(id)}`) }
function openSource(id: string) { router.push(`/tenders/${encodeURIComponent(id)}`) }
</script>

<template>
  <main class="contract-tracking-page">
    <header v-if="sourceCaseId" class="contract-heading">
      <div><p>投标管理</p><h1>{{ sourceCaseId ? '中标移交事实' : '合同跟进' }}</h1></div>
    </header>

    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <el-result v-else-if="!hasInternalSession" icon="warning" title="请先登录" :sub-title="internalSessionError || '登录后读取授权范围内的中标移交事实。'" />
    <template v-else>
      <ListSearchPanel v-if="!sourceCaseId" label="中标移交筛选" namespace="contract-handover" :fields="fields"
      :draft="draft" :applied="applied" :errors="errors"
      @edit="search.edit" @query="search.apply" @reset="search.reset" @clear="search.clear" />

      <section v-if="activeQuery.isLoading.value" class="panel contract-state" aria-live="polite"><el-skeleton :rows="7" animated /></section>
      <el-result v-else-if="error && forbidden" icon="warning" title="无权查看中标移交事实" :sub-title="errorMessage" />
      <el-result v-else-if="error" icon="error" :title="missingApi ? '中标移交接口尚未接入当前服务' : '中标移交事实读取失败'" :sub-title="errorMessage">
        <template #extra><el-button @click="activeQuery.refetch()">重新加载</el-button></template>
      </el-result>

      <template v-else-if="sourceCaseId && fact">
        <section class="contract-summary"><h2>{{ fact.projectName }}</h2><el-tag :type="statusTagMeta('bid.contractHandover', fact.handoverStatus).tone">{{ statusLabel(fact.handoverStatus) }}</el-tag></section>
        <section class="panel contract-detail"><h3>来源与中标结果</h3><el-descriptions :column="2" border>
          <el-descriptions-item label="来源投标任务"><el-button link type="primary" @click="openSource(fact.sourceCaseId)">{{ fact.sourceCaseCode }}</el-button></el-descriptions-item>
          <el-descriptions-item label="结果版本">第 {{ fact.resultVersion }} 版</el-descriptions-item>
          <el-descriptions-item label="中标单位">{{ fact.winningCompanyName || '未填写' }}</el-descriptions-item>
          <el-descriptions-item label="中标金额">{{ money(fact) }}</el-descriptions-item>
          <el-descriptions-item label="结果审核人">{{ fact.reviewerAccountId || '未记录' }}</el-descriptions-item>
          <el-descriptions-item label="审核时间">{{ date(fact.reviewedAt) }}</el-descriptions-item>
          <el-descriptions-item label="实施部门">{{ departmentName(fact.implementationDepartmentId) }}</el-descriptions-item>
          <el-descriptions-item label="中标通知书"><ActionButton v-if="fact.awardNoticeDocumentVersionId" type="primary" tag="a" :href="awardNoticeContentUrl(fact.awardNoticeDocumentVersionId)" :download="`中标通知书-${fact.sourceCaseCode}`">按固定版本下载</ActionButton><span v-else>尚未提供固定版本</span></el-descriptions-item>
        </el-descriptions></section>
        <section class="panel contract-detail"><h3>移交记录</h3><el-descriptions :column="2" border>
          <el-descriptions-item label="当前状态">{{ statusLabel(fact.handoverStatus) }}</el-descriptions-item>
          <el-descriptions-item label="移交人">{{ fact.handoverActorAccountId || '尚未移交' }}</el-descriptions-item>
          <el-descriptions-item label="移交时间">{{ date(fact.handedOverAt) }}</el-descriptions-item>
          <el-descriptions-item label="移交说明" :span="2">{{ fact.handoverInfo || '未填写' }}</el-descriptions-item>
        </el-descriptions><p class="contract-note">当前仅跟踪中标结果与移交事实，合同尚未建立。</p></section>
      </template>

      <section v-else-if="!sourceCaseId" class="panel contract-list">
        <div class="contract-list-heading"><span>共 {{ total }} 条中标移交事实</span><span>合同尚未建立</span></div>
        <el-table :data="rows" stripe row-key="sourceCaseId" empty-text="当前筛选下暂无中标移交事实">
          <el-table-column label="来源投标任务" min-width="170"><template #default="{ row }"><el-button link type="primary" @click="openDetail(row.sourceCaseId)">{{ row.sourceCaseCode }}</el-button></template></el-table-column>
          <el-table-column prop="projectName" label="项目名称" min-width="220" show-overflow-tooltip />
          <el-table-column prop="winningCompanyName" label="中标单位" min-width="170" show-overflow-tooltip />
          <el-table-column label="中标金额" min-width="135"><template #default="{ row }">{{ money(row) }}</template></el-table-column>
          <el-table-column label="实施部门" min-width="135"><template #default="{ row }">{{ departmentName(row.implementationDepartmentId) }}</template></el-table-column>
          <el-table-column label="结果版本" width="90"><template #default="{ row }">第 {{ row.resultVersion }} 版</template></el-table-column>
          <el-table-column label="移交状态" width="100"><template #default="{ row }"><el-tag :type="statusTagMeta('bid.contractHandover', row.handoverStatus).tone">{{ statusLabel(row.handoverStatus) }}</el-tag></template></el-table-column>
          <el-table-column label="审核时间" min-width="160"><template #default="{ row }">{{ date(row.reviewedAt) }}</template></el-table-column>
          <el-table-column label="移交时间" min-width="160"><template #default="{ row }">{{ date(row.handedOverAt) }}</template></el-table-column>
          <el-table-column label="操作" width="140"><template #default="{ row }"><TableRowActions :actions="contractRowActions" @select="() => openDetail(row.sourceCaseId)" /></template></el-table-column>
        </el-table>
        <el-pagination v-if="total > pageSize" v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[10, 20, 50]" layout="total, sizes, prev, pager, next" />
      </section>
    </template>
  </main>
</template>

<style scoped lang="scss" src="./ContractTrackingPage.scss"></style>
