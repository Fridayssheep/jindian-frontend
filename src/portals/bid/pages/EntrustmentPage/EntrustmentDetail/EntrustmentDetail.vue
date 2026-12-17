<script setup lang="ts">
import { maskFinanceAccountNumber } from '../../../../../shared/mappings/financePayee'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { dictionaryQueryOptions, referenceQueryKeys } from '../../../services/referenceQueryPolicy'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../../stores/sessionInteraction'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { withCallableQueryActions } from '../../../../../shared/query/withCallableQueryActions'
import { useRoute, useRouter } from 'vue-router'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import DetailDrawer from '../../../../../shared/components/DetailDrawer/DetailDrawer.vue'
import EntrustmentForm from '../../../components/entrustment/EntrustmentForm/EntrustmentForm.vue'
import ExternalEntrustmentSource from './ExternalEntrustmentSource.vue'
import { getExternalEntrustmentSubmission, resubmitExternalEntrustment } from '../../../services/tender/externalEntrustments'
import { acceptInternalTenderEntrustment, getInternalTenderDictionaries, getInternalTenderEntrustmentDetail, reviewInternalTenderEntrustment } from '../../../services/tender/entrustments'
import { completeInternalProjectFilingWithExistingProject, completeInternalProjectFilingWithNewProject } from '../../../services/tender/filing'
import { findProjectsForFiling } from '../../../services/foundation/projects'
import { projectLibraryQueryPrefix } from '../../../services/internalQueryCache'
import { getInternalTenderCaseByEntrustment } from '../../../services/task/tenderTasks'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import type { Project } from '../../../types'
import type { InternalTenderDictionaryItem, InternalTenderEntrustmentAcceptance, InternalTenderEntrustmentDetail, InternalTenderEntrustmentSubmissionRow } from '../../../services/tender/entrustments'
import { internalAuthorizationKey, useInternalTenderEntrustmentSubmissionHistoryQuery, useInternalTenderEntrustmentSubmissionQuery } from '../../../services/internalTenderQueries'
import { BOND_EXEMPTION, dictionaryName, instant, localDateTime, type TenderDictionarySet } from '../../../services/internalEntrustmentMapping'
import { entrustmentPartyLabel } from '../../../config/entrustment'
import { statusLabel as enumStatusLabel, statusTagMeta } from '../../../../../shared/labels/statusCatalog'

import { canReviewRow, display, editLabel } from '../../../components/entrustment/entrustmentPresentation'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const props = defineProps<{ id: string }>()
const emit = defineEmits<{ 'update:usesPage': [value: boolean] }>()
const route = useRoute()
const router = useRouter()
const reason = ref('')
const openingDeadline = ref('')
const canReviewSelected = computed(() => {
  const row = detail.value?.entrustment
  return row ? canReviewRow(row) : false
})
const canAcceptSelected = computed(() => {
  const row = detail.value?.entrustment
  if (!row || !canReviewSelected.value) return false
  const action = row.projectInputMode === 'EXISTING_PROJECT' ? 'REVIEW_ACCEPT_EXISTING_PROJECT' : 'REVIEW_ACCEPT_FILING'
  return row.allowedActions?.includes(action) === true
})
const canCreateTenderCase = computed(() => {
  return detail.value?.allowedActions?.includes('CREATE_TENDER_CASE') === true && !detail.value?.tenderCase
})
const canViewTenderCase = computed(() => Boolean(detail.value?.tenderCase))
const tenderCasePath = computed(() => detail.value?.tenderCase ? `/tenders/${encodeURIComponent(detail.value.tenderCase.caseId)}` : '')
const canLinkExistingProject = computed(() => detail.value?.filingTask?.allowedActions?.includes('COMPLETE_EXISTING_PROJECT') === true)
const canCreateProject = computed(() => Boolean(detail.value?.filingTask?.id)
  && detail.value?.filingTask?.allowedActions?.includes('COMPLETE_NEW_PROJECT') === true)
const selectedId = computed(() => props.id)
const queryClient = useQueryClient()
const detailQuery = useQuery<InternalTenderEntrustmentDetail, Error>({
  queryKey: computed(() => ['internal', 'tender', 'entrustment-detail', selectedId.value, internalAuthorizationKey()]),
  queryFn: async () => { const value = await getInternalTenderEntrustmentDetail(selectedId.value); try { value.tenderCase = await getInternalTenderCaseByEntrustment(selectedId.value) } catch { value.tenderCase = null } return value },
  enabled: computed(() => hasInternalSession.value && Boolean(selectedId.value)),
  retry: false,
})
const requestedSubmissionVersion = ref<number | null>(null)
watch(selectedId, () => { requestedSubmissionVersion.value = null })
const submissionHistoryQuery = useInternalTenderEntrustmentSubmissionHistoryQuery(selectedId)
const submissionHistory = computed<InternalTenderEntrustmentSubmissionRow[]>(() => submissionHistoryQuery.data.value ?? [])
const activeSubmissionVersion = computed(() => {
  if (!submissionHistory.value.length) return null
  return submissionHistory.value.some(item => item.submissionVersion === requestedSubmissionVersion.value)
    ? requestedSubmissionVersion.value
    : submissionHistory.value[0].submissionVersion
})
const submissionVersionModel = computed({
  get: () => activeSubmissionVersion.value,
  set: (version: number | null) => { requestedSubmissionVersion.value = version },
})
const submissionSnapshotQuery = useInternalTenderEntrustmentSubmissionQuery(selectedId, activeSubmissionVersion)
type ReviewInput = { id: string; version: number; reason: string }
const reviewMutation = useMutation(async (input: ReviewInput & { action: 'return' | 'reject' }) => {
  return reviewInternalTenderEntrustment(input.id, input.version, input.action, input.reason)
}, { retry: false })
type AcceptInput = InternalTenderEntrustmentAcceptance & { id: string; version: number }
const acceptMutation = useMutation(async (input: AcceptInput) => {
  return acceptInternalTenderEntrustment(input.id, input.version, input)
}, { retry: false })
const resubmitMutation = useMutation((input: ReviewInput) => resubmitExternalEntrustment(input.id, input.version, input.reason), { retry: false })
const projectLinkDialog = ref(false)
const projectKeyword = ref('')
const appliedProjectKeyword = ref('')
const selectedProjectId = ref('')
const projectCandidatesQuery = withCallableQueryActions(useQuery<Project[], Error>({
  queryKey: computed(() => [...projectLibraryQueryPrefix, 'filing', internalAuthorizationKey(), appliedProjectKeyword.value]),
  queryFn: ({ signal }) => findProjectsForFiling(appliedProjectKeyword.value, signal),
  enabled: computed(() => projectLinkDialog.value && hasInternalSession.value && canLinkExistingProject.value),
  retry: false,
}))
const projectCandidates = computed<Project[]>(() => projectCandidatesQuery.data.value ?? [])
const projectSearchError = computed(() => projectCandidatesQuery.error.value?.message ?? '')
const canConfirmProject = computed(() => canLinkExistingProject.value && !projectCandidatesQuery.isFetching.value
  && !projectSearchError.value && projectCandidates.value.some(project => project.id === selectedProjectId.value))
watch([selectedId, internalAuthorizationKey], () => { projectLinkDialog.value = false })
const projectLinkError = ref('')
const projectLinkMutation = useMutation(async () => {
  const task = detail.value?.filingTask
  if (!task || !canConfirmProject.value) throw new Error('请选择要关联的有效项目。')
  return completeInternalProjectFilingWithExistingProject(task.id, task.version, selectedProjectId.value)
}, { retry: false })
const projectCreateDialog = ref(false)
const projectForm = ref({ standardName: '', projectType: '' })
const projectCreateError = ref('')
const projectFilingLocation = computed(() => detail.value?.latestSubmission?.details.projectLocation?.trim() || '')
const projectFilingLocationError = computed(() => {
  if (!projectCreateDialog.value) return ''
  if (!detail.value?.latestSubmission) return '该委托没有可读取的已提交版本，无法创建项目。'
  if (!projectFilingLocation.value) return '委托最近一次提交版本未填写项目所在地，无法创建项目。'
  return ''
})
const projectTypesQuery = withCallableQueryActions(useQuery<InternalTenderDictionaryItem[], Error>({
  queryKey: computed(() => referenceQueryKeys.tenderDictionary('BUSINESS_CATEGORY', internalAuthorizationKey())),
  queryFn: () => getInternalTenderDictionaries('BUSINESS_CATEGORY'),
  enabled: computed(() => hasInternalSession.value && (projectCreateDialog.value || projectLinkDialog.value)),
  ...dictionaryQueryOptions,
}))
const projectCreateMutation = useMutation(async () => {
  const task = detail.value?.filingTask
  if (!task) throw new Error('项目建档待办已变化，请刷新委托详情。')
  const { standardName, projectType } = projectForm.value
  if (!standardName.trim() || !projectType.trim()) throw new Error('请填写项目名称并选择业务大类。')
  if (projectTypesQuery.isFetching.value || projectTypesQuery.error.value || !projectTypesQuery.data.value) throw new Error('业务大类目录尚未读取成功，请重新加载后选择。')
  if (!projectTypesQuery.data.value.some((item: InternalTenderDictionaryItem) => item.itemName === projectType && item.status === 'ACTIVE')) {
    projectForm.value.projectType = ''
    throw new Error('请选择当前有效的业务大类。')
  }
  if (!projectFilingLocation.value) throw new Error(projectFilingLocationError.value || '委托提交版本中没有项目所在地，无法创建项目。')
  return completeInternalProjectFilingWithNewProject(task.id, task.version, { standardName: standardName.trim(), location: projectFilingLocation.value, projectType: projectType.trim() })
}, { retry: false })
const detail = computed<InternalTenderEntrustmentDetail | null>(() => detailQuery.data.value ?? null)
const submittedOpeningTime = computed(() => localDateTime(detail.value?.latestSubmission?.details.openingDeadline))
watch([selectedId, () => detail.value?.entrustment.version, submittedOpeningTime], () => {
  openingDeadline.value = submittedOpeningTime.value
}, { immediate: true })
const submittedProjectType = computed(() => {
  const code = detail.value?.latestSubmission?.details.businessCategoryCode
  return projectTypesQuery.data.value?.find((item: InternalTenderDictionaryItem) => item.itemCode === code)?.itemName || ''
})
watch([projectCreateDialog, submittedProjectType], ([open, projectType]) => {
  if (open && projectType && !projectForm.value.projectType) projectForm.value.projectType = projectType
})
const loading = computed(() => reviewMutation.isLoading.value || acceptMutation.isLoading.value || resubmitMutation.isLoading.value)
const detailLoading = computed(() => detailQuery.isFetching.value && !detail.value)
const actionError = ref('')
const detailError = computed(() => detailQuery.error.value instanceof Error ? detailQuery.error.value.message : '')
const submissionHistoryLoading = computed(() => submissionHistoryQuery.isFetching.value)
const submissionHistoryError = computed(() => submissionHistoryQuery.error.value instanceof Error ? submissionHistoryQuery.error.value.message : '')
const selectedSubmission = computed(() => {
  const result = submissionSnapshotQuery.data.value
  return result && result.submission.entrustmentId === selectedId.value && result.submission.submissionVersion === activeSubmissionVersion.value
    ? result
    : null
})
const submittedDetails = computed(() => selectedSubmission.value?.details ?? null)
// 提交快照只保存字典编码；承揽资质/工程造价的中文名称按受保护字典接口映射，历史停用编码回退显示原编码。
const snapshotDictionaryTypes = ['BOND_TYPE', 'QUALIFICATION_LEVEL', 'COST_SCOPE', 'COST_DEFINITION'] as const
const snapshotDictionariesQuery = useQuery<TenderDictionarySet, Error>({
  queryKey: computed(() => ['internal', 'tender', 'dictionaries', snapshotDictionaryTypes, internalAuthorizationKey()]),
  queryFn: async () => Object.fromEntries(await Promise.all(snapshotDictionaryTypes.map(async type => [type, await queryClient.fetchQuery(referenceQueryKeys.tenderDictionary(type, internalAuthorizationKey()), () => getInternalTenderDictionaries(type), dictionaryQueryOptions)] as const))),
  enabled: computed(() => hasInternalSession.value && Boolean(submittedDetails.value)),
  retry: false,
})
const snapshotDictionaryLabel = (type: typeof snapshotDictionaryTypes[number], code: unknown) =>
  type === 'BOND_TYPE' && code === BOND_EXEMPTION.code
    ? BOND_EXEMPTION.label
    : dictionaryName(snapshotDictionariesQuery.data.value?.[type], code) || '—'
const submissionSnapshotLoading = computed(() => activeSubmissionVersion.value !== null && !selectedSubmission.value && submissionSnapshotQuery.isFetching.value)
const submissionSnapshotError = computed(() => submissionSnapshotQuery.error.value instanceof Error ? submissionSnapshotQuery.error.value.message : '')

const visibleDetail = computed(() => detail.value?.entrustment)
const externalSource = computed(() => visibleDetail.value?.submissionSource === 'EXTERNAL')
const mayViewExternal = computed(() => visibleDetail.value?.id === selectedId.value && visibleDetail.value?.allowedActions?.includes('VIEW_EXTERNAL_SUBMISSION') === true)
const externalSnapshotKey = computed(() => ['internal', 'tender', 'external-submission', selectedId.value, visibleDetail.value?.version, internalAuthorizationKey()])
const externalSnapshot = useQuery({
  queryKey: externalSnapshotKey,
  queryFn: ({ signal }) => getExternalEntrustmentSubmission(selectedId.value, signal),
  enabled: computed(() => hasInternalSession.value && mayViewExternal.value), retry: false, staleTime: 0, cacheTime: 0, refetchOnWindowFocus: false,
})
const canAcceptExternal = computed(() => externalSource.value && visibleDetail.value?.status === 'SUBMITTED'
  && ['REVIEW_ACCEPT_EXISTING_PROJECT', 'REVIEW_ACCEPT_FILING'].some(action => visibleDetail.value?.allowedActions?.includes(action)))
const reviewUsesPage = computed(() => canAcceptExternal.value && mayViewExternal.value)
const usesPage = computed(() => !hasInternalSession.value || detailLoading.value || reviewUsesPage.value)
watch(usesPage, value => emit('update:usesPage', value), { immediate: true })
const detailContainerProps = computed(() => usesPage.value ? {} : {
  modelValue: true,
  title: '投标委托详情',
  destroyOnClose: true,
  'onUpdate:modelValue': closeDrawer,
})
const externalReview = computed(() => {
  const row = visibleDetail.value
  const submission = externalSnapshot.data.value
  return row && reviewUsesPage.value && submission && !externalSnapshot.error.value ? { row, submission } : null
})
const externalReviewLoading = computed(() => reviewUsesPage.value && externalSnapshot.isFetching.value && !externalSnapshot.data.value)
const reviewDecisions = [
  { command: 'return', permission: 'REVIEW_RETURN', label: '退回补充' },
  { command: 'reject', permission: 'REVIEW_REJECT', label: '驳回' },
] as const
const permittedReviewDecisions = computed(() => canReviewSelected.value
  ? reviewDecisions.filter(({ permission }) => visibleDetail.value?.allowedActions?.includes(permission) === true)
  : [])
const canResubmitExternal = computed(() => externalSource.value && visibleDetail.value?.allowedActions?.includes('EXTERNAL_RESUBMIT') === true)
watch([selectedId, internalAuthorizationKey], () => { reason.value = ''; actionError.value = '' })
const detailEditLabel = computed(() => visibleDetail.value ? editLabel(visibleDetail.value) : '')
const filingStatus = computed(() => {
  const task = detail.value?.filingTask
  if (task) return enumStatusLabel('bid.entrustmentFiling', task.status)
  const entrustment = visibleDetail.value
  if (!entrustment || entrustment.status !== 'ACCEPTED') return ''
  if (entrustment.projectId) return '已关联项目'
  if (entrustment.projectInputMode === 'NEW_PROJECT_DECLARATION') return '待项目库办理'
  return ''
})
const detailFields = [
  ['reportingCustomerName', '报备客户名称'], ['reportingCustomerContact', '报备客户联系方式'], ['businessContact', '商务联系人'],
  ['projectLocation', '项目所在地'], ['registrationUrl', '报名网址'], ['registrationDeadline', '报名截止时间'],
  ['questionDeadline', '答疑截止时间'], ['bondDeadline', '保证金截止时间'], ['openingDeadline', '开标截止时间'],
  ['projectAmount', '项目标的额（万元）'], ['bondAmount', '保证金金额（元）'], ['registrationFeeRequired', '是否需要报名费'],
  ['registrationFee', '报名费（元）'], ['supervisorNoActiveProjectRequired', '是否要求总监无在建工程'],
] as const

function amountUnit(value: string): string { return ({ CNY_WAN: '万元', CNY: '元' } as Record<string, string>)[value] || '单位待确认' }

function loadDetail() {
  actionError.value = ''
  return Promise.all([
    queryClient.refetchQueries(['internal', 'tender', 'entrustment-detail', selectedId.value]),
    loadSubmissionHistory(),
  ])
}
function loadSubmissionHistory() {
  return queryClient.refetchQueries(['internal', 'tender', 'entrustment-submissions', selectedId.value])
}
function loadSubmissionSnapshot() {
  const version = activeSubmissionVersion.value
  if (version === null) return Promise.resolve()
  return queryClient.refetchQueries(['internal', 'tender', 'entrustment-submission', selectedId.value, version])
}

function projectTypeLabel(project: Project) {
  const label = dictionaryName(projectTypesQuery.data.value, project.businessCategoryCode || project.type)
  return /[\u4e00-\u9fff]/.test(label) ? label : '类型待补充'
}

function searchProjectCandidates() {
  selectedProjectId.value = ''
  projectLinkError.value = ''
  const keyword = projectKeyword.value.trim()
  if (keyword !== appliedProjectKeyword.value) appliedProjectKeyword.value = keyword
  else if (!projectCandidatesQuery.isFetching.value) void projectCandidatesQuery.refetch()
}

function openProjectLinkDialog() {
  projectKeyword.value = ''
  appliedProjectKeyword.value = ''
  selectedProjectId.value = ''
  projectLinkError.value = ''
  projectLinkDialog.value = true
}

async function linkExistingProject() {
  projectLinkError.value = ''
  try {
    await projectLinkMutation.mutateAsync()
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'entrustment-detail', selectedId.value]),
      queryClient.invalidateQueries(['internal', 'tender', 'entrustments']),
    ])
    projectLinkDialog.value = false
  } catch (error) {
    projectLinkError.value = error instanceof Error ? error.message : '关联项目失败。'
  }
}

function openProjectCreateDialog() {
  projectForm.value = {
    standardName: detail.value?.entrustment.projectNameSnapshot ?? '',
    projectType: submittedProjectType.value,
  }
  projectCreateError.value = ''
  projectCreateDialog.value = true
}

async function createProject() {
  projectCreateError.value = ''
  try {
    await projectCreateMutation.mutateAsync()
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'entrustment-detail', selectedId.value]),
      queryClient.invalidateQueries(['internal', 'tender', 'entrustments']),
    ])
    projectCreateDialog.value = false
  } catch (error) {
    projectCreateError.value = error instanceof Error ? error.message : '新建项目失败。'
  }
}

async function review(action: 'return' | 'reject') {
  const current = detail.value?.entrustment
  if (!current || !canReviewSelected.value || loading.value || current.allowedActions && !current.allowedActions.includes(action === 'return' ? 'REVIEW_RETURN' : 'REVIEW_REJECT')) return
  if (!reason.value.trim()) { actionError.value = '请填写审核意见。'; return }
  actionError.value = ''
  try {
    await reviewMutation.mutateAsync({ id: current.id, version: current.version, action, reason: reason.value.trim() })
    reason.value = ''
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'entrustments']),
      queryClient.invalidateQueries(['internal', 'tender', 'entrustment-detail', current.id]),
    ])
  } catch (e) { actionError.value = (e as Error).message }
}

async function resubmitExternal() {
  const current = visibleDetail.value
  if (!current || !canResubmitExternal.value || loading.value) return
  if (!reason.value.trim()) { actionError.value = '请填写与客户线下核实后的重新提审说明。'; return }
  actionError.value = ''
  try {
    await resubmitMutation.mutateAsync({ id: current.id, version: current.version, reason: reason.value.trim() })
    reason.value = ''
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'entrustments']),
      queryClient.invalidateQueries(['internal', 'tender', 'entrustment-detail', current.id]),
    ])
  } catch (error) { actionError.value = error instanceof Error ? error.message : '重新提审失败。' }
}

async function accept(externalInput?: AcceptInput) {
  const current = detail.value?.entrustment
  if (!current || loading.value || (externalInput ? !canAcceptExternal.value : externalSource.value || !canAcceptSelected.value)) return
  if (externalInput && (externalInput.id !== current.id || externalInput.version !== current.version)) {
    actionError.value = '委托状态或版本已变化，请重新核对后审核。'
    return
  }
  actionError.value = ''
  try {
    const input = externalInput ?? {
      mode: current.projectInputMode, projectId: current.projectId,
      openingDeadline: openingDeadline.value === submittedOpeningTime.value ? null : instant(openingDeadline.value),
    }
    await acceptMutation.mutateAsync({ ...input, id: current.id, version: current.version })
    await Promise.all([
      queryClient.invalidateQueries(['internal', 'tender', 'entrustment-submissions', current.id]),
      queryClient.invalidateQueries(['internal', 'tender', 'entrustments']),
      queryClient.invalidateQueries(['internal', 'tender', 'entrustment-detail', current.id]),
    ])
  } catch (e) { actionError.value = (e as Error).message }
}

function closeDrawer(open: boolean) {
  if (open) return
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && router.resolve(previous).name === 'entrustment-data') {
    router.back()
    return
  }
  void router.replace({ name: 'entrustment-data', query: route.query })
}
</script>

<template>
  <div class="entrustment-page">
    <el-result v-if="!hasInternalSession" icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '使用右上角“连接后端”登录后读取授权范围内的委托。'" />
    <template v-else>
      <component :is="usesPage ? 'div' : DetailDrawer" v-bind="detailContainerProps">
      <ResourceState :loading="detailLoading || externalReviewLoading" :error="detailError" :empty="!visibleDetail" @retry="loadDetail">
        <EntrustmentForm v-if="externalReview" :key="externalReview.row.version" :review="externalReview" :review-busy="loading" @accept="accept">
          <template #review-source>
            <ExternalEntrustmentSource :submission="externalReview.submission" />
          </template>
          <template #review-opinion>
            <h2 class="form-divider">主管审核</h2>
            <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
            <el-form-item v-if="permittedReviewDecisions.length" label="审核意见">
              <el-input v-model="reason" type="textarea" :rows="3" aria-label="审核意见" placeholder="退回或驳回时必须填写审核意见" />
            </el-form-item>
          </template>
          <template #review-decisions>
            <el-button v-for="decision in permittedReviewDecisions" :key="decision.command" :loading="loading"
              @click="review(decision.command)">{{ decision.label }}</el-button>
          </template>
        </EntrustmentForm>
        <section v-else-if="visibleDetail" class="entrust-detail" :class="{ 'entrustment-form': reviewUsesPage }">
          <h1 v-if="reviewUsesPage">审核投标委托</h1>
          <h2 class="entrust-detail__name">{{ visibleDetail.declaredProjectName || visibleDetail.projectNameSnapshot || '项目名称待补充' }}</h2>
          <p class="entrust-detail__status">{{ visibleDetail.code }} <el-tag size="small" :type="statusTagMeta('bid.entrustment', visibleDetail.status).tone">{{ statusTagMeta('bid.entrustment', visibleDetail.status).label }}</el-tag></p>
          <ExternalEntrustmentSource v-if="externalSource && mayViewExternal && externalSnapshot.data.value && !externalSnapshot.error.value"
            :submission="externalSnapshot.data.value" expanded />
          <div v-else-if="externalSource && mayViewExternal && externalSnapshot.error.value" class="submission-history">
            <el-alert title="客户报备读取失败" :description="externalSnapshot.error.value.message" type="error" :closable="false" show-icon />
            <ActionButton @click="externalSnapshot.refetch.value()">重新加载客户报备</ActionButton>
          </div>
          <p v-else-if="externalSource && mayViewExternal" role="status">正在读取客户报备…</p>
          <p v-else-if="externalSource" class="submission-history">仅有权限的投标主管可查看客户原始提交资料。</p>
          <div v-if="detailEditLabel && !externalSource" class="review-actions"><el-button @click="router.push({ name: 'entrustment-edit', params: { id: visibleDetail.id } })">{{ detailEditLabel }}</el-button></div>
          <p v-if="visibleDetail.status === 'ACCEPTED' && detail?.acceptedOpeningDeadline">接受时确认的开标时间：{{ display(detail.acceptedOpeningDeadline) }}</p>
          <div v-if="canCreateTenderCase || canViewTenderCase" class="review-actions"><el-button type="primary" @click="router.push(canViewTenderCase ? tenderCasePath : `/tenders/new?entrustmentId=${encodeURIComponent(visibleDetail.id)}`)">{{ canViewTenderCase ? '查看投标任务' : '创建投标任务' }}</el-button></div>
          <section v-if="detail?.tenderCase" class="submission-history"><h3>投标任务</h3><dl class="task-summary"><div><dt>任务编号</dt><dd>{{ detail.tenderCase.caseCode }}</dd></div><div><dt>任务名称</dt><dd>{{ detail.tenderCase.caseName || detail.tenderCase.projectName || '—' }}</dd></div><div><dt>负责人</dt><dd>{{ detail.tenderCase.responsibleDisplayName || detail.tenderCase.responsibleAccountId }}</dd></div><div><dt>执行人安排</dt><dd>由负责人在一级任务详情的二级任务卡片中逐项安排</dd></div><div><dt>任务状态</dt><dd>{{ enumStatusLabel('bid.case', detail.tenderCase.status) }}</dd></div></dl></section>
          <section v-if="filingStatus" class="submission-history button-layout">
            <h3>项目关联进度</h3>
            <p>{{ filingStatus }}<span v-if="detail?.filingTask?.code"> · {{ detail.filingTask.code }}</span></p>
            <p v-if="detail?.filingTask?.status === 'RETURNED_FOR_SUPPLEMENT' && detail.filingTask.supplementReason">需补充：{{ detail.filingTask.supplementReason }}</p>
            <el-button v-if="canLinkExistingProject" type="primary" @click="openProjectLinkDialog">关联已有项目</el-button>
            <el-button v-if="canCreateProject" @click="openProjectCreateDialog">新建项目</el-button>
            <p v-else-if="detail?.filingTask && ['PENDING', 'RETURNED_FOR_SUPPLEMENT'].includes(detail.filingTask.status)" class="project-link-permission-note">当前账号没有项目建档权限，请同部门投标主管办理项目关联或新建项目。</p>
          </section>
          <section v-if="!canAcceptExternal || submissionHistory.length || submissionHistoryError" class="submission-history">
            <h3>提交版本历史</h3>
            <template v-if="submissionHistoryError">
              <el-alert title="提交历史加载失败" :description="submissionHistoryError" type="error" :closable="false" show-icon />
              <ActionButton @click="loadSubmissionHistory">重新加载提交历史</ActionButton>
            </template>
            <el-skeleton v-else-if="submissionHistoryLoading" :rows="3" animated />
            <template v-else-if="submissionHistory.length">
              <div class="submission-history__selector"><span>查看版本</span><el-select v-model="submissionVersionModel" aria-label="提交历史版本" size="small"><el-option v-for="item in submissionHistory" :key="item.submissionId" :value="item.submissionVersion" :label="`第 ${item.submissionVersion} 版 · ${display(item.submittedAt)}`" /></el-select></div>
              <template v-if="submissionSnapshotError">
                <el-alert title="所选提交快照加载失败" :description="submissionSnapshotError" type="error" :closable="false" show-icon />
                <ActionButton @click="loadSubmissionSnapshot">重新加载所选版本</ActionButton>
              </template>
              <el-skeleton v-else-if="submissionSnapshotLoading" :rows="6" animated />
              <template v-else-if="submittedDetails && selectedSubmission">
                <h3>提交快照</h3>
                <dl>
                  <div><dt>委托名称</dt><dd>{{ display(selectedSubmission.declaredProjectName) }}</dd></div>
                  <div><dt>项目名称</dt><dd>{{ display(selectedSubmission.projectNameSnapshot) }}</dd></div>
                  <div><dt>保证金类型</dt><dd>{{ snapshotDictionaryLabel('BOND_TYPE', submittedDetails.bondTypeCode) }}</dd></div>
                  <div v-for="[key,label] in detailFields" :key="key"><dt>{{ label }}</dt><dd>{{ display(submittedDetails[key]) }}</dd></div>
                </dl>
                <template v-if="submittedDetails.bondAccount">
                  <h3>保证金 / 保函费账户</h3>
                  <dl>
                    <div><dt>账户名称</dt><dd>{{ display(submittedDetails.bondAccount.accountName) }}</dd></div>
                    <div><dt>所在城市</dt><dd>{{ display(submittedDetails.bondAccount.city) }}</dd></div>
                    <div><dt>开户银行</dt><dd>{{ display(submittedDetails.bondAccount.bankName) }}</dd></div>
                    <div><dt>银行账号</dt><dd>{{ maskFinanceAccountNumber(submittedDetails.bondAccount.accountNumber) || '—' }}</dd></div>
                    <div v-if="submittedDetails.bondAccount.accountReferenceId"><dt>账套登记</dt><dd>已绑定银行卡</dd></div>
                    <div><dt>回单备注</dt><dd>{{ display(submittedDetails.bondAccount.receiptRemark) }}</dd></div>
                  </dl>
                </template>
                <template v-if="submittedDetails.counterparties?.length"><h3>参与单位</h3><el-table :data="submittedDetails.counterparties" border><el-table-column label="单位角色"><template #default="{ row }">{{ entrustmentPartyLabel(row.role) }}</template></el-table-column><el-table-column prop="partyName" label="单位名称"/><el-table-column prop="contactName" label="联系人"/><el-table-column prop="contactDetail" label="联系方式"/></el-table></template>
                <template v-if="submittedDetails.qualifications?.length"><h3>承揽资质</h3><el-table :data="submittedDetails.qualifications" border><el-table-column prop="qualificationName" label="资质名称"/><el-table-column label="资质等级"><template #default="{ row }">{{ snapshotDictionaryLabel('QUALIFICATION_LEVEL', row.qualificationLevelCode) }}</template></el-table-column></el-table></template>
                <template v-if="submittedDetails.costEstimates?.length"><h3>工程造价</h3><el-table :data="submittedDetails.costEstimates" border><el-table-column label="工程范围"><template #default="{ row }">{{ snapshotDictionaryLabel('COST_SCOPE', row.engineeringScopeCode) }}</template></el-table-column><el-table-column label="造价口径"><template #default="{ row }">{{ snapshotDictionaryLabel('COST_DEFINITION', row.costDefinitionCode) }}</template></el-table-column><el-table-column prop="amount" label="金额"/><el-table-column label="金额单位"><template #default="{ row }">{{ amountUnit(row.amountUnit) }}</template></el-table-column></el-table></template>
                <p class="snapshot-note">提交版本：{{ selectedSubmission.submission.submissionVersion }} · 提交时间：{{ display(selectedSubmission.submission.submittedAt) }}</p>
              </template>
              <el-alert v-else title="所选提交快照暂不可用" description="未返回与所选版本匹配的快照，未显示其他版本内容。" type="error" :closable="false" show-icon />
            </template>
            <el-empty v-else description="该记录尚无提交历史。" :image-size="90" />
          </section>
          <section v-if="canReviewSelected || canResubmitExternal" class="entrust-review-panel">
            <h2 class="form-divider">主管审核</h2>
            <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
            <el-form-item v-if="canAcceptSelected && !externalSource" label="开标时间">
              <el-date-picker v-model="openingDeadline" type="datetime" format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" aria-label="开标时间" placeholder="按招标公告填写" :clearable="false" :disabled="loading" />
            </el-form-item>
            <el-form-item label="审核意见" label-position="top" class="review-opinion">
              <el-input v-model="reason" :disabled="loading" type="textarea" :rows="3" aria-label="审核意见"
                :placeholder="canResubmitExternal ? '请填写线下核实说明' : '退回或驳回时必须填写审核意见'" />
            </el-form-item>
            <div class="review-actions button-group">
              <el-button v-for="decision in permittedReviewDecisions" :key="decision.command" :loading="loading"
                @click="review(decision.command)">{{ decision.label }}</el-button>
              <el-button v-if="canResubmitExternal" :loading="loading" @click="resubmitExternal">线下核实后重新提审</el-button>
              <el-button v-if="canAcceptSelected && !externalSource" type="primary" :loading="loading" @click="accept()">{{ visibleDetail.projectInputMode === 'EXISTING_PROJECT' ? '接受委托并关联项目' : '接受并创建建档待办' }}</el-button>
            </div>
          </section>
        </section>
      </ResourceState>
      </component>
      <el-dialog v-model="projectLinkDialog" title="关联已有项目" width="min(680px, 92vw)" destroy-on-close>
        <p class="project-link-hint">请选择要关联的公共项目。关联成功后，即可创建投标任务。</p>
        <div class="project-link-search">
          <el-input v-model="projectKeyword" clearable placeholder="按项目名称、编号搜索" @keyup.enter="searchProjectCandidates" @clear="searchProjectCandidates" />
          <el-button type="primary" :loading="projectCandidatesQuery.isFetching.value" @click="searchProjectCandidates">查询</el-button>
        </div>
        <el-alert v-if="projectLinkError" type="error" :title="projectLinkError" :closable="false" show-icon />
        <ResourceState :loading="projectCandidatesQuery.isFetching.value" :error="projectSearchError" :empty="!projectCandidates.length"
          :empty-description="appliedProjectKeyword ? '未找到匹配的项目名称或编号' : '暂无可关联的有效项目'" @retry="projectCandidatesQuery.refetch()">
          <el-radio-group v-model="selectedProjectId" class="project-link-options">
            <el-radio v-for="project in projectCandidates" :key="project.id" :value="project.id" border>
              <strong>{{ project.name }}</strong><span>{{ project.code && project.code !== project.id ? project.code : '编号待补充' }} · {{ project.location || '所在地待补充' }} · {{ projectTypeLabel(project) }}</span>
            </el-radio>
          </el-radio-group>
        </ResourceState>
        <template #footer>
          <el-button @click="projectLinkDialog = false">取消</el-button>
          <el-button type="primary" :loading="projectLinkMutation.isLoading.value" :disabled="!canConfirmProject" @click="linkExistingProject">确认关联</el-button>
        </template>
      </el-dialog>
      <el-dialog v-model="projectCreateDialog" title="新建项目" width="min(620px, 92vw)" destroy-on-close>
        <el-alert v-if="projectCreateError" type="error" :title="projectCreateError" :closable="false" show-icon />
        <el-alert v-if="projectFilingLocationError" type="error" :title="projectFilingLocationError" :closable="false" show-icon />
        <el-form label-position="top" @submit.prevent="createProject">
          <el-form-item label="项目标准名称" required><el-input v-model="projectForm.standardName" maxlength="200" /></el-form-item>
          <el-form-item label="项目所在地" required><el-input :model-value="projectFilingLocation" readonly placeholder="从委托最近一次提交版本自动读取" /><div class="project-location-hint">创建项目时将直接使用该委托提交的项目所在地。</div></el-form-item>
          <el-form-item label="业务大类" required>
            <el-select v-model="projectForm.projectType" placeholder="选择业务大类" :loading="projectTypesQuery.isFetching.value" style="width:100%">
              <el-option v-for="item in projectTypesQuery.data.value || []" :key="item.itemCode" :label="item.itemName" :value="item.itemName" />
            </el-select>
          </el-form-item>
          <el-alert v-if="projectTypesQuery.error.value" type="error" title="业务大类加载失败。" :closable="false" show-icon />
          <el-alert v-else-if="!projectTypesQuery.isFetching.value && detail?.latestSubmission?.details.businessCategoryCode && !submittedProjectType && !projectForm.projectType" type="warning" title="原业务大类不在有效目录中，请重新选择。" :closable="false" show-icon />
          <el-alert v-else-if="!projectTypesQuery.isFetching.value && !projectTypesQuery.data.value?.length" type="warning" title="当前尚未配置可选业务大类。" :closable="false" show-icon />
          <ActionButton v-if="projectTypesQuery.error.value"   @click="projectTypesQuery.refetch()">重新加载业务大类</ActionButton>
        </el-form>
        <template #footer>
          <el-button @click="projectCreateDialog = false">取消</el-button>
          <el-button type="primary" :loading="projectCreateMutation.isLoading.value" :disabled="!projectFilingLocation || !projectForm.projectType || !!projectTypesQuery.error.value || !projectTypesQuery.data.value?.length" @click="createProject">创建并关联项目</el-button>
        </template>
      </el-dialog>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./EntrustmentDetail.scss"></style>
