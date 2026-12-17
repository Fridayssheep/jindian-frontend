<script setup lang="ts">
import { createUuid } from '../../../../shared/createUuid'
import { dictionaryQueryOptions, referenceQueryKeys } from '../../services/referenceQueryPolicy'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { useEditorDrafts } from '../../services/useEditorDrafts'
import { BOND_EXEMPTION } from '../../services/internalEntrustmentMapping'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { createInternalTenderCase } from '../../services/task/tenderTasks'
import type { InternalTenderCaseCreationInput } from '../../services/task/tenderTaskTypes'
import { getInternalTenderDictionaries, getInternalTenderEntrustmentDetail, listInternalTenderCaseCreationCandidates, type InternalTenderDictionaryItem, type InternalTenderEntrustmentDetail, type InternalTenderEntrustmentDetails, type InternalTenderEntrustmentPage } from '../../services/tender/entrustments'
import { hasInternalSession, internalIdentity, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { listInternalSubjects } from '../../services/finance/directory'
import { listInternalTaskTemplates, type InternalTaskTemplate } from '../../services/task/templates'
import { type InternalFinanceSubject } from '../../services/finance/types'
import { listOrganizationDepartments, listOrganizationPersons, type OrganizationDepartment, type OrganizationPersonPage } from '../../services/organizationApi'
import { tenderDictionaryLabel, useInternalTenderDictionaryQuery } from '../../services/internalTenderQueries'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const selectedEntrustmentId = ref('')
const page = ref(1)
const personKeyword = ref('')
const form = reactive({ responsibleAccountId: '', templateId: '', tenderTypeCode: '', tenderFormCode: '', registrationCompanySubjectId: '', plannedWorkPoints: 0, bidPersonAccountIds: [] as string[], bondPaymentRouteCode: '' as '' | 'DEPARTMENT_PAYS' | 'AGENT_PAYS' })
const editorDrafts = useEditorDrafts()
const draftKey = computed(() => editorDrafts.key('case-create', typeof route.query.entrustmentId === 'string' ? route.query.entrustmentId : 'new'))
const draftLoaded = ref(false)
const draftAutoSavedAt = ref<Date | null>(null)
const clearingDraft = ref(false)

// 请求键只标识一次创建意图：同一份有效输入的网络重试复用，成功或输入变化后再生成。
const requestKey = ref(createUuid())
const requestFingerprint = ref('')

const entrustmentsQuery = useQuery<InternalTenderEntrustmentPage, Error>({
  queryKey: computed(() => ['internal', 'tender', 'case-creation-candidates', internalAuthorizationKey(), page.value]),
  queryFn: () => listInternalTenderCaseCreationCandidates({ page: page.value, pageSize: 50 }),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const detailQuery = useQuery<InternalTenderEntrustmentDetail, Error>({
  queryKey: computed(() => ['internal', 'tender', 'accepted-entrustment-detail', selectedEntrustmentId.value, internalAuthorizationKey()]),
  queryFn: () => getInternalTenderEntrustmentDetail(selectedEntrustmentId.value),
  enabled: computed(() => hasInternalSession.value && Boolean(selectedEntrustmentId.value)),
  retry: false,
})
const selected = computed(() => detailQuery.data.value?.entrustment.id === selectedEntrustmentId.value ? detailQuery.data.value : undefined)
const mayCreateSelectedCase = computed(() => hasInternalSession.value
  && detailQuery.isSuccess.value
  && !detailQuery.isFetching.value
  && selected.value?.allowedActions?.includes('CREATE_TENDER_CASE') === true)
const details = computed(() => selected.value?.latestSubmission?.details ?? null)
const departmentsQuery = useQuery<OrganizationDepartment[], Error>({
  queryKey: ['internal', 'organization', 'departments', 'case-create'],
  queryFn: () => listOrganizationDepartments(''),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const department = computed(() => departmentsQuery.data.value?.find((item: OrganizationDepartment) => item.departmentId === details.value?.departmentId))
const agencyBrand = computed(() => details.value?.counterparties.find((item: InternalTenderEntrustmentDetails['counterparties'][number]) => item.role === 'AGENT') || null)
const peopleQuery = useQuery<OrganizationPersonPage, Error>({
  queryKey: computed(() => referenceQueryKeys.organizationPersons(internalAuthorizationKey(), details.value?.departmentId || '', personKeyword.value, 1, 100)),
  queryFn: () => listOrganizationPersons(details.value!.departmentId, personKeyword.value, 1, 100),
  enabled: computed(() => hasInternalSession.value && Boolean(department.value)),
  retry: false,
})
const tenderTypesQuery = useQuery<InternalTenderDictionaryItem[], Error>({
  queryKey: computed(() => referenceQueryKeys.tenderDictionary('TENDER_TYPE', internalAuthorizationKey())),
  queryFn: () => getInternalTenderDictionaries('TENDER_TYPE'),
  enabled: computed(() => hasInternalSession.value),
  ...dictionaryQueryOptions,
})
const tenderFormsQuery = useQuery<InternalTenderDictionaryItem[], Error>({
  queryKey: computed(() => referenceQueryKeys.tenderDictionary('TENDER_FORM', internalAuthorizationKey())),
  queryFn: () => getInternalTenderDictionaries('TENDER_FORM'),
  enabled: computed(() => hasInternalSession.value),
  ...dictionaryQueryOptions,
})
const templatesQuery = useQuery<InternalTaskTemplate[], Error>({
  queryKey: ['internal', 'tender', 'templates', 'PUBLISHED'],
  queryFn: () => listInternalTaskTemplates('PUBLISHED'),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const brandSubjectsQuery = useQuery<InternalFinanceSubject[], Error>({
  queryKey: computed(() => ['internal', 'subjects', 'ACTIVE', 'AGENT', internalAuthorizationKey()]),
  queryFn: () => listInternalSubjects('AGENT'),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const publishedTemplates = computed(() => (templatesQuery.data.value ?? []).filter((item: InternalTaskTemplate) => item.status === 'PUBLISHED'))
const createMutation = useMutation((input: InternalTenderCaseCreationInput) => createInternalTenderCase(input), { retry: false })
const rows = computed(() => entrustmentsQuery.data.value?.items ?? [])
const restoredCandidateQuery = useQuery<InternalTenderEntrustmentPage, Error>({
  queryKey: computed(() => ['internal', 'tender', 'case-creation-candidate', selectedEntrustmentId.value, internalAuthorizationKey()]),
  queryFn: () => listInternalTenderCaseCreationCandidates({ entrustmentId: selectedEntrustmentId.value, page: 1, pageSize: 1 }),
  enabled: computed(() => hasInternalSession.value
    && Boolean(selectedEntrustmentId.value)
    && !entrustmentsQuery.isFetching.value
    && !rows.value.some((row: InternalTenderEntrustmentPage['items'][number]) => row.id === selectedEntrustmentId.value)),
  retry: false,
})
const restoredCandidate = computed(() => restoredCandidateQuery.data.value?.items.find((row: InternalTenderEntrustmentPage['items'][number]) => row.id === selectedEntrustmentId.value))
const selectedOutsidePage = computed(() => Boolean(restoredCandidate.value))
const isSelectedCandidate = computed(() => rows.value.some((row: InternalTenderEntrustmentPage['items'][number]) => row.id === selectedEntrustmentId.value)
  || restoredCandidate.value?.id === selectedEntrustmentId.value)
const invalidSelectedCandidate = computed(() => Boolean(selectedEntrustmentId.value)
  && restoredCandidateQuery.isSuccess.value
  && !isSelectedCandidate.value)
const people = computed(() => (peopleQuery.data.value?.results.items ?? []).filter((item: OrganizationPersonPage['results']['items'][number]) => item.status === 'ACTIVE' && item.departmentId === details.value?.departmentId && item.accountId))
const tenderTypes = computed(() => (tenderTypesQuery.data.value ?? []).filter((item: InternalTenderDictionaryItem) => item.status === 'ACTIVE'))
const tenderForms = computed(() => (tenderFormsQuery.data.value ?? []).filter((item: InternalTenderDictionaryItem) => item.status === 'ACTIVE'))
// 只读区展示委托提交时的业务类别/工程类别编码，按受保护字典接口映射为中文名称。
const businessCategoriesQuery = useInternalTenderDictionaryQuery('BUSINESS_CATEGORY')
const engineeringTypesQuery = useInternalTenderDictionaryQuery('ENGINEERING_TYPE')
const businessCategoryItems = computed(() => businessCategoriesQuery.data.value ?? [])
const engineeringTypeItems = computed(() => engineeringTypesQuery.data.value ?? [])
const dictionaryLabel = (items: readonly InternalTenderDictionaryItem[] | undefined, value: unknown) =>
  typeof value === 'string' && value ? tenderDictionaryLabel(items, value) : '未填写'
const brandCompanies = computed<InternalFinanceSubject[]>(() => (brandSubjectsQuery.data.value ?? [])
  .filter((item: InternalFinanceSubject) => item.subjectType === 'AGENT' && item.status === 'ACTIVE'))
const selectedCompany = computed(() => brandCompanies.value.find(item => item.subjectId === form.registrationCompanySubjectId))
const companyIssue = computed(() => {
  if (brandSubjectsQuery.error.value) return '承揽方目录读取失败，请重新加载选项'
  if (!brandSubjectsQuery.isSuccess.value) return '正在读取承揽方目录…'
  if (!selectedCompany.value) return '请从有效品牌公司中选择承揽方'
  return ''
})

function creationInput(): Omit<InternalTenderCaseCreationInput, 'requestKey'> {
  return {
    entrustmentId: selectedEntrustmentId.value,
    ...form,
    bondPaymentRouteCode: form.bondPaymentRouteCode || null,
    bondEntrustmentStatus: details.value?.bondTypeCode === 'BID_BOND' ? 'UNRECORDED' : null,
    commissionCollectionRouteCode: null,
    registrationCompanyName: selectedCompany.value?.subjectName || '',
  }
}

function saveDraft() {
  if (!draftLoaded.value || clearingDraft.value) return
  try {
    editorDrafts.write(draftKey.value, JSON.stringify({
      selectedEntrustmentId: selectedEntrustmentId.value,
      ...form,
      responsibleSelectionVersion: 1,
      requestKey: requestKey.value,
      requestFingerprint: requestFingerprint.value,
    }), 'local')
    draftAutoSavedAt.value = new Date()
  } catch {
    // 本机存储不可用时不阻断真实后端提交。
  }
}
const codeLabels: Record<string, string> = {
  FEASIBILITY_APPROVAL: '可行性研究审批', MINING: '矿山工程', BID_BOND: '投标保证金', BID_GUARANTEE_FEE: '投标保函费',
  [BOND_EXEMPTION.code]: BOND_EXEMPTION.label,
}
const displayCode = (value: unknown) => typeof value === 'string' ? (codeLabels[value] || value || '未填写') : '未填写'
const ownerCompany = computed(() => details.value?.counterparties.find((item: InternalTenderEntrustmentDetails['counterparties'][number]) => item.role === 'OWNER')?.partyName || '未填写')
const tenderFormName = computed(() => tenderForms.value.find((item: InternalTenderDictionaryItem) => item.itemCode === form.tenderFormCode)?.itemName || form.tenderFormCode || '未选择')
const linkedTenderRows = computed(() => selected.value ? [{
  name: selected.value.latestSubmission?.projectNameSnapshot?.trim() || selected.value.entrustment.projectNameSnapshot || '未填写',
  form: tenderFormName.value,
  company: selectedCompany.value?.subjectName || '未选择',
  people: '负责人后续安排执行人',
}] : [])
const loading = computed(() => detailQuery.isFetching.value || createMutation.isLoading.value)
const errorMessage = computed(() => {
  const error = createMutation.error.value || detailQuery.error.value
  return error instanceof Error ? error.message : ''
})
const sourceError = computed(() => {
  if (details.value?.departmentId && departmentsQuery.data.value && !department.value) return '当前账号可见的经营主体中找不到该委托的投标部门，请管理员核对部门归属和账号授权。'
  const error = entrustmentsQuery.error.value || restoredCandidateQuery.error.value || departmentsQuery.error.value || peopleQuery.error.value || tenderTypesQuery.error.value || tenderFormsQuery.error.value || templatesQuery.error.value || brandSubjectsQuery.error.value
  return error instanceof Error ? error.message : ''
})
const creationReadinessIssues = computed(() => {
  const issues: string[] = []
  if (selected.value?.entrustment.status !== 'ACCEPTED' || !selected.value.entrustment.projectId || !details.value) issues.push('投标委托尚未接受或关联项目')
  if (!form.responsibleAccountId) issues.push('请选择一级任务负责人')
  if (form.templateId && templatesQuery.isSuccess.value && !publishedTemplates.value.some((item: InternalTaskTemplate) => item.templateId === form.templateId)) issues.push('所选二级任务模板已失效，请重新选择或清空后使用分类默认模板')
  if (!form.tenderTypeCode) issues.push('请选择投标类型')
  if (!form.tenderFormCode) issues.push('请选择投标形式')
  if (companyIssue.value) issues.push(companyIssue.value)
  const bondType = details.value?.bondTypeCode
  const bondAmount = Number(details.value?.bondAmount ?? 0)
  if ((bondType === 'BID_BOND' || bondType === 'BID_GUARANTEE_FEE') && !(bondAmount > 0)) {
    issues.push('来源委托已选择收取保证金或保函费，金额须大于零')
  } else if (bondType === 'BID_GUARANTEE_FEE' && !form.bondPaymentRouteCode) {
    issues.push('请选择投标保函费承担路线')
  }
  return issues
})

// 切换委托时先清理原选择，再恢复同一委托的草稿或带入新默认值。
watch(selectedEntrustmentId, () => {
  form.bondPaymentRouteCode = ''
  form.registrationCompanySubjectId = ''
  form.responsibleAccountId = ''
  form.bidPersonAccountIds = []
}, { flush: 'sync' })
watch([form, selectedEntrustmentId], saveDraft, { deep: true })

try {
  const raw = editorDrafts.read(draftKey.value, 'local')
  if (raw) {
    const draft = JSON.parse(raw) as Record<string, unknown>
    selectedEntrustmentId.value = typeof draft.selectedEntrustmentId === 'string' ? draft.selectedEntrustmentId : ''
    for (const key of ['templateId', 'tenderTypeCode', 'tenderFormCode', 'registrationCompanySubjectId', 'bondPaymentRouteCode'] as const) if (typeof draft[key] === 'string') form[key] = draft[key] as never
    // 旧草稿无法区分手选与自动填入的主管；只重置负责人，其余填写保留。
    if (draft.responsibleSelectionVersion === 1 && typeof draft.responsibleAccountId === 'string') form.responsibleAccountId = draft.responsibleAccountId
    if (typeof draft.plannedWorkPoints === 'number') form.plannedWorkPoints = draft.plannedWorkPoints
    if (Array.isArray(draft.bidPersonAccountIds)) form.bidPersonAccountIds = draft.bidPersonAccountIds.filter((value): value is string => typeof value === 'string')
    if (typeof draft.requestKey === 'string' && draft.requestKey.trim()) requestKey.value = draft.requestKey.trim()
    if (typeof draft.requestFingerprint === 'string') requestFingerprint.value = draft.requestFingerprint
  }
} catch { /* Ignore malformed local draft; business data remains server-owned. */ }
if (typeof route.query.entrustmentId === 'string' && route.query.entrustmentId !== selectedEntrustmentId.value) {
  selectedEntrustmentId.value = route.query.entrustmentId
}
draftLoaded.value = true
const defaultCompanyId = computed(() => brandCompanies.value.find(item => item.subjectId === agencyBrand.value?.financeSubjectId)?.subjectId)
watch([selectedEntrustmentId, defaultCompanyId], () => {
  if (!form.registrationCompanySubjectId && defaultCompanyId.value) form.registrationCompanySubjectId = defaultCompanyId.value
}, { immediate: true })

function clearDraft() {
  clearingDraft.value = true
  editorDrafts.remove(draftKey.value, 'local')
  draftAutoSavedAt.value = null
  selectedEntrustmentId.value = ''
  requestKey.value = createUuid()
  requestFingerprint.value = ''
  Object.assign(form, { responsibleAccountId: '', templateId: '', tenderTypeCode: '', tenderFormCode: '', registrationCompanySubjectId: '', plannedWorkPoints: 0, bidPersonAccountIds: [], bondPaymentRouteCode: '' })
  void nextTick(() => { clearingDraft.value = false })
}

function reloadSources() {
  void entrustmentsQuery.refetch.value()
  if (selectedEntrustmentId.value) void detailQuery.refetch.value()
  void departmentsQuery.refetch.value()
  if (department.value) void peopleQuery.refetch.value()
  void tenderTypesQuery.refetch.value()
  void tenderFormsQuery.refetch.value()
  void templatesQuery.refetch.value()
  void brandSubjectsQuery.refetch.value()
}

async function submit() {
  if (!mayCreateSelectedCase.value) {
    ElMessage.error('当前无法从该委托创建投标任务。')
    return
  }
  if (creationReadinessIssues.value.length) {
    ElMessage.error(creationReadinessIssues.value.join('；'))
    return
  }
  try {
    const input = creationInput()
    const fingerprint = JSON.stringify(input)
    if (requestFingerprint.value !== fingerprint) {
      requestKey.value = createUuid()
      requestFingerprint.value = fingerprint
      saveDraft()
    }
    const result = await createMutation.mutateAsync({ ...input, requestKey: requestKey.value })
    clearingDraft.value = true
    editorDrafts.remove(draftKey.value, 'local')
    requestKey.value = createUuid()
    requestFingerprint.value = ''
    await queryClient.invalidateQueries(['internal', 'tender', 'cases'])
    await queryClient.invalidateQueries(['internal', 'tender', 'case-creation-candidates'])
    await queryClient.invalidateQueries(['internal', 'tender', 'accepted-entrustment-detail', input.entrustmentId])
    ElMessage.success('投标任务已创建，已按有效模板生成二级任务。')
    await router.push(`/tenders/${encodeURIComponent(result.caseId)}`)
  } catch { /* Error state is rendered from the mutation. */ } finally {
    if (clearingDraft.value) void nextTick(() => { clearingDraft.value = false })
  }
}
</script>

<template>
  <main class="internal-case-create-page">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <el-result v-else-if="!hasInternalSession" icon="warning" title="请先连接内部后端会话" sub-title="登录后才能创建投标任务。" />
    <template v-else>
      <el-alert v-if="errorMessage" type="error" :title="errorMessage" :closable="false" show-icon />
      <el-alert v-if="sourceError" type="warning" :title="`部分选项暂时无法读取：${sourceError}`" :closable="false" show-icon><el-button @click="reloadSources">重新加载选项</el-button></el-alert>
      <section class="panel case-create-section">
        <h2>01 立项基本信息</h2>
        <el-form label-position="top">
          <el-form-item label="投标委托" required>
            <el-select v-model="selectedEntrustmentId" filterable clearable placeholder="选择已建档且尚未创建一级任务的投标委托" :loading="entrustmentsQuery.isFetching.value">
              <el-option v-if="selectedOutsidePage && restoredCandidate" :key="restoredCandidate.id" :label="`${restoredCandidate.code} · ${restoredCandidate.declaredProjectName || restoredCandidate.projectNameSnapshot}`" :value="restoredCandidate.id" />
              <el-option v-for="row in rows" :key="row.id" :label="`${row.code} · ${row.declaredProjectName || row.projectNameSnapshot}`" :value="row.id" />
            </el-select>
          </el-form-item>
          <div class="case-create-pagination button-layout"><span>当前页 {{ page }}，共 {{ entrustmentsQuery.data.value?.total || 0 }} 项候选委托</span><el-button :disabled="page <= 1" @click="page--">上一页</el-button><el-button :disabled="page * 50 >= (entrustmentsQuery.data.value?.total || 0)" @click="page++">下一页</el-button></div>
          <el-alert v-if="!entrustmentsQuery.isFetching.value && entrustmentsQuery.data.value?.total === 0" type="info" title="当前没有候选委托。已创建一级任务的委托不会重复显示。" :closable="false" show-icon />
          <div class="readonly-grid">
            <div><span>创建人</span><strong>{{ internalIdentity?.displayName || '—' }}</strong></div>
            <div><span>投标部门</span><strong>{{ department?.departmentName || (details ? '部门归属待核对' : '选择委托后显示') }}</strong></div>
            <div><span>委托方</span><strong>{{ details ? ownerCompany : '选择委托后显示' }}</strong></div>
            <div><span>项目名称</span><strong>{{ selected ? selected.entrustment.projectNameSnapshot || '未填写' : '选择委托后显示' }}</strong></div>
          </div>
          <el-alert v-if="selected && (selected.entrustment.status !== 'ACCEPTED' || !selected.entrustment.projectId)" type="warning" title="该委托尚未接受或关联项目，不能创建投标任务。" :closable="false" show-icon />
          <el-alert v-if="invalidSelectedCandidate && !mayCreateSelectedCase" type="warning" title="本机草稿中的委托不在当前候选中，请重新选择。" :closable="false" show-icon />
          <el-alert v-if="isSelectedCandidate && selected && !detailQuery.isFetching.value && !mayCreateSelectedCase" type="warning" title="当前无法从该委托创建投标任务。" :closable="false" show-icon />
        </el-form>
      </section>
      <section class="panel case-create-section">
        <h2>02 一级投标任务信息</h2>
        <div class="case-create-source" v-if="details">
          <div><span>项目所在地</span><strong>{{ details.projectLocation || '未填写' }}</strong></div>
          <div><span>业务类别</span><strong>{{ dictionaryLabel(businessCategoryItems, details.businessCategoryCode) }}</strong></div>
          <div><span>工程类别</span><strong>{{ dictionaryLabel(engineeringTypeItems, details.engineeringTypeCode) }}</strong></div>
          <div><span>项目标的额</span><strong>{{ details.projectAmount == null ? '未填写' : `${details.projectAmount} 万元` }}</strong></div>
          <div><span>报名截止时间</span><strong>{{ details.registrationDeadline || '未填写' }}</strong></div>
          <div><span>保证金截止时间</span><strong>{{ details.bondDeadline || '未填写' }}</strong></div>
          <div><span>保证金类型</span><strong>{{ displayCode(details.bondTypeCode) }}</strong></div>
          <div><span>保证金金额</span><strong>{{ details.bondAmount == null || details.bondAmount === '' ? '未填写' : `${details.bondAmount} 元` }}</strong></div>
          <div><span>总监无在建要求</span><strong>{{ details.supervisorNoActiveProjectRequired == null ? '未填写' : details.supervisorNoActiveProjectRequired ? '是' : '否' }}</strong></div>
        </div>
        <el-form label-position="top" :disabled="!mayCreateSelectedCase">
          <div class="form-grid">
            <el-form-item label="一级任务负责人" required><el-select v-model="form.responsibleAccountId" filterable placeholder="选择负责统筹本投标任务的人员" :loading="peopleQuery.isFetching.value"><el-option v-for="person in people" :key="person.accountId!" :label="person.displayName" :value="person.accountId!" /></el-select><p class="field-help">主管只在这里指定负责人；二级任务的执行人由负责人后续安排。</p></el-form-item>
            <el-form-item label="二级任务模板"><el-select v-model="form.templateId" clearable filterable placeholder="使用分类默认模板（可另选）" :loading="templatesQuery.isFetching.value"><el-option v-for="item in publishedTemplates" :key="item.templateId" :label="`${item.templateName} · v${item.currentVersion}`" :value="item.templateId" /></el-select></el-form-item>
            <el-form-item label="投标类型" required><el-select v-model="form.tenderTypeCode" placeholder="请选择" :loading="tenderTypesQuery.isFetching.value"><el-option v-for="item in tenderTypes" :key="item.itemCode" :label="item.itemName" :value="item.itemCode" /></el-select></el-form-item>
            <el-form-item v-if="details?.bondTypeCode === 'BID_GUARANTEE_FEE' && Number(details.bondAmount || 0) > 0" label="投标保函费责任" required><el-select v-model="form.bondPaymentRouteCode" placeholder="选择承担方"><el-option label="本部门承担" value="DEPARTMENT_PAYS" /><el-option label="承揽品牌承担" value="AGENT_PAYS" /></el-select></el-form-item>
            <el-form-item label="投标形式" required><el-select v-model="form.tenderFormCode" placeholder="请选择" :loading="tenderFormsQuery.isFetching.value"><el-option v-for="item in tenderForms" :key="item.itemCode" :label="item.itemName" :value="item.itemCode" /></el-select></el-form-item>
            <el-form-item label="承揽方" required>
              <el-select :model-value="selectedCompany?.subjectId" filterable :placeholder="details && companyIssue || '请选择承揽方'" :disabled="!details" :loading="brandSubjectsQuery.isFetching.value" @update:model-value="form.registrationCompanySubjectId = $event">
                <el-option v-for="company in brandCompanies" :key="company.subjectId" :label="company.subjectName" :value="company.subjectId" />
              </el-select>
            </el-form-item>
            <el-form-item label="参考工分"><span>参考工分未配置</span></el-form-item>
          </div>
        </el-form>
      </section>
      <section class="panel case-create-section"><h2>03 项目关联投标任务明细</h2><el-table :data="linkedTenderRows" border><el-table-column prop="name" label="投标任务名称" min-width="220" /><el-table-column prop="form" label="投标形式" min-width="130" /><el-table-column prop="company" label="报名公司" min-width="160" /><el-table-column prop="people" label="执行安排" min-width="220" /><template #empty><span class="muted">选择投标委托后显示关联项目明细</span></template></el-table></section>
      <footer class="case-create-actions button-layout"><span class="case-create-autosave">{{ draftAutoSavedAt ? '已自动保存本机填写' : '填写内容自动保存在本机' }}</span><el-button @click="clearDraft">清空草稿</el-button><el-button type="primary" :loading="loading" :disabled="!mayCreateSelectedCase || !department || Boolean(form.templateId) && !publishedTemplates.some((item: InternalTaskTemplate) => item.templateId === form.templateId)" @click="submit">提交创建</el-button></footer>
    </template>
  </main>
</template>

<style scoped lang="scss" src="./InternalTenderCaseCreatePage.scss"></style>
