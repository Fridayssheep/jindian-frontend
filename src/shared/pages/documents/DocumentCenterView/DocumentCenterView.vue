<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ListSearchPanel, type SearchField, type SearchValue } from '../../../search'
import ActionButton from '../../../components/ActionButton/ActionButton.vue'
import DocumentVersionPreview from '../../../components/documents/DocumentVersionPreview/DocumentVersionPreview.vue'
import ResourceState from '../../../components/ResourceState/ResourceState.vue'
import type { DocumentCenterModel } from '../../../composable/documents/useDocumentCenter'
import type { ArchiveDocumentVersion, ArchiveDocumentView, DocumentBusinessLinkView, DocumentBusinessSource } from '../../../types/documents/DocumentCenterTypes'
import { formatDocumentBytes } from '../../../services/documents/documentUpload'
import { canPreviewDocumentMediaType } from '../../../services/documents/documentPreview'
import { statusLabel } from '../../../labels/statusCatalog'
import './DocumentCenterView.scss'

const { model: m } = defineProps<{ model: DocumentCenterModel }>()
const selectedVersionId = ref('')
const projectSearchOpen = ref(false)
const shownVersions = computed(() => [...(m.detail.value?.versions || [])].sort((a, b) => b.versionNo - a.versionNo))
const businessSources: ReadonlyArray<{ value: DocumentBusinessSource; label: string }> = [
  { value: 'TASK_DELIVERABLE', label: '投标任务' },
  { value: 'TENDER_CASE_AWARD_NOTICE', label: '中标通知书' },
  { value: 'FINANCE_PAYMENT_REQUEST', label: '请款单' },
  { value: 'FINANCE_INCOME_RECORD', label: '收款单' },
  { value: 'TENDER_CASE', label: '投标案卷' },
  { value: 'PRIMARY_TASK', label: '一级任务' },
  { value: 'WORK_TASK', label: '二级任务' },
  { value: 'FINANCIAL_EVENT', label: '资金流水' },
]
const searchFields = [
  { key: 'keyword', label: '搜索文件柜', type: 'text', placeholder: '搜索文件名称' },
  { key: 'projectId', label: '项目筛选', type: 'custom',
    format: value => m.projectOptions.value.find(option => option.id === value)?.label || '已选项目' },
  { key: 'businessType', label: '业务来源', type: 'select', placeholder: '全部业务来源', options: businessSources },
] satisfies readonly SearchField[]
const appliedSearch = computed(() => ({
  keyword: m.filter.keyword || undefined,
  projectId: m.filter.projectId || undefined,
  businessType: m.filter.businessType || undefined,
}))
const draftSearch = computed(() => ({ ...appliedSearch.value, keyword: m.keywordInput.value }))
function editSearch(key: string, value: SearchValue | undefined) {
  const text = typeof value === 'string' ? value : ''
  if (key === 'keyword') {
    m.keywordInput.value = text
    if (!text) m.applySearch()
  }
  if (key === 'businessType') m.filter.businessType = text as typeof m.filter.businessType
}
function clearSearch(key: string) {
  if (key === 'projectId') {
    m.filter.projectId = ''
    void m.searchProjects('')
  } else editSearch(key, undefined)
}
const activeLinks = (row: ArchiveDocumentView) => (row.businessLinks || []).filter(link => link.active)
const previewable = (version?: ArchiveDocumentVersion | null) => Boolean(version && canPreviewDocumentMediaType(version.mediaType))

function linkTitle(link: DocumentBusinessLinkView, detail = false) {
  if (!link.accessible || !link.businessId) return '关联业务不可见'
  const label = detail && link.businessType === 'TASK_DELIVERABLE' ? '任务成果'
    : businessSources.find(source => source.value === link.businessType)?.label || statusLabel('documents.businessType', link.businessType)
  const title = link.displayTitle?.trim()
  const code = link.displayCode?.trim()
  if (title && code && title !== code) return `${label} · ${title}（${code}）`
  return title || code ? `${label} · ${title || code}` : label
}

function latestVersion(row: ArchiveDocumentView) {
  return row.versions.find(version => version.id === row.document.latestVersionId)
    || row.versions.reduce<ArchiveDocumentVersion | undefined>((latest, version) =>
      !latest || latest.versionNo < version.versionNo ? version : latest, undefined)
}

const detailVersion = computed(() => shownVersions.value.find(version => version.id === selectedVersionId.value)
  || (m.detail.value ? latestVersion(m.detail.value) : undefined))
const rows = computed(() => m.documents.value.map((row: ArchiveDocumentView) => ({ row, version: latestVersion(row) })))
const detailUploadTime = computed(() => m.detail.value ? latestVersion(m.detail.value)?.createdAt || m.detail.value.document.createdAt : '')

watch([m.detailId, m.businessDepartmentId], () => { selectedVersionId.value = '' }, { flush: 'sync' })

function extension(version?: ArchiveDocumentVersion) {
  return version?.filename.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toUpperCase() || '文件'
}

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '时间待确认' : date.toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <section class="document-center" aria-label="文件柜">
    <header class="document-center-hero">
      <h2>文件柜</h2>
      <p>集中查阅当前权限范围内关联的业务附件。</p>
    </header>
    <ListSearchPanel namespace="document-center" label="文件柜筛选"
      :fields="searchFields" :draft="draftSearch" :applied="appliedSearch" :errors="{ projectId: m.projectError.value }"
      :loading="m.listLoading.value" :disabled="!m.ready.value"
      @edit="editSearch" @query="m.applySearch" @reset="m.resetFilters" @clear="clearSearch">
      <template #field-projectId="{ id, field }">
        <el-select :id="id" v-model="m.filter.projectId" :aria-label="field.label" placeholder="全部项目（输入名称查找）"
          filterable remote clearable :remote-method="m.searchProjects" :loading="m.projectLoading.value"
          @visible-change="projectSearchOpen = $event">
          <el-option v-for="project in m.projectOptions.value" :key="project.id" :value="project.id" :label="project.label" />
        </el-select>
        <div v-if="projectSearchOpen && !m.projectKeyword.value" class="document-project-hint">输入项目名称查找</div>
      </template>
      <template #actions><span>共 {{ m.total.value }} 份</span></template>
    </ListSearchPanel>
    <ResourceState :loading="m.listLoading.value && !m.documents.value.length" :error="m.listError.value" :empty="m.ready.value && !m.listLoading.value && !m.documents.value.length" empty-description="没有符合条件的业务附件" @retry="m.invalidateDocumentQueries()">
      <div class="document-table-wrap">
        <table class="document-table" aria-label="业务附件台账">
          <thead><tr><th scope="col">文件名称</th><th scope="col">所属项目</th><th scope="col">关联业务</th><th scope="col">上传信息</th><th scope="col">操作</th></tr></thead>
          <tbody>
            <tr v-for="{ row, version } in rows" :key="row.document.id">
              <td>
                <div class="document-row-title">
                  <button type="button" class="document-title-button" @click="m.detailId.value = row.document.id">{{ row.document.name }}</button>
                </div>
                <div v-if="version" class="document-file-meta"><span class="document-format">{{ extension(version) }}</span>{{ formatDocumentBytes(version.byteLength) }}</div>
              </td>
              <td><ActionButton v-if="row.document.projectId && row.document.projectName" class="document-project-name" @click="m.selectProject({ id: row.document.projectId, label: row.document.projectName })">{{ row.document.projectName }}</ActionButton><span v-else>—</span></td>
              <td>
                <div v-if="activeLinks(row).length" class="document-row-associations" aria-label="关联业务">
                  <template v-for="link in activeLinks(row)" :key="link.id">
                    <ActionButton v-if="m.businessLinkTarget(link)" tag="a" class="document-link-chip" :href="m.businessLinkTarget(link)">{{ linkTitle(link) }} ↗</ActionButton>
                    <span v-else>{{ linkTitle(link) }}</span>
                  </template>
                </div>
                <span v-else>—</span>
              </td>
              <td><div>{{ row.document.uploaderName || '—' }}</div><time class="document-row-meta" :datetime="version?.createdAt || row.document.createdAt">{{ formatTime(version?.createdAt || row.document.createdAt) }}</time></td>
              <td>
                <div class="document-row-actions" aria-label="文档操作">
                  <ActionButton v-if="previewable(version)" @click="m.detailId.value = row.document.id">预览</ActionButton>
                  <ActionButton v-if="version" tag="a" :href="m.versionContentUrl(version.id)" :download="version.filename">下载</ActionButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <el-pagination v-if="m.total.value > m.filter.pageSize" v-model:current-page="m.filter.page" layout="total, prev, pager, next" :page-size="m.filter.pageSize" :total="m.total.value" />
    </ResourceState>

    <el-drawer :model-value="Boolean(m.detailId.value)" title="文档详情" size="min(760px, 100vw)" append-to-body destroy-on-close @update:model-value="(value: boolean) => { if (!value) m.detailId.value = '' }">
      <ResourceState :loading="m.detailLoading.value && !m.detail.value" :error="m.detailError.value" @retry="m.invalidateDocumentQueries()">
        <template v-if="m.detail.value">
          <header class="document-detail-heading">
            <h2>{{ m.detail.value.document.name }}</h2>
          </header>
          <dl class="document-detail-meta">
            <div><dt>所属项目</dt><dd>{{ m.detail.value.document.projectName || '—' }}</dd></div>
            <div><dt>归属部门</dt><dd>{{ m.detail.value.document.ownerDepartmentName || '—' }}</dd></div>
            <div><dt>上传人</dt><dd>{{ m.detail.value.document.uploaderName || '—' }}</dd></div>
            <div><dt>上传时间</dt><dd>{{ formatTime(detailUploadTime) }}</dd></div>
            <div v-if="detailVersion"><dt>文件大小</dt><dd>{{ formatDocumentBytes(detailVersion.byteLength) }}</dd></div>
          </dl>
          <h3>业务关联</h3>
          <ul v-if="m.detail.value.businessLinks?.length" class="document-business-links" aria-label="文档业务关联">
            <li v-for="link in m.detail.value.businessLinks" :key="link.id" class="document-business-link">
              <div><strong>{{ linkTitle(link, true) }}</strong><span v-if="!link.active">已解除关联</span></div>
              <ActionButton v-if="m.businessLinkTarget(link)" tag="a" :href="m.businessLinkTarget(link)">查看关联业务</ActionButton>
            </li>
          </ul>
          <p v-else class="document-row-meta">暂无可展示的业务关联。</p>
          <details v-if="shownVersions.length > 1" class="document-history">
            <summary>查看历史版本（共 {{ shownVersions.length }} 版）</summary>
            <ul class="document-rows" aria-label="历史版本">
              <li v-for="version in shownVersions" :key="version.id" class="document-row">
                <div class="document-row-main">
                  <strong>{{ version.filename }}</strong>
                  <p class="document-row-meta">第 {{ version.versionNo }} 版 · {{ formatDocumentBytes(version.byteLength) }} · {{ formatTime(version.createdAt) }}</p>
                </div>
                <div class="document-row-actions">
                  <ActionButton v-if="previewable(version)" @click="selectedVersionId = version.id">预览</ActionButton>
                  <ActionButton tag="a" :href="m.versionContentUrl(version.id)" :download="version.filename">下载</ActionButton>
                </div>
              </li>
            </ul>
          </details>
          <DocumentVersionPreview v-if="detailVersion && previewable(detailVersion)" :version="detailVersion" :business-department-id="m.businessDepartmentId.value" inline />
          <section v-else-if="detailVersion" class="document-download-card" aria-label="文件内容">
            <span class="document-format document-format-large" aria-hidden="true">{{ extension(detailVersion) }}</span>
            <strong>{{ detailVersion.filename }}</strong>
            <span>{{ formatDocumentBytes(detailVersion.byteLength) }}</span>
            <p>当前格式暂不支持在线预览，请下载后查看</p>
            <ActionButton tag="a" type="primary" :href="m.versionContentUrl(detailVersion.id)" :download="detailVersion.filename">下载文件</ActionButton>
          </section>
          <p v-else class="document-row-meta">暂无可读取的附件内容。</p>
        </template>
      </ResourceState>
    </el-drawer>
  </section>
</template>
