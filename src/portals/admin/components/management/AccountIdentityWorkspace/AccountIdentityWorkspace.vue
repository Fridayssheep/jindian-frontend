<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { identityWorkspaceApi as api, type BrandAuthorizationConversionPreview, type PersonRoleGrants, type PreparedAccount, type Preparation, type RoleGrant, type RoleGrantAccount } from '../../../services/management/accountIdentities'
import { roleName } from '../../../services/governanceCatalog'
import RoleGrantRevocation from '../RoleGrantRevocation/RoleGrantRevocation.vue'

const maintenance = useAdminWorkspaceAccess()

const client = useQueryClient()
type AccountLane = 'internal' | 'brand' | 'admin'
const lane = ref<AccountLane>('internal')
const selectedScope = ref<{ lane: AccountLane; id: string }>()
const scope = computed({
  get: () => selectedScope.value?.lane === lane.value ? selectedScope.value.id : '',
  set: (id: string) => { selectedScope.value = id ? { lane: lane.value, id } : undefined },
})
const personId = ref('')
const accountId = ref('')
const form = reactive({ username: '', password: '', displayName: '', confirmAdministrator: false })
const error = ref('')
const notice = ref('')
const role = ref('BID_STAFF')
const conversion = ref<BrandAuthorizationConversionPreview | null>(null)
const conversionReason = ref('')
const createDialogOpen = ref(false)
const conversionDialogOpen = ref(false)
const credentialTarget = ref<PreparedAccount>()
const credentialForm = reactive({ username: '', password: '', confirmation: '' })
const credentialDialogOpen = ref(false)
const credentialError = ref('')
const credentialsChanged = computed(() =>
  credentialForm.username.trim() !== credentialTarget.value?.username ||
  !!credentialForm.password || !!credentialForm.confirmation,
)
const requestKeys = new Map<string, string>()
function requestKey(action: string, content: unknown) {
  const signature = JSON.stringify([action, content])
  if (!requestKeys.has(signature)) requestKeys.set(signature, createUuid())
  return requestKeys.get(signature)!
}
const departments = useQuery(['admin-configuration', 'account-identities', 'departments'], api.departments) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.departments>> | undefined> }
const brands = useQuery(['admin-configuration', 'account-identities', 'brands'], api.brands) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.brands>> | undefined> }
const people = useQuery({ queryKey: computed(() => ['admin-configuration', 'account-identities', 'people', lane.value, scope.value]), queryFn: () => api.people(lane.value as 'internal' | 'brand', scope.value), enabled: computed(() => lane.value !== 'admin' && !!scope.value) }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.people>> | undefined> }
const administrators = useQuery(['admin-configuration', 'account-identities', 'administrators'], api.administrators, { enabled: computed(() => lane.value === 'admin') }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.administrators>> | undefined> }
const person = computed(() => people.data.value?.find(p => p.personId === personId.value))
const accounts = computed(() => lane.value === 'admin' ? administrators.data.value || [] : person.value?.accounts || [])
const roleGrants = useQuery({
  queryKey: computed(() => ['admin-configuration', 'account-identities', 'role-grants', personId.value]),
  queryFn: () => api.roleGrants(personId.value),
  enabled: computed(() => lane.value !== 'admin' && !!personId.value),
  retry: false,
}) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<PersonRoleGrants | undefined> }
const roleGrantAccounts = computed(() => roleGrants.data.value?.accounts || [])
const roleGrantError = computed(() => {
  const error = roleGrants.error.value as Error | null
  if (error) return error.message || '角色授权读取失败，请刷新后重试'
  if (roleGrants.data.value && !Array.isArray(roleGrants.data.value.accounts)) return '角色授权数据不完整，请刷新后重试'
  return ''
})
const account = computed(() => accounts.value.find(a => a.accountId === accountId.value))
const brandDepartments = computed(() => (departments.data.value || []).filter(d => d.departmentType === 'BRAND' && d.financeSubjectId === scope.value))
const brandDepartment = computed(() => brandDepartments.value.length === 1 ? brandDepartments.value[0] : undefined)
const brandDepartmentIssue = computed(() => {
  if (lane.value !== 'brand' || !scope.value) return ''
  if (departments.isLoading.value || !departments.data.value) return '正在核对品牌部门…'
  if (!brandDepartments.value.length) return '该品牌公司尚未关联唯一有效品牌部门，请先在组织与人员中建立或重关联品牌部门。'
  if (brandDepartments.value.length > 1) return '该品牌公司关联了多个品牌部门，职责配置已阻断，请先核验。'
  return ''
})
const grantDepartmentId = computed(() => lane.value === 'brand' ? brandDepartment.value?.departmentId || '' : scope.value)
const roleOptions = [{ value: 'BID_STAFF', label: '部门职员' }, { value: 'BID_SUPERVISOR', label: '部门主管' }, { value: 'FINANCE', label: '财务' }]
const legacyBinding = computed(() => !!account.value && account.value.brandStatus === 'ACTIVE')
const legacyRole = computed(() => !!account.value?.roles.some(r => r.status === 'ACTIVE' && ['BRAND_OPERATOR', 'BRAND_SUPERVISOR', 'BRAND_FINANCE'].includes(r.roleCode)))
const queryError = computed(() => departments.error.value || brands.error.value || people.error.value || administrators.error.value)
function departmentName(id: string | null) { return departments.data.value?.find(d => d.departmentId === id)?.departmentName || '部门待核对' }
function brandName(id: string) { return brands.data.value?.find(b => b.financeSubjectId === id)?.name || '原品牌主体待核对' }
function failed(e: unknown) { error.value = e instanceof Error ? e.message : '操作未完成，请刷新核对'; notice.value = ''; form.password = ''; conversion.value = null }
function conflict(e: unknown) { return typeof e === 'object' && e !== null && 'status' in e && (e as { status?: number }).status === 409 }
function validConversion(data: BrandAuthorizationConversionPreview | null | undefined): data is BrandAuthorizationConversionPreview {
  return !!data && typeof data.subjectId === 'string' && typeof data.accountVersion === 'number' && Array.isArray(data.duties)
}
async function refresh() {
  await client.invalidateQueries(['admin-configuration', 'account-identities'])
  await client.invalidateQueries(['admin-configuration', 'organization-person'])
  await client.invalidateQueries(['admin-configuration', 'domain-audit', 'identity'])
  await client.invalidateQueries(['admin-configuration', 'accounting'])
}
async function done(text: string) { notice.value = text; error.value = ''; form.password = ''; await refresh() }
async function prepared(result: Preparation) {
  await refresh()
  personId.value = result.personId
  accountId.value = result.accountId || ''
  error.value = ''
  form.password = ''
  createDialogOpen.value = false
  notice.value = result.outcome === 'REUSED' ? '该账号已创建，无需重复操作' : '账号已创建'
}
const createAccount = useMutation(() => {
  if (!person.value) throw new Error('请先选择有效人员')
  if (lane.value === 'brand' && !brandDepartment.value) throw new Error(brandDepartmentIssue.value || '请先配置唯一品牌部门')
  const input = { personId: person.value.personId, username: form.username.trim(), password: form.password, expectedPersonVersion: person.value.version, requestKey: requestKey('account', [lane.value, scope.value, person.value.personId, person.value.version, form.username.trim()]), ...(lane.value === 'brand' ? { financeSubjectId: scope.value } : { departmentId: scope.value }) }
  return api.createAccount(lane.value as 'internal' | 'brand', input)
}, { onSuccess: prepared, onError: failed })
const createAdministrator = useMutation(() => api.createAdministrator({ ...form, displayName: form.displayName.trim(), username: form.username.trim(), requestKey: requestKey('admin', [form.displayName.trim(), form.username.trim()]) }), { onSuccess: prepared, onError: failed })
const updateCredentials = useMutation(() => {
  const target = credentialTarget.value
  if (!target) throw new Error('请选择账号')
  return api.updateCredentials(target, credentialForm.username.trim(), credentialForm.password)
}, {
  retry: false,
  onSuccess: async () => {
    credentialDialogOpen.value = false
    await done('账号登录信息已保存')
  },
  onError: async (e: unknown) => {
    credentialForm.password = ''
    credentialForm.confirmation = ''
    if (conflict(e)) {
      credentialDialogOpen.value = false
      await refresh()
      error.value = e instanceof Error ? e.message : '账号已变更，请重新打开后重试'
      return
    }
    credentialError.value = e instanceof Error ? e.message : '保存账号登录信息失败，请重试'
  },
})
const grant = useMutation(() => {
  if (!account.value) throw new Error('请选择账号')
  if (!grantDepartmentId.value) throw new Error(brandDepartmentIssue.value || '该账号没有可授予职责的有效部门')
  return api.grant(account.value, grantDepartmentId.value, role.value)
}, { onSuccess: () => done('部门职责已核对并保存'), onError: failed })
const revokeGrant = useMutation(({ grant }: { account: RoleGrantAccount; grant: RoleGrant }) => {
  if (!personId.value) throw new Error('请先选择需要撤销授权的人员')
  return api.revokeRoleGrant(personId.value, grant.grantId, grant.version)
}, {
  onSuccess: () => done('该条角色授权已撤销，任职关系未变更'),
  onError: (e: unknown) => {
    error.value = conflict(e) ? '该授权已被撤销或版本已过期，请刷新后核对。' : e instanceof Error ? e.message : '撤销授权未完成，请刷新核对'
    notice.value = ''
    if (conflict(e)) void refresh()
  },
})
const previewConversion = useMutation(() => {
  if (!account.value || !brandDepartment.value) throw new Error('请选择具有唯一品牌部门的账号')
  return api.brandAuthorizationPreview(account.value.accountId, brandDepartment.value.departmentId)
}, { onSuccess: data => {
  if (!validConversion(data)) { conversion.value = null; failed(new Error('预检结果不完整，未执行转换')); return }
  conversion.value = data; error.value = ''; notice.value = ''
}, onError: (e: unknown) => { conversion.value = null; failed(e) } })
const applyConversion = useMutation(() => {
  const source = conversion.value, department = brandDepartment.value
  if (!account.value || !source || !department) throw new Error('请先完成并核对旧品牌授权预检')
  if (!conversionReason.value.trim()) throw new Error('请填写旧品牌授权转换原因')
  return api.applyBrandAuthorizationConversion(account.value.accountId, { departmentId: department.departmentId, expectedAccountVersion: source.accountVersion, expectedBindingVersion: source.bindingVersion, expectedDepartmentVersion: source.departmentVersion, expectedLinkVersion: source.linkVersion, expectedSubjectVersion: source.subjectVersion, reason: conversionReason.value.trim() })
}, { onSuccess: async data => { if (!validConversion(data)) { conversion.value = null; failed(new Error('转换结果不完整，请刷新核对')); return } conversion.value = null; conversionReason.value = ''; conversionDialogOpen.value = false; await done('旧品牌授权已显式转换；旧品牌绑定已退役') }, onError: (e: unknown) => { if (conflict(e)) { conversion.value = null; error.value = '预检已失效，请重新预检：' + (e instanceof Error ? e.message : '账号、绑定或部门主体已变化'); notice.value = ''; return } failed(e) } })
const busy = computed(() => createAccount.isLoading.value || createAdministrator.isLoading.value || updateCredentials.isLoading.value || grant.isLoading.value || revokeGrant.isLoading.value || previewConversion.isLoading.value || applyConversion.isLoading.value)
watch(lane, (_next, previous) => { void client.cancelQueries(['admin-configuration', 'account-identities', 'people', previous]); client.removeQueries(['admin-configuration', 'account-identities', 'people', previous]); scope.value = ''; personId.value = ''; accountId.value = ''; role.value = 'BID_STAFF'; reset() })
watch(scope, (_next, previous) => { void client.cancelQueries(['admin-configuration', 'account-identities', 'people', lane.value, previous]); client.removeQueries(['admin-configuration', 'account-identities', 'people', lane.value, previous]); personId.value = ''; accountId.value = ''; role.value = 'BID_STAFF'; reset() })
watch(personId, () => { accountId.value = ''; reset() }, { flush: 'sync' })
watch(accounts, values => { if (!values.some(a => a.accountId === accountId.value)) accountId.value = values.find(a => a.status === 'ACTIVE')?.accountId || '' })
watch(accountId, () => { conversion.value = null; conversionReason.value = '' })
function reset() { createDialogOpen.value = false; conversionDialogOpen.value = false; form.username = ''; form.password = ''; form.displayName = ''; form.confirmAdministrator = false; error.value = ''; notice.value = ''; conversion.value = null; conversionReason.value = ''; requestKeys.clear() }
function openCreate() { form.username = ''; form.password = ''; form.displayName = ''; form.confirmAdministrator = false; error.value = ''; notice.value = ''; createDialogOpen.value = true }
function openCredentials(target: PreparedAccount) {
  credentialTarget.value = target
  credentialForm.username = target.username
  credentialForm.password = ''
  credentialForm.confirmation = ''
  credentialError.value = ''
  error.value = ''
  notice.value = ''
  credentialDialogOpen.value = true
}
function clearCredentials() {
  credentialTarget.value = undefined
  credentialForm.username = ''
  credentialForm.password = ''
  credentialForm.confirmation = ''
  credentialError.value = ''
}
function submitCredentials() {
  if (!maintenance.ready.value || busy.value || !credentialTarget.value || !credentialsChanged.value) return
  credentialError.value = ''
  if (!/^[A-Za-z0-9._@-]{3,100}$/.test(credentialForm.username.trim())) {
    credentialError.value = '登录名需为 3 至 100 位字母、数字或 ._@- 字符'
    return
  }
  if (credentialForm.password !== credentialForm.confirmation) {
    credentialError.value = '两次输入的新密码不一致'
    return
  }
  if (credentialForm.password && (
    credentialForm.password.trim() === '' ||
    credentialForm.password.length < 8 ||
    new TextEncoder().encode(credentialForm.password).length > 72
  )) {
    credentialError.value = '新密码至少 8 位，不能全为空白，且不能超过 72 字节'
    return
  }
  updateCredentials.mutate()
}
function openConversion() { error.value = ''; notice.value = ''; conversion.value = null; conversionReason.value = ''; conversionDialogOpen.value = true }
function submitRevoke(payload: { account: RoleGrantAccount; grant: RoleGrant }) {
  if (!maintenance.ready.value || busy.value) return
  error.value = ''
  revokeGrant.mutate(payload)
}
function submitCreate() {
  if (!maintenance.ready.value || busy.value) return
  error.value = ''
  if (lane.value === 'admin') {
    if (!form.confirmAdministrator) return
    createAdministrator.mutate()
  } else createAccount.mutate()
}
function roles(a: PreparedAccount) { return a.roles.filter(r => r.status === 'ACTIVE').map(r => roleName(r.roleCode) + (r.departmentId ? '（' + departmentName(r.departmentId) + '）' : '')).join('、') || '尚未配置身份' }
</script>

<template>
  <div class="identity-workspace">
    <el-tabs v-model="lane" class="identity-tabs" aria-label="账号身份分类">
      <el-tab-pane name="internal" label="内部部门账号" :disabled="!maintenance.ready.value || busy" />
      <el-tab-pane name="brand" label="品牌公司账号" :disabled="!maintenance.ready.value || busy" />
      <el-tab-pane name="admin" label="超级管理员账号" :disabled="!maintenance.ready.value || busy" />
    </el-tabs>

    <p v-if="(error || queryError) && !createDialogOpen && !conversionDialogOpen && !credentialDialogOpen" class="error" role="alert">{{ error || (queryError as Error)?.message }}</p>
    <p v-if="notice" class="success" role="status">{{ notice }}</p>

    <template v-if="lane !== 'admin'">
      <div class="admin-toolbar identity-toolbar">
        <div class="admin-toolbar__filters">
          <label v-if="lane === 'internal'" class="admin-field">办理部门
            <el-select v-model="scope" aria-label="办理部门" :disabled="!maintenance.ready.value || busy" filterable clearable placeholder="请选择内部部门">
              <el-option v-for="d in departments.data.value || []" :key="d.departmentId" :value="d.departmentId" :label="d.departmentName" />
            </el-select>
          </label>
          <label v-else class="admin-field">品牌公司
            <el-select v-model="scope" aria-label="品牌公司" :disabled="!maintenance.ready.value || busy" filterable clearable placeholder="请选择品牌公司">
              <el-option v-for="b in brands.data.value || []" :key="b.financeSubjectId" :value="b.financeSubjectId" :label="b.name" />
            </el-select>
          </label>
          <label class="admin-field">人员
            <el-select v-model="personId" aria-label="人员" :disabled="!maintenance.ready.value || busy || !scope || people.isLoading.value" :loading="people.isLoading.value" filterable clearable placeholder="请选择人员">
              <el-option v-for="p in people.data.value || []" :key="p.personId" :value="p.personId" :disabled="p.status !== 'ACTIVE'" :label="p.displayName + (p.status !== 'ACTIVE' ? '（已停用）' : '')" />
            </el-select>
          </label>
        </div>
        <div class="admin-toolbar__actions button-group">
          <router-link :to="lane === 'internal' ? '/organization/people' : '/organization/brand-people'" custom v-slot="{ href, navigate }"><el-button tag="a" :href="href" @click="navigate">人员档案管理</el-button></router-link>
          <el-button type="primary" :disabled="!maintenance.ready.value || busy || !person || person.status !== 'ACTIVE' || (lane === 'brand' && !brandDepartment)" @click="openCreate">新建账号</el-button>
        </div>
      </div>
      <p v-if="lane === 'brand' && brandDepartmentIssue" class="error" role="alert">{{ brandDepartmentIssue }}</p>

      <el-empty v-if="!scope" :description="lane === 'internal' ? '选择部门，管理人员账号与职责' : '选择品牌公司，管理人员账号与职责'" :image-size="76" />
      <el-empty v-else-if="!people.isLoading.value && !people.data.value?.length && !queryError" description="暂无人员，请先建立人员档案" :image-size="76">
        <router-link :to="lane === 'internal' ? '/organization/people' : '/organization/brand-people'" custom v-slot="{ href, navigate }"><ActionButton tag="a" :href="href" @click="navigate">前往人员档案管理</ActionButton></router-link>
      </el-empty>
      <el-empty v-else-if="!person" description="请选择需要办理的人员" :image-size="76" />
      <div v-else class="identity-panels">
        <section class="identity-panel">
          <div class="identity-panel__heading">
            <h2>登录账号</h2>
            <span>{{ person.displayName }}</span>
          </div>
          <template v-if="accounts.length">
            <label class="admin-field">已有账号
              <el-select v-model="accountId" aria-label="已有账号" :disabled="!maintenance.ready.value || busy" filterable placeholder="请选择账号">
                <el-option v-for="a in accounts" :key="a.accountId" :value="a.accountId" :disabled="a.status !== 'ACTIVE'" :label="a.username + (a.status === 'ACTIVE' ? '' : '（已停用）')" />
              </el-select>
            </label>
            <dl v-if="account" class="identity-summary">
              <div><dt>人员姓名</dt><dd>{{ person.displayName }}</dd></div>
              <div><dt>登录名</dt><dd>{{ account.username }}</dd></div>
              <div><dt>账号状态</dt><dd><StatusTag :status="account.status === 'ACTIVE' ? '启用' : '停用'" :tone="account.status === 'ACTIVE' ? 'success' : 'info'" /></dd></div>
            </dl>
            <el-empty v-else description="该人员暂无启用的账号" :image-size="60" />
            <ActionButton v-if="account?.status === 'ACTIVE'" :disabled="!maintenance.ready.value || busy" @click="openCredentials(account)">修改账号密码</ActionButton>
          </template>
          <el-empty v-else description="该人员尚未开通登录账号" :image-size="60">
            <el-button :disabled="!maintenance.ready.value || busy || person.status !== 'ACTIVE' || (lane === 'brand' && !brandDepartment)" @click="openCreate">创建首个账号</el-button>
          </el-empty>
        </section>
        <section class="identity-panel">
          <div class="identity-panel__heading"><h2>部门职责</h2><span v-if="lane === 'brand' && brandDepartment">{{ brandDepartment.departmentName }}</span><span v-else>{{ departmentName(scope) }}</span></div>
          <template v-if="account">
            <p class="identity-current">当前身份：{{ roles(account) }}</p>
            <form class="identity-grant" @submit.prevent="if (maintenance.ready.value && !busy) { error = ''; grant.mutate() }">
              <label class="admin-field">{{ lane === 'internal' ? '授予角色' : '授予品牌部门职责' }}
                <el-select v-model="role" filterable :aria-label="lane === 'internal' ? '授予角色' : '授予品牌部门职责'" :disabled="!maintenance.ready.value || busy || !!brandDepartmentIssue">
                  <el-option v-for="r in roleOptions" :key="r.value" :value="r.value" :label="r.label" />
                </el-select>
              </label>
              <el-button type="primary" native-type="submit" :loading="grant.isLoading.value" :disabled="!maintenance.ready.value || busy || !!queryError || !!brandDepartmentIssue">{{ lane === 'internal' ? '授予部门角色' : '授予品牌部门职责' }}</el-button>
            </form>
            <div v-if="lane === 'brand' && legacyBinding && brandDepartment" class="identity-legacy-action">
              <el-button :disabled="!maintenance.ready.value || busy" @click="openConversion">转换旧品牌授权</el-button>
            </div>
            <p v-else-if="lane === 'brand' && legacyRole && !legacyBinding" class="error" role="alert">旧品牌绑定已失效，无法转换授权。请核对人员与品牌归属。</p>
          </template>
          <el-empty v-else description="开通账号后即可配置职责" :image-size="60" />
        </section>
      </div>
      <RoleGrantRevocation
        v-if="person"
        :person-name="person.displayName"
        :accounts="roleGrantAccounts"
        :department-name="departmentName"
        :ready="maintenance.ready.value"
        :busy="busy"
        :loading="roleGrants.isLoading.value"
        :load-error="roleGrantError"
        @revoke="submitRevoke"
      />
    </template>

    <section v-else class="identity-administrators">
      <div class="admin-toolbar">
        <h2>超级管理员</h2>
        <div class="admin-toolbar__actions button-group"><el-button type="primary" :disabled="!maintenance.ready.value || busy" @click="openCreate">新增超级管理员</el-button></div>
      </div>
      <el-table class="jd-list-table" :data="administrators.data.value || []" empty-text="暂无超级管理员账号" row-key="accountId" v-loading="administrators.isLoading.value">
        <el-table-column label="姓名" prop="displayName" min-width="140" />
        <el-table-column label="登录名" prop="username" min-width="180" />
        <el-table-column label="状态" min-width="100"><template #default="{ row: a }"><StatusTag :status="a.status === 'ACTIVE' ? '启用' : '停用'" :tone="a.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
        <el-table-column label="操作" min-width="135">
          <template #default="{ row: a }">
            <ActionButton v-if="a.status === 'ACTIVE'" :disabled="!maintenance.ready.value || busy" @click="openCredentials(a)">修改账号密码</ActionButton>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <el-dialog v-model="createDialogOpen" class="admin-dialog identity-dialog" :title="lane === 'admin' ? '新增超级管理员' : '新建登录账号'" width="min(520px, calc(100vw - 32px))" append-to-body destroy-on-close :close-on-click-modal="true" @closed="form.password = ''">
      <form class="admin-inline-form" @submit.prevent="submitCreate">
        <p v-if="error || queryError" class="error" role="alert">{{ error || (queryError as Error)?.message }}</p>
        <el-alert v-if="!maintenance.ready.value" title="管理员授权核验未通过，暂时无法保存" type="warning" :closable="false" />
        <el-alert v-if="lane === 'admin'" title="超级管理员可管理全部部门及内部业务，并代办审批。请确认此人需要全局管理权限。" type="warning" :closable="false" />
        <p v-else class="identity-dialog__person">{{ person?.displayName }} · {{ lane === 'internal' ? departmentName(scope) : brandName(scope) }}</p>
        <label v-if="lane === 'admin'" class="admin-field">人员姓名<el-input v-model="form.displayName" aria-label="人员姓名" required maxlength="200" :disabled="!maintenance.ready.value || busy" /></label>
        <label class="admin-field">{{ lane === 'admin' ? '登录名' : '新账号登录名' }}<el-input v-model="form.username" :aria-label="lane === 'admin' ? '登录名' : '新账号登录名'" required minlength="3" maxlength="100" autocomplete="off" :disabled="!maintenance.ready.value || busy" placeholder="至少 3 个字符" /></label>
        <label class="admin-field">初始密码<el-input v-model="form.password" aria-label="初始密码" type="password" show-password required minlength="8" autocomplete="new-password" :disabled="!maintenance.ready.value || busy" placeholder="至少 8 位" /></label>
        <el-checkbox v-if="lane === 'admin'" v-model="form.confirmAdministrator" :disabled="!maintenance.ready.value || busy">明确授予全局超级管理员权限</el-checkbox>
        <footer class="button-group">
          <el-button @click="createDialogOpen = false">取消</el-button>
          <el-button native-type="submit" type="primary" :loading="createAccount.isLoading.value || createAdministrator.isLoading.value" :disabled="!maintenance.ready.value || busy || (lane === 'admin' ? !form.confirmAdministrator : !person || person.status !== 'ACTIVE' || (lane === 'brand' && !brandDepartment))">{{ lane === 'admin' ? '创建超级管理员账号' : lane === 'brand' ? '创建品牌公司账号' : '创建部门人员账号' }}</el-button>
        </footer>
      </form>
    </el-dialog>

    <el-dialog
      v-model="credentialDialogOpen"
      class="admin-dialog identity-dialog"
      title="修改账号密码"
      width="min(520px, calc(100vw - 32px))"
      append-to-body
      destroy-on-close
      :close-on-click-modal="!updateCredentials.isLoading.value"
      :close-on-press-escape="!updateCredentials.isLoading.value"
      :show-close="!updateCredentials.isLoading.value"
      @close="clearCredentials"
    >
      <form class="admin-inline-form" @submit.prevent="submitCredentials">
        <p v-if="credentialError" class="error" role="alert">{{ credentialError }}</p>
        <p class="identity-dialog__person">{{ credentialTarget?.displayName }} · {{ credentialTarget?.username }}</p>
        <label class="admin-field">登录名
          <el-input v-model="credentialForm.username" aria-label="登录名" required minlength="3" maxlength="100" autocomplete="off" :disabled="busy" />
        </label>
        <label class="admin-field">新密码
          <el-input v-model="credentialForm.password" aria-label="新密码" type="password" show-password autocomplete="new-password" placeholder="至少 8 位，留空则保留现有密码" :disabled="busy" />
        </label>
        <label class="admin-field">确认新密码
          <el-input v-model="credentialForm.confirmation" aria-label="确认新密码" type="password" show-password autocomplete="new-password" :disabled="busy" />
        </label>
        <footer class="button-group">
          <el-button :disabled="busy" @click="credentialDialogOpen = false">取消</el-button>
          <el-button native-type="submit" type="primary" :loading="updateCredentials.isLoading.value" :disabled="!maintenance.ready.value || busy || !credentialsChanged">保存</el-button>
        </footer>
      </form>
    </el-dialog>

    <el-dialog v-model="conversionDialogOpen" class="admin-dialog identity-dialog" title="旧品牌授权显式转换" width="min(560px, calc(100vw - 32px))" append-to-body destroy-on-close :close-on-click-modal="true">
      <div class="identity-conversion">
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <el-alert v-if="!maintenance.ready.value" title="管理员授权核验未通过，暂时无法转换" type="warning" :closable="false" />
        <el-alert title="转换后将启用品牌部门职责并停用原品牌授权。历史金额、流水和原主体归属保持原样。" type="warning" :closable="false" />
        <el-button :disabled="!maintenance.ready.value || busy" :loading="previewConversion.isLoading.value" @click="error = ''; previewConversion.mutate()">预检旧品牌授权转换</el-button>
        <template v-if="conversion">
          <dl class="identity-summary">
            <div><dt>人员</dt><dd>{{ person?.displayName || '待核对' }}</dd></div>
            <div><dt>目标部门</dt><dd>{{ departmentName(conversion.departmentId) }}</dd></div>
            <div><dt>原品牌主体</dt><dd>原品牌主体 {{ brandName(conversion.subjectId) }}</dd></div>
          </dl>
          <p>将转换职责：{{ conversion.duties.map(d => roleName(d)).join('、') }}</p>
          <label class="admin-field">转换原因<el-input v-model="conversionReason" required maxlength="1000" aria-label="转换原因" :disabled="!maintenance.ready.value || busy" type="textarea" :rows="3" /></label>
        </template>
        <div class="admin-form-actions button-group">
          <el-button @click="conversionDialogOpen = false">取消</el-button>
          <el-button type="primary" :disabled="!maintenance.ready.value || busy || !conversion || !conversionReason.trim()" :loading="applyConversion.isLoading.value" @click="error = ''; applyConversion.mutate()">确认旧品牌授权转换</el-button>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss" src="./AccountIdentityWorkspace.scss"></style>
