<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { organizationApi as api, type Appointment, type BrandAccountingPreview } from '../../../services/management/organization'
import { identityWorkspaceApi, type PersonRoleGrants, type RoleGrant, type RoleGrantAccount } from '../../../services/management/accountIdentities'
import RoleGrantRevocation from '../RoleGrantRevocation/RoleGrantRevocation.vue'
import { accountingApi } from '../../../services/management/accounting'
import BrandOperationsCenterMappingWorkspace from '../BrandOperationsCenterMappingWorkspace/BrandOperationsCenterMappingWorkspace.vue'

const maintenance = useAdminWorkspaceAccess()
const props = defineProps<{ mode: string }>()
const client = useQueryClient()
const departmentId = ref(''), personId = ref(''), name = ref(''), error = ref(''), notice = ref('')
const departmentSearch = ref(''), departmentTypeFilter = ref(''), peopleSearch = ref('')
const createDepartmentOpen = ref(false), createPersonOpen = ref(false), appendAppointmentOpen = ref(false), relinkOpen = ref(false)
const endingAppointment = ref<Appointment | null>(null)
const form = reactive({ name: '', departmentType: 'BID', financeSubjectId: '' })
const revision = reactive({ name: '', departmentType: '', version: 0 })
const link = reactive({ targetSubjectId: '', reason: '' })
const linkPreview = ref<BrandAccountingPreview | null>(null)
const appointment = reactive({ departmentId: '', positionName: '' })
const types = [{ value: 'BID', label: '投标部' }, { value: 'OPERATIONS_CENTER', label: '运营中心' }, { value: 'BRAND', label: '品牌部' }]
const typeLabel = (type: string | null) => types.find(t => t.value === type)?.label || '类型待补充'
const referenceTables: Record<string, string> = { finance_subject_bank_account: '银行账户', finance_workflow_record: '财务登记与流程', financial_event: '财务事实', finance_responsibility: '财务责任', finance_obligation: '财务往来责任', brand_private_customer: '品牌私有客户', project_party: '项目参与方', business_party_ref: '业务主体引用' }
const referenceFields: Record<string, string> = { subject_id: '核算主体', finance_subject_id: '核算主体', counterparty_subject_id: '往来主体', brand_subject_id: '品牌主体', source_record_id: '来源单据', counterparty_id: '往来方', debtor_id: '债务方', creditor_id: '债权方' }
function referenceLabel(key: string) {
  const [table, field] = key.split('.')
  return (referenceTables[table] || '其他业务流程') + ' · ' + (referenceFields[field] || field || '引用')
}
const departments = useQuery(['admin-configuration', 'organization-departments'], () => api.departments()) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.departments>> | undefined> }
const people = useQuery({ queryKey: computed(() => ['admin-configuration', 'organization-people', departmentId.value]), queryFn: () => api.persons(departmentId.value), enabled: computed(() => !!departmentId.value && props.mode === 'people') }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.persons>> | undefined> }
const person = useQuery({ queryKey: computed(() => ['admin-configuration', 'organization-person', personId.value]), queryFn: () => api.person(personId.value), enabled: computed(() => !!personId.value && props.mode === 'people') }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.person>> | undefined> }
const roleGrants = useQuery({
  queryKey: computed(() => ['admin-configuration', 'account-identities', 'role-grants', personId.value]),
  queryFn: () => identityWorkspaceApi.roleGrants(personId.value),
  enabled: computed(() => props.mode === 'people' && !!personId.value),
  retry: false,
}) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<PersonRoleGrants | undefined> }
const subjects = useQuery(['admin-configuration', 'accounting', 'subjects'], accountingApi.subjects) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof accountingApi.subjects>> | undefined> }
const selected = computed(() => departments.data.value?.find(d => d.departmentId === departmentId.value))
const filteredDepartments = computed(() => (departments.data.value || []).filter(d =>
  (!departmentTypeFilter.value || d.departmentType === departmentTypeFilter.value)
  && (!departmentSearch.value.trim() || [d.departmentName, d.departmentCode].join(' ').toLowerCase().includes(departmentSearch.value.trim().toLowerCase())),
))
const filteredPeople = computed(() => (people.data.value?.results.items || []).filter(p =>
  !peopleSearch.value.trim() || [p.displayName, p.personCode, p.positionName].join(' ').toLowerCase().includes(peopleSearch.value.trim().toLowerCase()),
))
const departmentEditorOpen = computed({ get: () => props.mode === 'departments' && !!departmentId.value, set: (open: boolean) => { if (!open) departmentId.value = '' } })
const appointmentsOpen = computed({ get: () => props.mode === 'people' && !!personId.value, set: (open: boolean) => { if (!open) personId.value = '' } })
const selectedPersonName = computed(() => person.data.value?.person.displayName || people.data.value?.results.items.find(p => p.personId === personId.value)?.displayName || '人员')
const roleGrantAccounts = computed(() => roleGrants.data.value?.accounts || [])
const roleGrantError = computed(() => {
  const error = roleGrants.error.value as Error | null
  if (error) return error.message || '角色授权读取失败，请刷新后重试'
  if (roleGrants.data.value && !Array.isArray(roleGrants.data.value.accounts)) return '角色授权数据不完整，请刷新后重试'
  return ''
})
const overlayOpen = computed(() => createDepartmentOpen.value || createPersonOpen.value || departmentEditorOpen.value || appointmentsOpen.value)
const brandSubjects = computed(() => (subjects.data.value || []).filter(s => s.type === 'AGENT' && s.status === 'ACTIVE'))
const currentSubject = computed(() => subjects.data.value?.find(s => s.financeSubjectId === selected.value?.financeSubjectId))
const relinkEligible = computed(() => selected.value?.departmentType === 'BRAND' && currentSubject.value?.type === 'INTERNAL_DEPARTMENT')
const blockingReferences = computed(() => Object.entries(linkPreview.value?.blockingReferences || {}))
const availableAppointmentDepartments = computed(() => (departments.data.value || []).filter(d => !(person.data.value?.appointments || []).some(a => a.departmentId === d.departmentId && !a.endedAt)))
const failure = computed(() => error.value || [departments.error.value, people.error.value, person.error.value, subjects.error.value].find(e => e instanceof Error)?.message || '')
function identityDepartmentName(id: string | null) { return id ? departments.data.value?.find(d => d.departmentId === id)?.departmentName || '部门待核对' : '全局' }
function failed(e: unknown) { error.value = e instanceof Error ? e.message : '操作未完成，请重试'; notice.value = '' }
function conflict(e: unknown) { return typeof e === 'object' && e !== null && 'status' in e && (e as { status?: number }).status === 409 }
async function refreshIdentityFacts() {
  await client.invalidateQueries(['admin-configuration', 'organization-person'])
  await client.invalidateQueries(['admin-configuration', 'account-identities'])
  await client.invalidateQueries(['admin-configuration', 'domain-audit', 'identity'])
}
async function done(text: string) {
  error.value = ''; notice.value = text
  await client.invalidateQueries(['admin-configuration', 'organization-departments'])
  await client.invalidateQueries(['admin-configuration', 'organization-people'])
  await refreshIdentityFacts()
  await client.invalidateQueries(['admin-configuration', 'accounting'])
}
function subjectName(id: string | null) { return subjects.data.value?.find(s => s.financeSubjectId === id)?.name || '核算主体待核对' }
function validPreview(data: BrandAccountingPreview | null | undefined): data is BrandAccountingPreview {
  return !!data && typeof data.sourceFingerprint === 'string' && !!data.blockingReferences && typeof data.blockingReferences === 'object' && !Array.isArray(data.blockingReferences)
}
let pending: { signature: string; key: string } | undefined
const createDepartment = useMutation(() => {
  const signature = JSON.stringify([form.name.trim(), form.departmentType, form.financeSubjectId])
  if (!pending || pending.signature !== signature) pending = { signature, key: createUuid() }
  const departmentType = form.departmentType
  const usedExisting = departmentType === 'BRAND' && !!form.financeSubjectId
  return api.createDepartment({ name: form.name.trim(), departmentType, ...(usedExisting ? { financeSubjectId: form.financeSubjectId } : {}), requestKey: pending.key }).then(value => ({ value, usedExisting, departmentType }))
}, { onSuccess: async ({ usedExisting, departmentType }) => { form.name = ''; form.financeSubjectId = ''; pending = undefined; createDepartmentOpen.value = false; await done(usedExisting ? '品牌部门已建立并采用已有品牌公司主体' : departmentType === 'BRAND' ? '品牌部门及品牌公司核算主体已建立' : '部门及独立核算主体已建立') }, onError: failed })
const revise = useMutation(() => api.reviseDepartment(departmentId.value, revision.name.trim(), revision.departmentType, revision.version), { onSuccess: async () => { departmentId.value = ''; await done('部门资料已保存') }, onError: failed })
function resetLink() { link.targetSubjectId = ''; link.reason = ''; linkPreview.value = null }
const previewLink = useMutation(() => {
  if (!selected.value) throw new Error('请先选择品牌部门')
  if (!link.targetSubjectId) throw new Error('请选择目标品牌公司主体')
  return api.brandAccountingPreview(selected.value.departmentId, link.targetSubjectId)
}, { onSuccess: data => { linkPreview.value = validPreview(data) ? data : null; if (!validPreview(data)) { failed(new Error('预检结果不完整，未执行重关联')); return } error.value = ''; notice.value = blockingReferences.value.length ? '预检发现业务引用，当前不允许重关联' : '预检通过，请填写原因后确认重关联' }, onError: (e: unknown) => { linkPreview.value = null; failed(e) } })
const applyLink = useMutation(() => {
  const preview = linkPreview.value, current = selected.value
  if (!current || !preview) throw new Error('请先完成并核对预检')
  if (blockingReferences.value.length) throw new Error('预检存在业务引用，禁止重关联')
  if (!link.reason.trim()) throw new Error('请填写品牌核算重关联原因')
  return api.applyBrandAccounting(current.departmentId, { targetSubjectId: preview.targetSubjectId, expectedDepartmentVersion: preview.departmentVersion, expectedLinkVersion: preview.linkVersion, expectedSubjectVersion: preview.targetSubjectVersion, sourceFingerprint: preview.sourceFingerprint, reason: link.reason.trim() })
}, { onSuccess: async data => { if (!validPreview(data)) { linkPreview.value = null; failed(new Error('重关联结果不完整，请刷新核对')); return } resetLink(); relinkOpen.value = false; await done('品牌核算关联已更新') }, onError: (e: unknown) => { if (conflict(e)) { linkPreview.value = null; error.value = '预检已失效，请重新预检：' + (e instanceof Error ? e.message : '部门主体或引用已变化'); notice.value = ''; return } failed(e) } })
let personRequest: { signature: string; key: string } | undefined
const createPerson = useMutation(() => {
  const signature = JSON.stringify([departmentId.value, name.value.trim()])
  if (!personRequest || personRequest.signature !== signature) personRequest = { signature, key: createUuid() }
  return identityWorkspaceApi.createInternalPerson(departmentId.value, name.value.trim(), personRequest.key)
}, { onSuccess: async () => { name.value = ''; personRequest = undefined; createPersonOpen.value = false; await done('部门人员及初始任职已建立') }, onError: failed })
const createAppointment = useMutation(() => {
  if (!personId.value) throw new Error('请先选择人员')
  if (!appointment.departmentId) throw new Error('请选择新增任职部门')
  return api.addAppointment(personId.value, appointment.departmentId, appointment.positionName.trim())
}, { onSuccess: async () => { appointment.departmentId = ''; appointment.positionName = ''; appendAppointmentOpen.value = false; await done('已新增任职') }, onError: failed })
const endAppointment = useMutation((a: Appointment) => api.endAppointment(personId.value, a.appointmentId, a.version), { onSuccess: async () => { endingAppointment.value = null; await done('任职已结束') }, onError: (e: unknown) => { endingAppointment.value = null; failed(e) } })
const revokeRoleGrant = useMutation(({ grant }: { account: RoleGrantAccount; grant: RoleGrant }) => {
  if (!personId.value) throw new Error('请先选择人员')
  return identityWorkspaceApi.revokeRoleGrant(personId.value, grant.grantId, grant.version)
}, {
  onSuccess: () => done('该条角色授权已撤销，任职关系未变更'),
  onError: async (e: unknown) => {
    error.value = conflict(e) ? '该授权已被撤销或版本已过期，请刷新后核对。' : e instanceof Error ? e.message : '撤销授权未完成，请刷新核对'
    notice.value = ''
    if (conflict(e)) await refreshIdentityFacts()
  },
})
function openNewDepartment() {
  Object.assign(form, { name: '', departmentType: 'BID', financeSubjectId: '' })
  error.value = ''; notice.value = ''; pending = undefined; createDepartmentOpen.value = true
}
function openNewPerson() { name.value = ''; error.value = ''; notice.value = ''; personRequest = undefined; createPersonOpen.value = true }
function submitNewDepartment() { if (maintenance.ready.value && !createDepartment.isLoading.value) createDepartment.mutate() }
function submitDepartmentRevision() { if (maintenance.ready.value && !revise.isLoading.value && !applyLink.isLoading.value) revise.mutate() }
function submitNewPerson() { if (maintenance.ready.value && !createPerson.isLoading.value && departmentId.value) createPerson.mutate() }
function submitNewAppointment() { if (maintenance.ready.value && !createAppointment.isLoading.value && appointment.departmentId) createAppointment.mutate() }
function confirmAppointmentEnd() { if (maintenance.ready.value && endingAppointment.value && !endAppointment.isLoading.value) endAppointment.mutate(endingAppointment.value) }
function submitRevoke(payload: { account: RoleGrantAccount; grant: RoleGrant }) {
  if (!maintenance.ready.value || revokeRoleGrant.isLoading.value) return
  error.value = ''; notice.value = ''
  revokeRoleGrant.mutate(payload)
}
function updateAppointmentEndOpen(open: boolean) { if (!open) endingAppointment.value = null }
watch(() => form.departmentType, value => { if (value !== 'BRAND') form.financeSubjectId = '' })
watch(() => link.targetSubjectId, () => { linkPreview.value = null })
watch(departmentId, () => {
  personId.value = ''; name.value = ''; error.value = ''; peopleSearch.value = ''; createPersonOpen.value = false; relinkOpen.value = false
  if (departmentId.value) notice.value = ''
  appointment.departmentId = ''; appointment.positionName = ''; resetLink()
  const row = selected.value; Object.assign(revision, { name: row?.departmentName || '', departmentType: row?.departmentType || '', version: row?.version || 0 })
})
watch(personId, () => { appointment.departmentId = ''; appointment.positionName = ''; appendAppointmentOpen.value = false; endingAppointment.value = null; error.value = ''; notice.value = '' })
</script>
<template>
  <section class="admin-resource organization-workspace">
    <el-alert v-if="failure && !overlayOpen" :title="failure" type="error" :closable="false" show-icon />
    <p v-if="notice && !overlayOpen" role="status" class="success">{{ notice }}</p>

    <template v-if="mode === 'departments'">
      <div class="admin-toolbar">
        <div class="admin-toolbar__filters">
          <el-input v-model="departmentSearch" clearable aria-label="搜索部门" placeholder="搜索部门名称或编号" />
          <el-select v-model="departmentTypeFilter" clearable filterable aria-label="筛选部门类型" placeholder="全部类型">
            <el-option v-for="t in types" :key="t.value" :value="t.value" :label="t.label" />
          </el-select>
        </div>
        <div class="admin-toolbar__actions button-group">
          <el-button type="primary" :disabled="!maintenance.ready.value || createDepartment.isLoading.value" @click="openNewDepartment">新建部门</el-button>
        </div>
      </div>
      <el-table v-loading="departments.isLoading.value" class="jd-list-table" :data="filteredDepartments" :empty-text="departmentSearch || departmentTypeFilter ? '没有符合条件的部门' : '暂无部门'" row-key="departmentId">
        <el-table-column label="部门" min-width="180"><template #default="{ row: d }"><strong class="organization-name">{{ d.departmentName }}</strong><span class="organization-meta">{{ d.departmentCode }}</span></template></el-table-column>
        <el-table-column label="部门类型" min-width="120"><template #default="{ row: d }">{{ typeLabel(d.departmentType) }}</template></el-table-column>
        <el-table-column label="核算主体" min-width="220"><template #default="{ row: d }">{{ d.financeSubjectId ? subjectName(d.financeSubjectId) : '核算配置待补齐' }}<span class="organization-meta">{{ d.departmentType === 'BRAND' && d.financeSubjectId ? '品牌公司主体' : d.financeSubjectId ? '本部门独立核算' : '尚未关联' }}</span></template></el-table-column>
        <el-table-column label="操作" width="120" fixed="right"><template #default="{ row: d }"><TableRowActions><ActionButton :disabled="!maintenance.ready.value || revise.isLoading.value || applyLink.isLoading.value" @click="departmentId = d.departmentId">编辑部门</ActionButton></TableRowActions></template></el-table-column>
      </el-table>
    </template>

    <template v-else>
      <div class="admin-toolbar">
        <div class="admin-toolbar__filters">
          <label class="admin-field organization-selector">办理部门
            <el-select v-model="departmentId" aria-label="办理部门" :disabled="!maintenance.ready.value || createPerson.isLoading.value || createAppointment.isLoading.value || endAppointment.isLoading.value" filterable placeholder="请选择部门">
              <el-option v-for="d in departments.data.value || []" :key="d.departmentId" :value="d.departmentId" :label="`${d.departmentName}（${typeLabel(d.departmentType)}）`" />
            </el-select>
          </label>
          <el-input v-if="departmentId" v-model="peopleSearch" clearable aria-label="搜索人员" placeholder="搜索姓名、编号或职位" />
        </div>
        <div class="admin-toolbar__actions button-group">
          <router-link v-if="departmentId" to="/access/accounts" custom v-slot="{ href, navigate }"><el-button tag="a" :href="href" @click="navigate">管理登录账号</el-button></router-link>
          <el-button type="primary" :disabled="!maintenance.ready.value || !departmentId || createPerson.isLoading.value" @click="openNewPerson">新建人员</el-button>
        </div>
      </div>
      <el-empty v-if="!departmentId" :image-size="96" description="选择部门，查看人员与任职" />
      <template v-else>
        <el-table v-loading="people.isLoading.value" class="jd-list-table" :data="filteredPeople" :empty-text="peopleSearch ? '没有符合条件的人员' : '该部门暂无人员'" row-key="personId">
          <el-table-column label="姓名" min-width="140"><template #default="{ row: p }"><strong class="organization-name">{{ p.displayName }}</strong></template></el-table-column>
          <el-table-column prop="personCode" label="人员编号" min-width="160" />
          <el-table-column label="职位" min-width="140"><template #default="{ row: p }">{{ p.positionName || '—' }}</template></el-table-column>
          <el-table-column label="状态" width="100"><template #default="{ row: p }"><StatusTag :status="p.status === 'ACTIVE' ? '有效' : '停用'" :tone="p.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
          <el-table-column label="操作" width="120" fixed="right"><template #default="{ row: p }"><TableRowActions><ActionButton :disabled="!maintenance.ready.value || createAppointment.isLoading.value || endAppointment.isLoading.value" @click="personId = p.personId">查看任职</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
        <p v-if="people.data.value && people.data.value.results.total > people.data.value.results.items.length" class="organization-range" role="status">共 {{ people.data.value.results.total }} 人，当前显示前 {{ people.data.value.results.items.length }} 人</p>
      </template>
    </template>
  </section>

  <el-drawer v-model="createDepartmentOpen" title="新建部门" size="min(640px, 100vw)" append-to-body destroy-on-close :close-on-click-modal="true">
    <el-alert v-if="failure && createDepartmentOpen" :title="failure" type="error" :closable="false" show-icon />
    <form id="admin-create-department" class="admin-form-grid organization-form" @submit.prevent="submitNewDepartment">
      <label class="admin-field">部门名称<el-input v-model="form.name" required maxlength="200" aria-label="新部门名称" :disabled="!maintenance.ready.value || createDepartment.isLoading.value" /></label>
      <label class="admin-field">部门类型<el-select v-model="form.departmentType" aria-label="部门类型" filterable :disabled="!maintenance.ready.value || createDepartment.isLoading.value"><el-option v-for="t in types" :key="t.value" :value="t.value" :label="t.label" /></el-select></label>
      <label v-if="form.departmentType === 'BRAND'" class="admin-field organization-form__wide">品牌公司<el-select v-model="form.financeSubjectId" aria-label="采用已有品牌公司主体" :disabled="!maintenance.ready.value || createDepartment.isLoading.value" filterable placeholder="新建品牌公司"><el-option value="" label="新建品牌公司" /><el-option v-for="s in brandSubjects" :key="s.financeSubjectId" :value="s.financeSubjectId" :label="`${s.name}（${s.code}）`" /></el-select></label>
    </form>
    <template #footer><div class="admin-form-actions button-group"><el-button @click="createDepartmentOpen = false">取消</el-button><el-button form="admin-create-department" native-type="submit" type="primary" :loading="createDepartment.isLoading.value" :disabled="!maintenance.ready.value">建立部门</el-button></div></template>
  </el-drawer>

  <el-drawer v-model="departmentEditorOpen" :title="selected ? `编辑部门 · ${selected.departmentName}` : '编辑部门'" size="min(640px, 100vw)" append-to-body destroy-on-close :close-on-click-modal="true">
    <el-alert v-if="failure && departmentEditorOpen" :title="failure" type="error" :closable="false" show-icon />
    <p v-if="notice && departmentEditorOpen" role="status" class="success">{{ notice }}</p>
    <form v-if="selected" id="admin-edit-department" class="admin-form-grid organization-form" @submit.prevent="submitDepartmentRevision">
      <label class="admin-field">部门名称<el-input v-model="revision.name" required maxlength="200" aria-label="部门名称" :disabled="!maintenance.ready.value || revise.isLoading.value" /></label>
      <label class="admin-field">部门类型<el-select v-model="revision.departmentType" aria-label="修改部门类型" filterable :disabled="!maintenance.ready.value || revise.isLoading.value" placeholder="请选择类型"><el-option v-for="t in types" :key="t.value" :value="t.value" :label="t.label" /></el-select></label>
      <div class="organization-summary organization-form__wide"><span>核算主体</span><strong>{{ selected.financeSubjectId ? subjectName(selected.financeSubjectId) : '尚未关联' }}</strong><router-link to="/master-data/accounting" custom v-slot="{ href, navigate }"><ActionButton tag="a" :href="href" @click="navigate">管理核算主体</ActionButton></router-link></div>
    </form>
    <section v-if="selected?.departmentType === 'BRAND'"><h3>绑定运营中心</h3><BrandOperationsCenterMappingWorkspace v-if="currentSubject?.type === 'AGENT'" :key="currentSubject.financeSubjectId" :brand-subject-id="currentSubject.financeSubjectId" /><p v-else>当前部门尚未关联品牌公司主体，请先配置核算主体。</p></section>
    <section v-if="selected?.departmentType === 'BRAND'" class="organization-repair">
      <ActionButton :disabled="!maintenance.ready.value || revise.isLoading.value || applyLink.isLoading.value"  type="primary" :aria-expanded="relinkOpen" @click="relinkOpen = !relinkOpen">{{ relinkOpen ? '收起核算关联修复' : '修复核算关联' }}</ActionButton>
      <div v-if="relinkOpen" class="organization-repair__body">
        <h3>品牌部门核算主体重关联</h3>
        <template v-if="relinkEligible">
          <p class="organization-action-notice">仅更新核算关联，不合并账簿或迁移金额。</p>
          <label class="admin-field">目标品牌公司<el-select v-model="link.targetSubjectId" aria-label="目标品牌公司主体" :disabled="!maintenance.ready.value || previewLink.isLoading.value || applyLink.isLoading.value" filterable placeholder="请选择品牌公司"><el-option v-for="s in brandSubjects" :key="s.financeSubjectId" :value="s.financeSubjectId" :label="`${s.name}（${s.code}）`" /></el-select></label>
          <el-button :disabled="!maintenance.ready.value || !link.targetSubjectId || previewLink.isLoading.value || applyLink.isLoading.value" :loading="previewLink.isLoading.value" @click="previewLink.mutate()">{{ linkPreview ? '重新预检' : '预检重关联' }}</el-button>
          <template v-if="linkPreview">
            <div class="organization-summary"><span>当前主体</span><strong>{{ subjectName(linkPreview.currentSubjectId) }}</strong><span>目标主体</span><strong>{{ subjectName(linkPreview.targetSubjectId) }}</strong></div>
            <el-alert v-if="blockingReferences.length" title="存在业务引用，无法重关联" type="error" :closable="false" />
            <ul v-if="blockingReferences.length"><li v-for="[key, count] in blockingReferences" :key="key">{{ referenceLabel(key) }}：{{ count }} 条</li></ul>
            <label class="admin-field">重关联原因<el-input v-model="link.reason" required maxlength="1000" aria-label="重关联原因" type="textarea" :rows="3" :disabled="!maintenance.ready.value || applyLink.isLoading.value" /></label>
            <el-button type="primary" :disabled="!maintenance.ready.value || applyLink.isLoading.value || previewLink.isLoading.value || !!blockingReferences.length || !link.reason.trim()" :loading="applyLink.isLoading.value" @click="applyLink.mutate()">确认重关联</el-button>
          </template>
        </template>
        <el-alert v-else :title="currentSubject ? '已关联品牌公司，无需修复。' : subjects.isLoading.value ? '正在核对核算主体…' : '无法核对核算主体，请刷新后重试。'" type="info" :closable="false" />
      </div>
    </section>
    <template #footer><div class="admin-form-actions button-group"><el-button @click="departmentEditorOpen = false">取消</el-button><el-button form="admin-edit-department" native-type="submit" type="primary" :loading="revise.isLoading.value" :disabled="!maintenance.ready.value || !revision.departmentType || applyLink.isLoading.value">保存部门资料</el-button></div></template>
  </el-drawer>

  <el-dialog v-model="createPersonOpen" title="新建部门人员" width="min(480px, calc(100vw - 32px))" append-to-body destroy-on-close :close-on-click-modal="true">
    <el-alert v-if="failure && createPersonOpen" :title="failure" type="error" :closable="false" show-icon />
    <form id="admin-create-person" class="organization-form" @submit.prevent="submitNewPerson">
      <div class="organization-summary"><span>所属部门</span><strong>{{ selected?.departmentName }}</strong></div>
      <label class="admin-field">人员姓名<el-input v-model="name" aria-label="人员姓名" required maxlength="200" :disabled="!maintenance.ready.value || createPerson.isLoading.value" /></label>
    </form>
    <template #footer><div class="admin-form-actions button-group"><el-button @click="createPersonOpen = false">取消</el-button><el-button form="admin-create-person" native-type="submit" type="primary" :loading="createPerson.isLoading.value" :disabled="!maintenance.ready.value || !departmentId">在本部门建立人员</el-button></div></template>
  </el-dialog>

  <el-drawer v-model="appointmentsOpen" :title="`${selectedPersonName} · 人员任职`" size="min(800px, 100vw)" append-to-body destroy-on-close :close-on-click-modal="true">
    <el-alert v-if="failure && appointmentsOpen" :title="failure" type="error" :closable="false" show-icon />
    <p v-if="notice && appointmentsOpen" role="status" class="success">{{ notice }}</p>
    <div class="admin-toolbar organization-appointments-toolbar"><strong>任职记录</strong><div class="admin-toolbar__actions button-group"><el-button :disabled="!maintenance.ready.value || person.isLoading.value || !person.data.value || !availableAppointmentDepartments.length || createAppointment.isLoading.value || endAppointment.isLoading.value" @click="appendAppointmentOpen = !appendAppointmentOpen">{{ appendAppointmentOpen ? '收起新增任职' : '添加任职' }}</el-button></div></div>
    <form v-if="appendAppointmentOpen && person.data.value" class="admin-form-grid organization-appointment-form" @submit.prevent="submitNewAppointment">
      <label class="admin-field">任职部门<el-select v-model="appointment.departmentId" aria-label="新增任职部门" :disabled="!maintenance.ready.value || createAppointment.isLoading.value" filterable placeholder="请选择部门"><el-option v-for="d in availableAppointmentDepartments" :key="d.departmentId" :value="d.departmentId" :label="`${d.departmentName}（${typeLabel(d.departmentType)}）`" /></el-select></label>
      <label class="admin-field">职位<el-input v-model="appointment.positionName" maxlength="200" aria-label="任职职位" :disabled="!maintenance.ready.value || createAppointment.isLoading.value" /></label>
      <div class="admin-form-actions organization-form__wide button-group"><el-button @click="appendAppointmentOpen = false">取消</el-button><el-button native-type="submit" type="primary" :loading="createAppointment.isLoading.value" :disabled="!maintenance.ready.value || !appointment.departmentId">新增任职</el-button></div>
    </form>
    <el-table v-loading="person.isLoading.value" class="jd-list-table organization-appointments" :data="person.data.value?.appointments || []" empty-text="暂无任职记录" row-key="appointmentId">
      <el-table-column label="部门" min-width="150"><template #default="{ row: a }">{{ a.departmentName }}<span class="organization-meta">{{ typeLabel(a.departmentType) }}</span></template></el-table-column>
      <el-table-column label="职位" min-width="100"><template #default="{ row: a }">{{ a.positionName || '—' }}</template></el-table-column>
      <el-table-column prop="startedAt" label="开始时间" min-width="120" />
      <el-table-column label="结束时间" min-width="120"><template #default="{ row: a }">{{ a.endedAt || '当前任职' }}</template></el-table-column>
      <el-table-column label="操作" width="120" fixed="right"><template #default="{ row: a }"><TableRowActions><ActionButton v-if="!a.endedAt"  type="danger" :disabled="!maintenance.ready.value || endAppointment.isLoading.value || createAppointment.isLoading.value" @click="endingAppointment = a">结束此任职</ActionButton><span v-else>已结束</span></TableRowActions></template></el-table-column>
    </el-table>
    <RoleGrantRevocation
      :person-name="selectedPersonName"
      :accounts="roleGrantAccounts"
      :department-name="identityDepartmentName"
      :ready="maintenance.ready.value"
      :busy="revokeRoleGrant.isLoading.value"
      :loading="roleGrants.isLoading.value"
      :load-error="roleGrantError"
      @revoke="submitRevoke"
    />
    <template #footer><div class="admin-form-actions"><el-button @click="appointmentsOpen = false">关闭</el-button></div></template>
  </el-drawer>

  <el-dialog :model-value="!!endingAppointment" title="结束任职" width="min(440px, calc(100vw - 32px))" append-to-body destroy-on-close :close-on-click-modal="true" @update:model-value="updateAppointmentEndOpen">
    <p>确定结束{{ selectedPersonName }}在“{{ endingAppointment?.departmentName }}”的任职？</p>
    <template #footer><div class="admin-form-actions button-group"><el-button @click="endingAppointment = null">取消</el-button><el-button type="danger" :loading="endAppointment.isLoading.value" :disabled="!maintenance.ready.value || endAppointment.isLoading.value" @click="confirmAppointmentEnd">确认结束</el-button></div></template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./OrganizationWorkspace.scss"></style>
