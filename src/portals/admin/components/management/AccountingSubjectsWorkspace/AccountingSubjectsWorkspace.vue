<script setup lang="ts">
import { bankAccountNumberInput } from '../../../../../shared/mappings/financeBankAccount'
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { accountingApi, type AccountingSubject, type BankAccount, type BankAccountInput } from '../../../services/management/accounting'
import { bankAccountDepartmentSharesApi, type BankCardDepartmentShare, type BankCardDepartmentShareDetail, type BankCardView } from '../../../services/finance/bankAccountDepartmentShares'
import { api } from '../../../services/management/configuration'
import { brandOperationsCenterMappingsApi } from '../../../services/management/brandOperationsCenterMappings'
import BrandOperationsCenterMappingWorkspace from '../BrandOperationsCenterMappingWorkspace/BrandOperationsCenterMappingWorkspace.vue'
import BankAccountDepartmentShares from './BankAccountDepartmentShares/BankAccountDepartmentShares.vue'
import BankAccountsPanel from './BankAccountsPanel/BankAccountsPanel.vue'
import { bankAccountTypeName, maskBankAccount } from './bankAccountPresentation'

const maintenance = useAdminWorkspaceAccess()
const client = useQueryClient()
const error = ref(''), notice = ref(''), selectedId = ref(''), editing = ref(false), accountEditing = ref(false)
const original = ref<AccountingSubject | null>(null)
const pendingMapping = ref<AccountingSubject | null>(null)
const tab = ref('subjects'), search = ref(''), bankOpen = ref(false)
const shareOpen = ref(false), shareCardId = ref(''), shareFallbackName = ref('')
const shareReason = ref(''), shareTargetDepartmentId = ref(''), shareError = ref(''), shareNotice = ref('')
const shareSubmitting = ref(false)
let shareEpoch = 0
const form = reactive({ code: '', name: '', type: 'AGENT', status: 'ACTIVE', expectedVersion: 0, operationsDepartmentId: '' })
const emptyAccount = (): BankAccountInput => ({ departmentId: '', accountName: '', bankName: '', maskedAccountNumber: '', accountAttribute: 'BASIC', accountHolder: '' })
const accountForm = reactive(emptyAccount())
const props = withDefaults(defineProps<{ banking?: boolean }>(), { banking: false })
const subjects = useQuery(['admin-configuration', 'accounting', 'subjects'], accountingApi.subjects) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof accountingApi.subjects>> | undefined> }
const operationsCenters = useQuery(['admin-configuration', 'mapping', 'centers'], () => api.departments('OPERATIONS_CENTER'))
const links = useQuery(['admin-configuration', 'accounting', 'links'], accountingApi.links) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof accountingApi.links>> | undefined> }
const bankAccounts = useQuery({ queryKey: computed(() => ['admin-configuration', 'accounting', 'bank', selectedId.value]), queryFn: () => accountingApi.bankAccounts(selectedId.value), enabled: computed(() => !!selectedId.value) }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof accountingApi.bankAccounts>> | undefined> }
const bankDepartments = useQuery({ queryKey: computed(() => ['admin-configuration', 'accounting', 'bank-departments', selectedId.value]), queryFn: () => accountingApi.bankAccountDepartments(selectedId.value), enabled: computed(() => !!selectedId.value) }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof accountingApi.bankAccountDepartments>> | undefined> }
const bankCards = useQuery({
  queryKey: computed(() => ['admin-finance', 'bank-cards', maintenance.accountId.value]),
  queryFn: bankAccountDepartmentSharesApi.listCards,
  retry: false,
}) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<BankCardView[] | undefined> }
const shareDetail = useQuery({
  queryKey: computed(() => ['admin-finance', 'bank-card-shares', maintenance.accountId.value, shareCardId.value]),
  queryFn: () => bankAccountDepartmentSharesApi.detail(shareCardId.value),
  enabled: computed(() => !!shareCardId.value),
  retry: false,
}) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<BankCardDepartmentShareDetail | undefined> }
const loadingError = computed(() => subjects.error.value || links.error.value || bankAccounts.error.value || bankDepartments.error.value || operationsCenters.error.value)
const bankCardError = computed(() => bankCards.error.value ? (bankCards.error.value as Error).message : '')
const shareLoadError = computed(() => shareDetail.error.value ? (shareDetail.error.value as Error).message : '')
const shareData = computed<BankCardDepartmentShareDetail | null>(() => {
  const detail = shareDetail.data.value
  if (!detail || shareLoadError.value || shareDetail.isFetching.value || detail.card.accountReferenceId !== shareCardId.value) return null
  return detail
})
const shareCandidates = computed(() => shareData.value?.candidates || [])
const shareAllowedActions = computed(() => shareData.value?.allowedActions || [])
const shareUnavailableReason = computed(() => shareData.value?.unavailableReason || null)
const shareList = computed(() => shareData.value?.shares || [])
const shareTitle = computed(() => {
  const name = shareData.value?.card.accountName || shareFallbackName.value
  return name ? `部门可见范围 · ${name}` : '银行卡部门可见范围'
})
const shareErrorText = computed(() => shareError.value || shareLoadError.value)
const filteredSubjects = computed(() => (subjects.data.value || []).filter(s => (s.name + s.code).toLowerCase().includes(search.value.toLowerCase())))
const selectedName = computed(() => subjects.data.value?.find(s => s.financeSubjectId === selectedId.value)?.name || '银行账户')
function showAccounts(subject: AccountingSubject) { selectedId.value = subject.financeSubjectId; bankOpen.value = !props.banking }
function refresh() { client.invalidateQueries(['admin-configuration', 'accounting']); client.invalidateQueries(['admin-configuration', 'mapping']) }
function failed(e: unknown) { error.value = pendingMapping.value ? `品牌公司“${pendingMapping.value.name}”已创建，但运营中心绑定未完成。请重试绑定，或稍后在对应关系维护区完成配置。` : e instanceof Error ? e.message : '配置保存失败，请刷新后重试'; notice.value = ''; refresh() }
function done(text: string) { error.value = ''; notice.value = text; refresh() }
function edit(subject: AccountingSubject | null) { original.value = subject; pendingMapping.value = null; Object.assign(form, subject ? { code: subject.code, name: subject.name, type: subject.type, status: subject.status, expectedVersion: subject.version, operationsDepartmentId: '' } : { code: '', name: '', type: 'AGENT', status: 'ACTIVE', expectedVersion: 0, operationsDepartmentId: '' }); editing.value = true }
const save = useMutation(async () => {
  if (original.value) return accountingApi.update(original.value.financeSubjectId, { code: form.code, name: form.name, type: form.type, status: form.status, expectedVersion: form.expectedVersion })
  if (!form.operationsDepartmentId) throw new Error('请选择运营中心')
  const subject = await accountingApi.create({ code: '', name: form.name, type: 'AGENT', status: 'ACTIVE', expectedVersion: 0 })
  pendingMapping.value = subject
  await brandOperationsCenterMappingsApi.create({ brandSubjectId: subject.financeSubjectId, operationsDepartmentId: form.operationsDepartmentId })
  pendingMapping.value = null
  return subject
}, { onSuccess: () => { editing.value = false; done(original.value ? '核算主体已保存' : '品牌公司与运营中心已创建并绑定') }, onError: failed })
const retryMapping = useMutation(async () => {
  if (!pendingMapping.value || !form.operationsDepartmentId) throw new Error('请选择运营中心')
  const currentMappings = await brandOperationsCenterMappingsApi.list()
  const existing = currentMappings.find(mapping => mapping.brandSubjectId === pendingMapping.value?.financeSubjectId)
  if (existing) {
    if (existing.status === 'ACTIVE' && existing.operationsDepartmentId === form.operationsDepartmentId) return
    throw new Error('该品牌已存在其他运营中心映射，请在对应关系维护区核对后调整。')
  }
  await brandOperationsCenterMappingsApi.create({ brandSubjectId: pendingMapping.value.financeSubjectId, operationsDepartmentId: form.operationsDepartmentId })
}, { onSuccess: () => { pendingMapping.value = null; editing.value = false; done('品牌公司已与运营中心绑定') }, onError: failed })
const provision = useMutation((id: string) => accountingApi.provisionDepartment(id), { onSuccess: () => done('本部门独立核算身份已补齐'), onError: failed })
const createBank = useMutation(() => accountingApi.createBankAccount(selectedId.value, { ...accountForm }), { onSuccess: () => { accountEditing.value = false; Object.assign(accountForm, emptyAccount()); done('银行账户已建立') }, onError: failed })
function openBankAccount() { Object.assign(accountForm, emptyAccount()); accountEditing.value = true }
const toggleBank = useMutation((a: BankAccount) => accountingApi.setBankAccountStatus(selectedId.value, a.account_reference_id, a.status !== 'ACTIVE'), { onSuccess: () => done('银行账户状态已更新'), onError: failed })
type ShareAction = { cardId: string; epoch: number }
function errorMessage(e: unknown) { return e instanceof Error ? e.message : '操作失败，请刷新后重试' }
function shareIsCurrent(action: ShareAction) { return shareOpen.value && action.epoch === shareEpoch && action.cardId === shareCardId.value }
const createShare = useMutation((action: ShareAction & { targetDepartmentId: string; reason: string }) => bankAccountDepartmentSharesApi.create(action.cardId, { targetDepartmentId: action.targetDepartmentId, reason: action.reason }), {
  onSuccess: (_share, action) => {
    shareSubmitting.value = false
    if (!shareIsCurrent(action)) return
    shareError.value = ''
    shareNotice.value = '部门可见范围已新增'
    shareTargetDepartmentId.value = ''
    shareReason.value = ''
    void shareDetail.refetch.value()
    void client.invalidateQueries(['admin-finance', 'bank-cards'])
  },
  onError: (e, action) => {
    shareSubmitting.value = false
    if (!shareIsCurrent(action)) return
    shareError.value = errorMessage(e)
    shareNotice.value = ''
    void shareDetail.refetch.value()
  },
})
const updateShare = useMutation((action: ShareAction & { shareId: string; active: boolean; expectedVersion: number; reason: string }) => bankAccountDepartmentSharesApi.update(action.cardId, action.shareId, { active: action.active, expectedVersion: action.expectedVersion, reason: action.reason }), {
  onSuccess: (_share, action) => {
    shareSubmitting.value = false
    if (!shareIsCurrent(action)) return
    shareError.value = ''
    shareNotice.value = `部门可见范围已${action.active ? '启用' : '停用'}`
    shareReason.value = ''
    void shareDetail.refetch.value()
  },
  onError: (e, action) => {
    shareSubmitting.value = false
    if (!shareIsCurrent(action)) return
    shareError.value = errorMessage(e)
    shareNotice.value = ''
    void shareDetail.refetch.value()
  },
})
const shareBusy = computed(() => shareSubmitting.value || createShare.isLoading.value || updateShare.isLoading.value)
function openShareDrawer(cardId: string, fallbackName = '') {
  if (!cardId) return
  shareEpoch += 1
  client.removeQueries(['admin-finance', 'bank-card-shares', maintenance.accountId.value, cardId])
  shareCardId.value = cardId
  shareFallbackName.value = fallbackName
  shareReason.value = ''
  shareTargetDepartmentId.value = ''
  shareError.value = ''
  shareNotice.value = ''
  shareOpen.value = true
}
function resetShareDrawer() {
  shareEpoch += 1
  shareOpen.value = false
  shareCardId.value = ''
  shareFallbackName.value = ''
  shareReason.value = ''
  shareTargetDepartmentId.value = ''
  shareError.value = ''
  shareNotice.value = ''
  shareSubmitting.value = false
}
function openAccountShares(account: BankAccount) { openShareDrawer(account.account_reference_id, account.account_name_snapshot) }
function refreshShareDetail() { if (shareCardId.value) void shareDetail.refetch.value() }
function submitShareCreate() {
  const detail = shareData.value
  if (!detail || shareBusy.value || !shareCandidates.value.length || !shareAllowedActions.value.includes('CREATE_SHARE')) return
  const targetDepartmentId = shareTargetDepartmentId.value, reason = shareReason.value.trim()
  if (!targetDepartmentId || !reason || reason.length > 300) return
  shareSubmitting.value = true
  shareError.value = ''
  shareNotice.value = ''
  createShare.mutate({ cardId: detail.card.accountReferenceId, targetDepartmentId, reason, epoch: shareEpoch })
}
function changeShareStatus(share: BankCardDepartmentShare) {
  const detail = shareData.value
  if (!detail || shareBusy.value || !shareAllowedActions.value.includes('CHANGE_SHARE_STATUS')) return
  const reason = shareReason.value.trim()
  if (!reason || reason.length > 300) return
  shareSubmitting.value = true
  shareError.value = ''
  shareNotice.value = ''
  updateShare.mutate({ cardId: detail.card.accountReferenceId, shareId: share.shareId, active: share.status !== 'ACTIVE', expectedVersion: share.version, reason, epoch: shareEpoch })
}
watch(selectedId, () => { accountEditing.value = false; Object.assign(accountForm, emptyAccount()) })
function submitSubject() { if (maintenance.ready.value && !save.isLoading.value && !retryMapping.isLoading.value) { if (pendingMapping.value) retryMapping.mutate(); else save.mutate() } }
function submitBank() { if (maintenance.ready.value && accountForm.departmentId && !createBank.isLoading.value) createBank.mutate() }
</script>
<template>
  <div class="accounting-page">
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <p v-if="notice" role="status">{{ notice }}</p>
    <template v-if="props.banking">
      <section class="table-card bank-card-directory">
        <div class="admin-toolbar bank-card-directory__heading">
          <div>
            <h2>银行卡部门可见范围</h2>
            <p class="bank-card-directory__note">按银行卡查看和管理部门选卡范围；不改变账户归属及收付款确认权限。</p>
          </div>
          <div class="admin-toolbar__actions"><el-button :loading="bankCards.isFetching.value" @click="bankCards.refetch.value()">刷新银行卡</el-button></div>
        </div>
        <el-alert v-if="bankCardError" :title="bankCardError" type="error" :closable="false" />
        <el-table v-loading="bankCards.isLoading.value" class="jd-list-table" :data="bankCards.data.value || []" empty-text="暂无银行卡" row-key="accountReferenceId">
          <el-table-column label="账户" min-width="170"><template #default="{ row }"><strong>{{ row.accountName || '—' }}</strong><span class="bank-card-directory__meta">{{ row.subjectName || '—' }}</span></template></el-table-column>
          <el-table-column label="银行／账号" min-width="190"><template #default="{ row }"><span>{{ row.bankName || '—' }}</span><span class="bank-card-directory__meta">{{ maskBankAccount(row.maskedAccountNumber) }}</span></template></el-table-column>
          <el-table-column label="核算主体" min-width="150" prop="subjectName" />
          <el-table-column label="来源部门" min-width="140"><template #default="{ row }">{{ row.sourceDepartmentName || '—' }}</template></el-table-column>
          <el-table-column label="账户类型" min-width="130"><template #default="{ row }">{{ bankAccountTypeName(row.accountAttribute) }}</template></el-table-column>
          <el-table-column label="状态" width="90"><template #default="{ row }"><StatusTag :status="row.status === 'ACTIVE' ? '启用' : '停用'" :tone="row.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
          <el-table-column label="操作" width="140"><template #default="{ row }"><TableRowActions><ActionButton type="primary" @click="openShareDrawer(row.accountReferenceId, row.accountName)">部门可见范围</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
      </section>
      <fieldset class="admin-maintenance bank-maintenance" :disabled="!maintenance.ready.value" :inert="!maintenance.ready.value">
        <el-alert v-if="loadingError" :title="(loadingError as Error)?.message" type="error" :closable="false" />
        <p v-if="!maintenance.ready.value" class="bank-maintenance-note" role="status">账户新增与启停暂不可用；上方部门可见范围仍可读取。</p>
        <div class="bank-workspace admin-master-detail">
          <section class="table-card bank-subjects">
            <div class="bank-subjects-heading"><h2>选择核算主体</h2><el-input v-model="search" aria-label="搜索核算主体" placeholder="搜索主体名称" clearable :disabled="!maintenance.ready.value" /></div>
            <div v-if="subjects.isLoading.value" class="empty">正在读取核算主体…</div>
            <div v-else-if="!filteredSubjects.length" class="empty">暂无匹配的核算主体</div>
            <div v-for="subject in filteredSubjects" :key="subject.financeSubjectId" class="bank-subject" :class="{ 'is-selected': selectedId === subject.financeSubjectId }">
              <div><strong>{{ subject.name }}</strong><span>{{ subject.type === 'AGENT' ? '品牌公司' : '部门核算主体' }}</span></div>
              <ActionButton :aria-pressed="selectedId === subject.financeSubjectId" @click="showAccounts(subject)" :disabled="!maintenance.ready.value">{{ selectedId === subject.financeSubjectId ? '已选择' : '查看账户' }}</ActionButton>
            </div>
          </section>
          <BankAccountsPanel v-if="selectedId" :name="selectedName" :accounts="bankAccounts.data.value || []" :loading="bankAccounts.isLoading.value" :ready="maintenance.ready.value" :busy="toggleBank.isLoading.value" @add="openBankAccount" @toggle="toggleBank.mutate" @shares="openAccountShares" />
          <section v-else class="table-card bank-empty"><h2>银行账户</h2><div class="empty">选择核算主体后查看银行账户。</div></section>
        </div>
      </fieldset>
    </template>
    <section v-else class="table-card accounting-content">
      <el-alert v-if="loadingError" :title="(loadingError as Error)?.message" type="error" :closable="false" />
      <el-tabs v-model="tab" class="accounting-tabs"><el-tab-pane label="核算主体" name="subjects" /><el-tab-pane label="部门核算" name="departments" /><el-tab-pane label="品牌对应关系" name="mappings" /></el-tabs>
      <template v-if="tab === 'subjects'">
        <div class="admin-toolbar"><div class="admin-toolbar__filters"><el-input v-model="search" aria-label="搜索核算主体" placeholder="搜索主体名称或编码" clearable :disabled="!maintenance.ready.value" /></div><div class="admin-toolbar__actions"><el-button type="primary" @click="edit(null)" :disabled="!maintenance.ready.value">新增核算主体</el-button></div></div>
        <el-table v-loading="subjects.isLoading.value" class="jd-list-table" :data="filteredSubjects" empty-text="暂无核算主体" row-key="financeSubjectId">
          <el-table-column label="名称" min-width="180" prop="name" />
          <el-table-column label="类型" min-width="130"><template #default="{ row }">{{ row.type === 'AGENT' ? '品牌公司' : row.type === 'INTERNAL_DEPARTMENT' ? '部门核算主体' : '其他主体' }}</template></el-table-column>
          <el-table-column label="状态" width="100"><template #default="{ row }"><StatusTag :status="row.status === 'ACTIVE' ? '启用' : '停用'" :tone="row.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
          <el-table-column label="操作" min-width="180"><template #default="{ row }"><TableRowActions><ActionButton v-if="row.type === 'AGENT'" @click="edit(row)" :disabled="!maintenance.ready.value"  >编辑资料</ActionButton><ActionButton @click="showAccounts(row)" :disabled="!maintenance.ready.value"  >查看账户</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
      </template>
      <el-table v-else-if="tab === 'departments'" v-loading="links.isLoading.value" class="jd-list-table" :data="links.data.value || []" empty-text="暂无部门核算配置" row-key="departmentId">
        <el-table-column label="部门" min-width="160" prop="departmentName" />
        <el-table-column label="部门类型" min-width="120"><template #default="{ row }">{{ row.departmentType === 'BID' ? '投标部' : row.departmentType === 'OPERATIONS_CENTER' ? '运营中心' : row.departmentType === 'BRAND' ? '品牌部' : '类型待补充' }}</template></el-table-column>
        <el-table-column label="核算主体" min-width="180"><template #default="{ row }">{{ subjects.data.value?.find(s => s.financeSubjectId === row.financeSubjectId)?.name || '待配置' }}</template></el-table-column>
        <el-table-column label="操作" min-width="170"><template #default="{ row }"><TableRowActions><ActionButton v-if="!row.financeSubjectId" @click="provision.mutate(row.departmentId)" :disabled="!maintenance.ready.value || provision.isLoading.value"  type="primary">补齐本部门核算</ActionButton><span v-else>已配置</span></TableRowActions></template></el-table-column>
      </el-table>
      <BrandOperationsCenterMappingWorkspace v-else />
    </section>
    <el-drawer v-if="!props.banking" append-to-body v-model="bankOpen" :title="selectedName" size="min(900px, 100vw)" class="admin-dialog"><BankAccountsPanel :name="selectedName" :accounts="bankAccounts.data.value || []" :loading="bankAccounts.isLoading.value" :ready="maintenance.ready.value" :busy="toggleBank.isLoading.value" @add="openBankAccount" @toggle="toggleBank.mutate" @shares="openAccountShares" /></el-drawer>
    <el-drawer append-to-body v-model="shareOpen" :title="shareTitle" size="min(680px, 100vw)" class="admin-dialog" destroy-on-close :close-on-click-modal="true" @closed="resetShareDrawer">
      <BankAccountDepartmentShares
        :card="shareData ? shareData.card : null"
        :shares="shareList"
        :candidates="shareCandidates"
        :allowed-actions="shareAllowedActions"
        :unavailable-reason="shareUnavailableReason"
        :loading="shareDetail.isLoading.value"
        :error="shareErrorText"
        :notice="shareNotice"
        :busy="shareBusy"
        v-model:reason="shareReason"
        v-model:target-department-id="shareTargetDepartmentId"
        @create="submitShareCreate"
        @change-status="changeShareStatus"
        @refresh="refreshShareDetail"
      />
      <template #footer><div class="admin-form-actions"><el-button @click="shareOpen = false">关闭</el-button></div></template>
    </el-drawer>
    <el-dialog append-to-body v-model="editing" :title="original ? '编辑核算主体' : pendingMapping ? '完成品牌运营中心绑定' : '新增品牌公司'" width="min(520px, 94vw)" align-center class="admin-dialog">
      <form class="admin-inline-form" @submit.prevent="submitSubject">
        <label class="admin-field">名称<el-input v-model="form.name" aria-label="名称" maxlength="300" required :disabled="!maintenance.ready.value || save.isLoading.value || !!pendingMapping" /></label>
        <label class="admin-field">身份<el-select v-model="form.type" aria-label="身份" :disabled="!maintenance.ready.value || !!original || save.isLoading.value || !!pendingMapping"><el-option value="AGENT" label="品牌公司" /></el-select></label>
        <label v-if="!original" class="admin-field">绑定运营中心<el-select v-model="form.operationsDepartmentId" aria-label="绑定运营中心" :disabled="!maintenance.ready.value || save.isLoading.value || retryMapping.isLoading.value" filterable placeholder="请选择有效运营中心"><el-option v-for="center in operationsCenters.data.value || []" :key="center.departmentId" :value="center.departmentId" :label="`${center.departmentName}（${center.departmentCode}）`" /></el-select></label>
        <p v-if="pendingMapping">品牌公司已创建，重试绑定不会重复创建品牌公司。</p>
        <el-alert v-if="error" :title="error" type="error" :closable="false" />
        <footer class="admin-form-actions button-group"><el-button @click="editing = false">取消</el-button><el-button :disabled="!maintenance.ready.value || (!original && !form.operationsDepartmentId)" :loading="save.isLoading.value || retryMapping.isLoading.value" native-type="submit" type="primary">{{ pendingMapping ? '重试绑定' : original ? '保存' : '创建并绑定' }}</el-button></footer>
      </form>
    </el-dialog>
    <el-dialog append-to-body v-model="accountEditing" title="新增银行账户" width="min(620px, 94vw)" align-center class="admin-dialog">
      <form class="admin-inline-form" @submit.prevent="submitBank">
        <div class="admin-form-grid">
          <label class="admin-field">所属部门<el-select aria-label="所属部门" v-model="accountForm.departmentId" :disabled="!maintenance.ready.value || createBank.isLoading.value" filterable placeholder="请选择部门"><el-option value="" label="请选择部门" /><el-option v-for="d in bankDepartments.data.value || []" :key="d.departmentId" :value="d.departmentId" :label="`${d.departmentName}（${d.departmentCode}）`" /></el-select></label>
          <label class="admin-field">账户名称<el-input v-model="accountForm.accountName" aria-label="账户名称" maxlength="300" required :disabled="!maintenance.ready.value || createBank.isLoading.value" /></label>
          <label class="admin-field">开户银行<el-input v-model="accountForm.bankName" aria-label="开户银行" maxlength="300" required :disabled="!maintenance.ready.value || createBank.isLoading.value" /></label>
          <label class="admin-field">银行账号<el-input v-model="accountForm.maskedAccountNumber" aria-label="银行账号" placeholder="8至30位完整数字" inputmode="numeric" pattern="[0-9]{8,30}" minlength="8" v-bind="bankAccountNumberInput" required :disabled="!maintenance.ready.value || createBank.isLoading.value" /></label>
          <label class="admin-field">账户类型<el-select aria-label="账户类型" v-model="accountForm.accountAttribute" :disabled="!maintenance.ready.value || createBank.isLoading.value"><el-option value="BASIC" label="基本户" /><el-option value="GENERAL" label="一般户" /><el-option value="PRIVATE_RESERVE" label="私人备用金账户" /></el-select></label>
          <label class="admin-field">实际持有人<el-input v-model="accountForm.accountHolder" aria-label="实际持有人" maxlength="300" :required="accountForm.accountAttribute === 'PRIVATE_RESERVE'" :placeholder="accountForm.accountAttribute === 'PRIVATE_RESERVE' ? '必填' : '选填'" :disabled="!maintenance.ready.value || createBank.isLoading.value" /></label>
        </div>
        <el-alert v-if="error" :title="error" type="error" :closable="false" />
        <footer class="admin-form-actions button-group"><el-button @click="accountEditing = false">取消</el-button><el-button :disabled="!maintenance.ready.value || !accountForm.departmentId" :loading="createBank.isLoading.value" native-type="submit" type="primary">保存账户</el-button></footer>
      </form>
    </el-dialog>
  </div>
</template>
<style scoped lang="scss" src="./AccountingSubjectsWorkspace.scss"></style>
