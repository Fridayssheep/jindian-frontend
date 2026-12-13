<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ListSearchPanel, type SearchField, type SearchValue } from '../../../search'
import DetailDrawer from '../../../components/DetailDrawer/DetailDrawer.vue'
import { ElDialog } from 'element-plus'
import type { AccountSetManagementModel } from '../../../composable/finance/useAccountSetManagement'
import type { AccountSetManagementFeature } from '../../../types/finance/AccountSetManagementTypes'
import type { PersonalPayeeDirectoryModel } from '../../../composable/finance/usePersonalPayeeDirectory'
import PersonalPayeeDirectory from './PersonalPayeeDirectory/PersonalPayeeDirectory.vue'
import { statusLabel, statusTagMeta } from '../../../labels/statusCatalog'
import { maskFinanceAccountNumber } from '../../../mappings/financePayee'
import { bankAccountNumberInput, groupFinanceBankAccounts } from '../../../mappings/financeBankAccount'
import type { AccountSetBankAccount, AccountSetContact, AccountSetDirectoryEntry, AccountSetFinanceSubject } from '../../../types/finance/AccountSetManagementTypes'
import TableRowActions from '../../../components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../types/ui/TableRowActions'

const accountTypes = ['BASIC', 'GENERAL', 'PRIVATE_RESERVE'] as const
type AccountType = typeof accountTypes[number]

const props = withDefaults(defineProps<{
  model: AccountSetManagementModel
  features: AccountSetManagementFeature[]
  payeeDirectory?: PersonalPayeeDirectoryModel
  scopeLabel: string
  accountType?: AccountType
  directoryMode?: 'people' | 'accounts'
  partyAccountsDrawer?: boolean
  partyAccountTypes?: boolean
  ownAccountOwnerType?: '部门' | '品牌'
  ownAccountReadOnlyNote?: string
}>(), { ownAccountOwnerType: '部门', partyAccountTypes: true })

const {
  scopeReady,
  entryFormRoot, entryErrors, saveEntry,
  brandCustomerFormRoot, brandCustomerErrors, saveBrandCustomer,
  contactFormRoot, contactErrors, saveContact,
  accountFormRoot, accountErrors, saveAccount,
  partyAccountFormRoot, partyAccountErrors, savePartyAccount, canCreatePartyAccount,
  ownerView, directoryPage, directoryPageSize, directoryTotal, rememberOwnerMutation, restoreOwnerMutation, contactStatusMutation, invalidateAll,
  section,
  departmentId,
  scopeKey,
  keywordInput,
  keyword,
  directoryStatus,
  accountStatus,
  selectedEntryId,
  entryDialog,
  entryDraft,
  editingEntry,
  contactDialog,
  editingContact,
  contactDraft,
  accountDialog,
  editingAccount,
  accountDraft,
  partyBankAccountDialog,
  partyBankAccountOwner, classifiedPartyAccount,
  partyBankAccountStatus,
  partyAccountEditorDialog,
  editingPartyAccount,
  partyAccountDraft,
  selectedBrandId,
  brandCustomerDialog,
  brandCustomerDraft,
  actionError,
  actionNotice,
  selectedScope,
  isDepartmentDirectorySection,
  directoryLabel,
  departmentScopeError,
  directoryQuery,
  entries,
  selectedEntry,
  contactsQuery,
  brandQuery,
  visibleBrands,
  selectedBrand,
  brandContactsQuery,
  bankAccountsQuery,
  bankAccounts,
  canCreateOwnAccount,
  canChangeOwnAccount,
  changeOwnAccountStatus,
  partyBankAccountsQuery,
  partyBankAccounts,
  existingPartyBasicAccount,
  brandCustomersQuery,
  visibleBrandCustomers,
  queryError,
  openBrandCustomer,
  createBrandCustomerMutation,
  activeDirectoryKind,
  selectEntry,
  openEntry,
  openContact,
  saveEntryMutation,
  archiveEntryMutation,
  saveContactMutation,
  requestDeleteEntry,
  requestDeleteContact,
  openAccount,
  openPartyBankAccounts,
  openPartyBankAccount,
  saveAccountMutation,
  statusAccountMutation,
  savePartyAccountMutation,
  partyAccountStatusMutation,
  saveBrandContactMutation,
  requestDeleteBrandContact,
  requestDeleteAccount,
  requestDeletePartyAccount,
  applySearch,
  resetSearch,
  displayStatus,
} = props.model

const peopleMode = computed(() => props.directoryMode === 'people')
const accountsMode = computed(() => props.directoryMode === 'accounts')
const directorySectionAvailable = computed(() => Boolean(scopeKey.value)
  && (props.model.canOpenFinancialDirectories.value || section.value !== 'OWNER' && section.value !== 'AGENT' && section.value !== 'PERSONAL_PAYEE'))
const directoryFields = computed<SearchField[]>(() => {
  const brand = section.value === 'AGENT'
  const customer = section.value === 'BRAND_CUSTOMER'
  const placeholder = brand ? '输入品牌公司（代理机构）名称或编码' : customer ? '输入客户名称' : '输入' + directoryLabel.value + '名称或编码'
  const fields: SearchField[] = [{ key: 'keyword', label: '关键词', type: 'text', placeholder }]
  if (section.value === 'OWNER') fields.push({
    key: 'ownerView', label: '业主查询范围', type: 'select', clearable: false,
    options: [{ value: 'COMMON', label: '当前范围常用' }, { value: 'PUBLIC', label: '公共目录（输入关键词）' }],
  })
  if (!customer) fields.push({
    key: 'directoryStatus', label: brand ? '品牌公司（代理机构）状态' : '单位状态', type: 'select', clearable: false,
    options: brand ? [
      { value: 'ACTIVE', label: '启用品牌公司（代理机构）' }, { value: 'INACTIVE', label: '停用品牌' }, { value: 'ALL', label: '全部品牌' },
    ] : [{ value: 'ACTIVE', label: '启用' }, { value: 'ARCHIVED', label: '已归档' }],
  })
  return fields
})
const directoryDraft = computed(() => ({ keyword: keywordInput.value, ownerView: ownerView.value, directoryStatus: directoryStatus.value }))
const directoryApplied = computed(() => ({
  keyword: keyword.value || undefined,
  ownerView: ownerView.value === 'PUBLIC' ? 'PUBLIC' : undefined,
  directoryStatus: directoryStatus.value === 'ACTIVE' ? undefined : directoryStatus.value,
}))
function editDirectoryFilter(key: string, value: SearchValue | undefined) {
  if (key === 'keyword') keywordInput.value = typeof value === 'string' ? value : ''
  if (key === 'ownerView') ownerView.value = value === 'PUBLIC' ? 'PUBLIC' : 'COMMON'
  if (key === 'directoryStatus') directoryStatus.value = typeof value === 'string' ? value : 'ACTIVE'
}
function clearDirectoryFilter(key: string) {
  editDirectoryFilter(key, undefined)
  if (key === 'keyword') applySearch()
}
const brandGuidance = computed(() => {
  if (peopleMode.value) return '选择品牌公司后可新增联系人。品牌主体由管理端维护。'
  if (!accountsMode.value) return '品牌名称和启停由管理端统一维护。此处可共同维护品牌联系人和银行卡资料，包括未开通账号的品牌；资料维护不授予资金或账簿权限。'
  return props.partyAccountTypes
    ? '打开品牌公司的银行卡维护抽屉，可切换账户类型。品牌主体由管理端维护。'
    : '选择品牌公司后可维护银行卡。品牌主体由管理端维护。'
})
const departmentPeople = computed(() => peopleMode.value && section.value === 'BANK')
const contactsOpen = ref(false)
const contactsContainer = computed(() => peopleMode.value ? DetailDrawer : 'section')
const contactsDrawerProps = computed(() => peopleMode.value
  ? { size: 'min(760px, 100vw)', title: '联系人' }
  : {})
const partyAccountsContainer = computed(() => props.partyAccountsDrawer ? DetailDrawer : ElDialog)
const partyAccountsContainerProps = computed(() => props.partyAccountsDrawer
  ? { title: '银行卡维护', size: 'min(760px, 100vw)' }
  : { title: `${partyBankAccountOwner.value?.name || '单位'} · 银行卡维护`, width: '900px' })
watch([section, scopeKey], () => { contactsOpen.value = false })
const ownUnclassified = ref(false)
const partyTypeOverride = ref<AccountType | 'UNCLASSIFIED' | null>(null)
const showPartyAccountTypes = computed(() => classifiedPartyAccount.value && props.partyAccountTypes)
const partyAccountType = computed({
  get: () => showPartyAccountTypes.value ? partyTypeOverride.value ?? props.accountType : undefined,
  set: value => { partyTypeOverride.value = value ?? null },
})
const ownGroups = computed(() => groupFinanceBankAccounts(bankAccounts.value))
const partyGroups = computed(() => groupFinanceBankAccounts(partyBankAccounts.value))
const ownLegacy = computed(() => ownGroups.value.find(group => !group.attribute)?.accounts ?? [])
const partyLegacy = computed(() => partyGroups.value.find(group => !group.attribute)?.accounts ?? [])
const existingBasicAccount = computed(() => bankAccountsQuery.data.value?.find((account: AccountSetBankAccount) => account.accountAttribute === 'BASIC') || null)
const hasOtherBasicAccount = computed(() => Boolean(existingBasicAccount.value && existingBasicAccount.value.accountReferenceId !== editingAccount.value?.accountReferenceId))
const visibleBankAccounts = computed(() => !props.accountType ? bankAccounts.value
  : ownUnclassified.value ? ownLegacy.value : ownGroups.value.find(group => group.attribute === props.accountType)?.accounts ?? [])
const visiblePartyAccounts = computed(() => !partyAccountType.value ? partyBankAccounts.value
  : partyAccountType.value === 'UNCLASSIFIED' ? partyLegacy.value
  : partyGroups.value.find(group => group.attribute === partyAccountType.value)?.accounts ?? [])

type DirectoryEntryAction = TableRowActionItem & { key: 'remember' | 'restore' | 'contacts' | 'bank' | 'edit' | 'archive' | 'delete' }
type BrandDirectoryAction = TableRowActionItem & { key: 'contacts' | 'bank' }
type ContactAction = TableRowActionItem & { key: 'edit' | 'status' | 'delete' }
type AccountAction = TableRowActionItem & { key: 'edit' | 'status' | 'delete' }

function directoryEntryActions(row: AccountSetDirectoryEntry): DirectoryEntryAction[] {
  const actions: DirectoryEntryAction[] = []
  if (section.value === 'OWNER' && row.status === 'ACTIVE') actions.push({ key: 'remember', label: '加入常用', loading: rememberOwnerMutation.isLoading.value })
  if (section.value === 'OWNER' && row.status === 'ARCHIVED') actions.push({ key: 'restore', label: '恢复', tone: 'success', loading: restoreOwnerMutation.isLoading.value })
  if (!accountsMode.value) actions.push({ key: 'contacts', label: '联系人' })
  if (!peopleMode.value && row.status === 'ACTIVE') actions.push({ key: 'bank', label: '银行卡' })
  actions.push({ key: 'edit', label: '编辑' })
  if (row.status === 'ACTIVE') actions.push({ key: 'archive', label: '归档', tone: 'warning', loading: archiveEntryMutation.isLoading.value })
  else actions.push({ key: 'delete', label: '删除', tone: 'danger' })
  return actions
}

function runDirectoryEntryAction(row: AccountSetDirectoryEntry, action: DirectoryEntryAction) {
  if (action.key === 'remember') rememberOwnerMutation.mutate({ id: row.id, departmentId: departmentId.value })
  else if (action.key === 'restore') restoreOwnerMutation.mutate(row)
  else if (action.key === 'contacts') { selectEntry(row); contactsOpen.value = true }
  else if (action.key === 'bank') { selectEntry(row); openPartyBankAccounts(section.value === 'OWNER' ? 'OWNER' : 'CUSTOMER', row.id, row.name) }
  else if (action.key === 'edit') openEntry(row)
  else if (action.key === 'archive') archiveEntryMutation.mutate({ kind: activeDirectoryKind(), departmentId: departmentId.value, entry: row })
  else requestDeleteEntry(row)
}

function brandDirectoryActions(): BrandDirectoryAction[] {
  return [
    ...(!accountsMode.value ? [{ key: 'contacts' as const, label: '联系人' }] : []),
    ...(!peopleMode.value ? [{ key: 'bank' as const, label: '银行卡' }] : []),
  ]
}

function runBrandDirectoryAction(row: AccountSetFinanceSubject, action: BrandDirectoryAction) {
  if (action.key === 'contacts') { selectedBrandId.value = row.subjectId; contactsOpen.value = true }
  else { selectedBrandId.value = row.subjectId; openPartyBankAccounts('AGENT', row.subjectId, row.subjectName) }
}

function contactActions(row: AccountSetContact, brand = false): ContactAction[] {
  if (brand) return [
    { key: 'edit', label: '编辑' },
    { key: 'status', label: row.status === 'ACTIVE' ? '停用' : '恢复', tone: row.status === 'ACTIVE' ? 'warning' : 'success', loading: contactStatusMutation.isLoading.value },
    { key: 'delete', label: '删除', tone: 'danger' },
  ]
  return [
    { key: 'edit', label: '编辑' },
    ...(section.value === 'OWNER' ? [{ key: 'status' as const, label: row.status === 'ACTIVE' ? '停用' : '恢复', tone: row.status === 'ACTIVE' ? 'warning' as const : 'success' as const, loading: contactStatusMutation.isLoading.value }] : []),
    { key: 'delete', label: '删除', tone: 'danger' },
  ]
}

function runContactAction(row: AccountSetContact, action: ContactAction, brand = false) {
  if (action.key === 'edit') openContact(row)
  else if (action.key === 'status') contactStatusMutation.mutate({ contact: row, active: row.status !== 'ACTIVE' })
  else if (brand) requestDeleteBrandContact(row)
  else requestDeleteContact(row)
}

function accountActions(row: AccountSetBankAccount, allowDelete = false): AccountAction[] {
  return [
    { key: 'edit', label: '编辑' },
    { key: 'status', label: row.status === 'ACTIVE' ? '停用' : '恢复', tone: row.status === 'ACTIVE' ? 'warning' : 'success', loading: statusAccountMutation.isLoading.value || partyAccountStatusMutation.isLoading.value },
    ...(allowDelete && row.status === 'INACTIVE' ? [{ key: 'delete' as const, label: '删除', tone: 'danger' as const }] : []),
  ]
}

function ownAccountActions(row: AccountSetBankAccount): AccountAction[] {
  const active = row.status === 'ACTIVE'
  const actions: AccountAction[] = []
  if (canChangeOwnAccount(row, 'UPDATE_ACCOUNT')) actions.push({ key: 'edit', label: '编辑' })
  if (canChangeOwnAccount(row, active ? 'DISABLE_ACCOUNT' : 'ENABLE_ACCOUNT')) {
    actions.push({ key: 'status', label: active ? '停用' : '恢复', tone: active ? 'warning' : 'success', loading: statusAccountMutation.isLoading.value })
  }
  if (canChangeOwnAccount(row, 'DELETE_ACCOUNT')) actions.push({ key: 'delete', label: '删除', tone: 'danger' })
  return actions
}

function runOwnAccountAction(row: AccountSetBankAccount, action: AccountAction) {
  if (action.key === 'edit') editOwnAccount(row)
  else if (action.key === 'status') changeOwnAccountStatus(row)
  else requestDeleteAccount(row)
}

function runPartyAccountAction(row: AccountSetBankAccount, action: AccountAction) {
  if (action.key === 'edit') editPartyAccount(row)
  else if (action.key === 'status' && partyBankAccountOwner.value) partyAccountStatusMutation.mutate({ kind: partyBankAccountOwner.value.kind, partyId: partyBankAccountOwner.value.id, account: row, active: row.status !== 'ACTIVE' })
  else requestDeletePartyAccount(row)
}

watch(() => props.accountType, () => {
  ownUnclassified.value = false
})
watch(partyBankAccountOwner, () => { partyTypeOverride.value = null })

function editOwnAccount(account?: AccountSetBankAccount) {
  if (account ? !canChangeOwnAccount(account, 'UPDATE_ACCOUNT') : !canCreateOwnAccount.value) return
  openAccount(account)
  if (!account && props.accountType) accountDraft.accountAttribute = props.accountType === 'BASIC' && existingBasicAccount.value ? '' : props.accountType
}

function editPartyAccount(account?: AccountSetBankAccount) {
  if (!account && !canCreatePartyAccount.value) return
  openPartyBankAccount(account)
  if (!classifiedPartyAccount.value) return
  if (!props.partyAccountTypes) {
    partyAccountDraft.accountAttribute = accountTypes.find(type => type === account?.accountAttribute) ?? ''
    return
  }
  const type = partyAccountType.value
  if (!account && type && type !== 'UNCLASSIFIED' && !(type === 'BASIC' && existingPartyBasicAccount.value)) {
    partyAccountDraft.accountAttribute = type
  }
}

function handleEntryRowClick(row: AccountSetDirectoryEntry) {
  selectEntry(row)
  if (accountsMode.value && (section.value === 'OWNER' || section.value === 'CUSTOMER')) {
    openPartyBankAccounts(section.value, row.id, row.name)
    return
  }
  contactsOpen.value = true
}

function handleBrandRowClick(row: { subjectId: string; subjectName: string }) {
  selectedBrandId.value = row.subjectId
  if (accountsMode.value) {
    openPartyBankAccounts('AGENT', row.subjectId, row.subjectName)
    return
  }
  contactsOpen.value = true
}
</script>

<template>
  <div class="account-set-management-page" :class="{ 'people-directory': peopleMode }">
    <slot name="directory-scope-selector" />
    <el-alert v-if="departmentScopeError && !departmentPeople" :title="departmentScopeError" type="warning" :closable="false" show-icon />
    <el-alert v-if="queryError && !departmentPeople" :title="queryError" type="error" :closable="false" show-icon />
    <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
    <el-alert v-if="actionNotice" :title="actionNotice" type="success" :closable="false" show-icon />

    <el-button v-if="!departmentPeople && (queryError || actionError)" @click="invalidateAll">刷新资料后重试</el-button>
    <section v-if="scopeKey || peopleMode" class="panel directory-workspace">
      <div v-if="$slots['scope-navigation']" class="directory-navigation scope-navigation">
        <slot name="scope-navigation" />
        <slot name="related-page" />
      </div>
      <slot v-if="section !== 'OWNER'" name="navigation" />
      <div v-if="features.length" class="directory-navigation">
        <span v-if="peopleMode || accountsMode" class="directory-navigation__label">{{ peopleMode ? '资料分类' : '维护对象' }}</span>
        <el-tabs v-model="section" class="directory-tabs">
          <el-tab-pane v-for="feature in props.features" :key="feature.key" :label="feature.label" :name="feature.key" />
        </el-tabs>
        <slot v-if="!$slots['scope-navigation']" name="related-page" />
      </div>

      <slot v-if="departmentPeople" name="department-people" />
      <template v-else-if="!directorySectionAvailable"></template>
      <template v-else-if="isDepartmentDirectorySection">
        <ListSearchPanel :key="section" namespace="account-directory" label="单位目录筛选" :fields="directoryFields"
          :draft="directoryDraft" :applied="directoryApplied" :errors="{}"
          @edit="editDirectoryFilter" @query="applySearch" @reset="resetSearch" @clear="clearDirectoryFilter">
          <template #actions><el-button type="primary" @click="openEntry()">新增{{ directoryLabel }}</el-button></template>
        </ListSearchPanel>
        <el-alert v-if="section === 'OWNER' && ownerView === 'PUBLIC'" class="guidance-alert" title="公共搜索须填写关键词。浏览和搜索不自动加入常用。" type="info" :closable="false" show-icon />
        <div :class="accountsMode || peopleMode ? 'directory-list' : 'directory-grid'">
          <section class="subpanel">
            <div class="subpanel-title"><h2>{{ directoryLabel }}目录</h2><span>{{ selectedScope?.departmentName }}</span></div>
            <el-table :data="entries" stripe highlight-current-row row-key="id" :current-row-key="selectedEntryId" v-loading="directoryQuery.isFetching.value" @row-click="handleEntryRowClick" :empty-text="`暂无${directoryLabel}资料`">
              <el-table-column prop="name" :label="`${directoryLabel}名称`" min-width="180" />
              <el-table-column prop="code" label="编号" min-width="150" />
              <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="statusTagMeta('finance.accountDirectory', row.status).tone">{{ displayStatus(row.status) }}</el-tag></template></el-table-column>
              <el-table-column label="操作" width="300" fixed="right"><template #default="{ row }"><TableRowActions :actions="directoryEntryActions(row)" @select="action => runDirectoryEntryAction(row, action)" /></template></el-table-column>
            </el-table>
            <el-pagination v-if="section === 'OWNER'" v-model:current-page="directoryPage" :page-size="directoryPageSize" :total="directoryTotal" layout="total, prev, pager, next" />
          </section>

          <component v-if="!accountsMode" :is="contactsContainer" v-bind="contactsDrawerProps" v-model="contactsOpen" :class="peopleMode ? '' : 'subpanel contacts-panel'">
            <div class="subpanel-title">
              <div>
                <h2>{{ selectedEntry?.name || '联系人' }}</h2>
                <span v-if="selectedEntry && peopleMode && selectedEntry.code">{{ directoryLabel }}编号：{{ selectedEntry.code }}</span>
                <span v-else-if="selectedEntry && !peopleMode">{{ selectedEntry.code }} · {{ selectedScope?.departmentName }}</span>
              </div>
              <el-button v-if="selectedEntry?.status === 'ACTIVE'" type="primary" plain @click="openContact()">新增联系人</el-button>
            </div>
            <el-table v-if="selectedEntry" :data="contactsQuery.data.value || []" stripe v-loading="contactsQuery.isFetching.value" empty-text="该单位暂无联系人">
              <el-table-column prop="name" label="姓名" min-width="100" />
              <el-table-column prop="position" label="职务" min-width="100" />
              <el-table-column prop="phone" label="电话" min-width="130" />
              <el-table-column prop="email" label="邮箱" min-width="170" />
              <el-table-column label="操作" width="200"><template #default="{ row }"><TableRowActions :actions="contactActions(row)" @select="action => runContactAction(row, action)" /></template></el-table-column>
            </el-table>
            <el-empty v-else description="选择左侧单位后维护联系人" :image-size="64" />
          </component>
        </div>
      </template>

      <template v-else-if="section === 'BRAND_CUSTOMER'">
        <ListSearchPanel :key="section" namespace="account-directory" label="单位目录筛选" :fields="directoryFields"
          :draft="directoryDraft" :applied="directoryApplied" :errors="{}"
          @edit="editDirectoryFilter" @query="applySearch" @reset="resetSearch" @clear="clearDirectoryFilter">
          <template #actions><el-button type="primary" @click="openBrandCustomer">新增客户</el-button></template>
        </ListSearchPanel>
        <section class="subpanel">
          <div class="subpanel-title"><h2>客户目录</h2><span>{{ selectedScope?.departmentName }} · {{ visibleBrandCustomers.length }} 条记录</span></div>
          <el-table :data="visibleBrandCustomers" stripe v-loading="brandCustomersQuery.isFetching.value" empty-text="暂无客户资料">
            <el-table-column prop="name" label="客户名称" min-width="220" />
            <el-table-column label="状态" width="110"><template #default><el-tag :type="statusTagMeta('finance.accountDirectory', 'ACTIVE').tone">启用</el-tag></template></el-table-column>
          </el-table>
        </section>
      </template>

      <template v-else-if="section === 'AGENT'">
        <el-alert class="guidance-alert" :title="brandGuidance" type="info" :closable="false" show-icon />
        <ListSearchPanel :key="section" namespace="account-directory" label="单位目录筛选" :fields="directoryFields"
          :draft="directoryDraft" :applied="directoryApplied" :errors="{}"
          @edit="editDirectoryFilter" @query="applySearch" @reset="resetSearch" @clear="clearDirectoryFilter" />
        <div :class="accountsMode || peopleMode ? 'directory-list' : 'directory-grid'">
          <section class="subpanel">
            <div class="subpanel-title"><h2>品牌公司（代理机构）</h2><span>{{ visibleBrands.length }} 条记录</span></div>
            <el-table :data="visibleBrands" stripe highlight-current-row row-key="subjectId" :current-row-key="selectedBrandId" v-loading="brandQuery.isFetching.value" @row-click="handleBrandRowClick" empty-text="暂无品牌公司（代理机构）">
              <el-table-column prop="subjectName" label="品牌公司（代理机构）名称" min-width="180" />
              <el-table-column prop="subjectCode" label="稳定编码" min-width="170" />
              <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="statusTagMeta('finance.accountDirectory', row.status).tone">{{ displayStatus(row.status) }}</el-tag></template></el-table-column>
              <el-table-column label="操作" width="180" fixed="right"><template #default="{ row }"><TableRowActions :actions="brandDirectoryActions()" @select="action => runBrandDirectoryAction(row, action)" /></template></el-table-column>
            </el-table>
          </section>
          <component v-if="!accountsMode" :is="contactsContainer" v-bind="contactsDrawerProps" v-model="contactsOpen" :class="peopleMode ? '' : 'subpanel contacts-panel'">
            <div class="subpanel-title">
              <div>
                <h2>{{ selectedBrand?.subjectName || '品牌联系人' }}</h2>
                <span v-if="selectedBrand?.subjectCode">{{ peopleMode ? '品牌编号：' : '' }}{{ selectedBrand.subjectCode }}</span>
              </div>
              <el-button v-if="selectedBrand?.status === 'ACTIVE'" type="primary" plain @click="openContact()">新增联系人</el-button>
            </div>
            <el-table v-if="selectedBrand" :data="brandContactsQuery.data.value || []" stripe v-loading="brandContactsQuery.isFetching.value" empty-text="该品牌暂无联系人">
              <el-table-column prop="name" label="姓名" min-width="100" />
              <el-table-column prop="position" label="职务" min-width="100" />
              <el-table-column prop="phone" label="电话" min-width="130" />
              <el-table-column prop="email" label="邮箱" min-width="170" />
              <el-table-column label="操作" width="200"><template #default="{ row }"><TableRowActions :actions="contactActions(row, true)" @select="action => runContactAction(row, action, true)" /></template></el-table-column>
            </el-table>
            <el-empty v-else description="选择左侧品牌后维护联系人" :image-size="64" />
          </component>
        </div>
      </template>

      <PersonalPayeeDirectory v-else-if="section === 'PERSONAL_PAYEE' && payeeDirectory" :model="payeeDirectory" :people-only="peopleMode" />

      <template v-else>
        <div class="account-scope-note">
          <div><strong>{{ selectedScope?.financeSubjectName || '未关联核算主体' }}</strong><span>本{{ ownAccountOwnerType }}核算主体</span></div>
          <p>维护完整账号、账户类型和私人账户持有人。本{{ ownAccountOwnerType }}基本户仅可维护一个；账户资料不改变财务办理权限。</p>
          <p v-if="!canCreateOwnAccount && ownAccountReadOnlyNote" class="account-management-permission-note">{{ ownAccountReadOnlyNote }}</p>
        </div>
        <el-alert v-if="!selectedScope?.financeSubjectId" :title="`${props.scopeLabel}尚未取得有效核算主体范围，暂不能维护银行账户。`" type="warning" :closable="false" show-icon />
        <div class="directory-toolbar account-toolbar">
          <el-select v-model="accountStatus" aria-label="账户状态">
            <el-option label="启用账户" value="ACTIVE" />
            <el-option label="停用账户" value="INACTIVE" />
            <el-option label="全部账户" value="ALL" />
          </el-select>
          <el-checkbox v-if="accountType && (ownLegacy.length || ownUnclassified)" v-model="ownUnclassified">查看类型待补齐的账户</el-checkbox>
          <el-button v-if="canCreateOwnAccount" type="primary" @click="editOwnAccount()">新增银行账户</el-button>
        </div>
        <el-table :data="visibleBankAccounts" stripe v-loading="bankAccountsQuery.isFetching.value" empty-text="当前筛选下暂无银行账户">
          <el-table-column prop="accountName" label="账户名称" min-width="170" />
          <el-table-column prop="bankName" label="开户银行" min-width="220" />
          <el-table-column label="银行账号" min-width="180"><template #default="{ row }">{{ maskFinanceAccountNumber(row.maskedAccountNumber) }}</template></el-table-column>
          <el-table-column label="账户类型" min-width="130"><template #default="{ row }">{{ statusLabel('finance.bankAccountType', row.accountAttribute, '待补齐') }}</template></el-table-column>
          <el-table-column v-if="!accountType || accountType === 'PRIVATE_RESERVE' || visibleBankAccounts.some((account: AccountSetBankAccount) => account.accountHolder)" prop="accountHolder" label="私人持有人" min-width="140" />
          <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="statusTagMeta('finance.accountDirectory', row.status).tone">{{ displayStatus(row.status) }}</el-tag></template></el-table-column>
          <el-table-column label="操作" width="200" fixed="right"><template #default="{ row }"><TableRowActions v-if="ownAccountActions(row).length" :actions="ownAccountActions(row)" @select="action => runOwnAccountAction(row, action)" /><span v-else>只读</span></template></el-table-column>
        </el-table>
      </template>
    </section>

    <el-dialog v-model="entryDialog" :title="`${editingEntry ? '编辑' : '新增'}${directoryLabel}`" width="460px">
      <div ref="entryFormRoot"><el-form label-position="top" :disabled="saveEntryMutation.isLoading.value" @submit.prevent="saveEntry">
        <el-form-item label="单位名称" :error="entryErrors.name" data-validation-field="name" required><el-input v-model="entryDraft" maxlength="300" show-word-limit /></el-form-item>
        <button type="submit" hidden />
      </el-form></div>
      <template #footer><el-button @click="entryDialog = false">取消</el-button><el-button type="primary" :disabled="!scopeReady" :loading="saveEntryMutation.isLoading.value" @click="saveEntry">保存</el-button></template>
    </el-dialog>

    <el-dialog v-model="brandCustomerDialog" title="新增客户" width="460px">
      <div ref="brandCustomerFormRoot"><el-form label-position="top" :disabled="createBrandCustomerMutation.isLoading.value" @submit.prevent="saveBrandCustomer">
        <el-form-item label="客户名称" :error="brandCustomerErrors.name" data-validation-field="name" required><el-input v-model="brandCustomerDraft" maxlength="300" show-word-limit /></el-form-item>
        <button type="submit" hidden />
      </el-form></div>
      <template #footer><el-button @click="brandCustomerDialog = false">取消</el-button><el-button type="primary" :disabled="!scopeReady" :loading="createBrandCustomerMutation.isLoading.value" @click="saveBrandCustomer">保存</el-button></template>
    </el-dialog>

    <el-dialog v-model="contactDialog" :title="`${editingContact ? '编辑' : '新增'}联系人`" width="520px">
      <div ref="contactFormRoot"><el-form label-position="top" :disabled="saveContactMutation.isLoading.value || saveBrandContactMutation.isLoading.value" @submit.prevent="saveContact">
        <el-form-item label="联系人姓名" :error="contactErrors.name" data-validation-field="name" required><el-input v-model="contactDraft.name" maxlength="100" /></el-form-item>
        <el-form-item label="职务"><el-input v-model="contactDraft.position" maxlength="100" /></el-form-item>
        <el-form-item label="电话"><el-input v-model="contactDraft.phone" maxlength="64" /></el-form-item>
        <el-form-item label="邮箱"><el-input v-model="contactDraft.email" maxlength="200" /></el-form-item>
        <button type="submit" hidden />
      </el-form></div>
      <template #footer><el-button @click="contactDialog = false">取消</el-button><el-button type="primary" :disabled="!scopeReady || (isDepartmentDirectorySection ? !selectedEntry : !selectedBrand)" :loading="saveContactMutation.isLoading.value || saveBrandContactMutation.isLoading.value" @click="saveContact">保存联系人</el-button></template>
    </el-dialog>

    <el-dialog v-model="accountDialog" :title="`${editingAccount ? '编辑' : '新增'}银行账户`" width="520px">
      <div ref="accountFormRoot"><el-form label-position="top" :disabled="saveAccountMutation.isLoading.value" @submit.prevent="saveAccount">
        <el-form-item label="账户名称" :error="accountErrors.accountName" data-validation-field="accountName" required><el-input v-model="accountDraft.accountName" maxlength="300" /></el-form-item>
        <el-form-item label="开户银行" :error="accountErrors.bankName" data-validation-field="bankName" required><el-input v-model="accountDraft.bankName" maxlength="300" /></el-form-item>
          <el-form-item label="银行账号" :error="accountErrors.maskedAccountNumber" data-validation-field="maskedAccountNumber" :required="!editingAccount"><el-input v-model="accountDraft.maskedAccountNumber" :aria-label="editingAccount ? '替换银行账号' : '完整银行账号'" v-bind="bankAccountNumberInput" :placeholder="editingAccount ? '留空保留原账号；替换时填写完整账号' : '填写8—30位数字的完整账号'" /></el-form-item>
          <el-form-item label="账户类型" :error="accountErrors.accountAttribute" data-validation-field="accountAttribute" required><el-select v-model="accountDraft.accountAttribute" aria-label="本方账户类型"><el-option label="基本户" value="BASIC" :disabled="hasOtherBasicAccount" /><el-option label="一般户" value="GENERAL" /><el-option label="私人备用金账户" value="PRIVATE_RESERVE" /></el-select><p v-if="hasOtherBasicAccount" class="account-management-permission-note">本{{ ownAccountOwnerType }}已维护基本户，每个{{ ownAccountOwnerType }}只能保留一个；请编辑现有基本户，或选择其他账户类型。</p></el-form-item>
          <el-form-item v-if="accountDraft.accountAttribute === 'PRIVATE_RESERVE'" label="私人账户持有人" :error="accountErrors.accountHolder" data-validation-field="accountHolder" required><el-input v-model="accountDraft.accountHolder" aria-label="私人账户持有人" maxlength="300" /></el-form-item>
          <p class="sensitive-note">完整账号用于实际收付；私人持有人不改变账户的业务归属主体。</p>
        <button type="submit" hidden />
      </el-form></div>
      <template #footer><el-button @click="accountDialog = false">取消</el-button><el-button type="primary" :disabled="editingAccount ? !canChangeOwnAccount(editingAccount, 'UPDATE_ACCOUNT') : !canCreateOwnAccount" :loading="saveAccountMutation.isLoading.value" @click="saveAccount">保存</el-button></template>
    </el-dialog>

    <component :is="partyAccountsContainer" v-model="partyBankAccountDialog" v-bind="partyAccountsContainerProps" destroy-on-close>
      <el-alert v-if="partyBankAccountsQuery.error.value" :title="partyBankAccountsQuery.error.value.message" type="error" :closable="false" show-icon />
      <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
      <div v-if="partyAccountsDrawer" class="subpanel-title">
        <div><h2>{{ partyBankAccountOwner?.name }}</h2></div>
          <el-button v-if="canCreatePartyAccount" type="primary" plain @click="editPartyAccount()">新增银行卡</el-button>
      </div>
      <el-alert
        v-if="partyAccountsDrawer && partyBankAccountOwner?.kind === 'CUSTOMER' && partyBankAccountsQuery.data.value?.financeSubjectMapped === false"
        class="guidance-alert"
        title="该客户尚未关联财务身份；首次新增银行卡时会按客户编号建立关联。"
        type="info"
        :closable="false"
        show-icon
      />
      <div v-if="!partyAccountsDrawer" class="account-scope-note">
        <div><strong>{{ selectedScope?.departmentName }}</strong><span>{{ props.scopeLabel }}银行卡资料</span></div>
        <p v-if="partyBankAccountOwner?.kind === 'CUSTOMER' && partyBankAccountsQuery.data.value?.financeSubjectMapped === false">该客户尚未关联财务身份；首次新增银行卡时会按客户编号建立关联。</p>
        <p v-else-if="partyBankAccountOwner?.kind === 'CUSTOMER'">客户银行卡由本部门维护，使用完整账号、账户类型和适用持有人；资料维护不授予财务读取、收款或付款权限。</p>
        <p v-else-if="partyBankAccountOwner?.kind === 'OWNER'">业主银行卡由本部门维护；首次新增时建立财务身份关联，资料维护不授予资金办理权限。</p>
        <p v-else>公共品牌银行卡使用完整账号和账户类型，保留原维护来源；资料维护不授予财务读取、收款或付款权限。</p>
      </div>
      <div class="directory-toolbar account-toolbar" :class="{ 'drawer-account-toolbar': partyAccountsDrawer }">
        <div v-if="showPartyAccountTypes && accountType" class="drawer-account-filter">
          <span>账户类型</span>
          <el-select v-model="partyAccountType" aria-label="银行卡账户类型筛选">
            <el-option v-for="type in accountTypes" :key="type" :label="statusLabel('finance.bankAccountType', type)" :value="type" />
            <el-option v-if="partyLegacy.length || partyAccountType === 'UNCLASSIFIED'" label="账户类型待补齐" value="UNCLASSIFIED" />
          </el-select>
        </div>
        <div class="drawer-account-filter">
          <span>银行卡状态</span>
          <el-select v-model="partyBankAccountStatus" aria-label="单位银行卡状态">
            <el-option label="全部状态" value="ALL" />
            <el-option label="启用银行卡" value="ACTIVE" />
            <el-option label="停用银行卡" value="INACTIVE" />
          </el-select>
        </div>
        <el-button v-if="!partyAccountsDrawer && canCreatePartyAccount" type="primary" @click="editPartyAccount()">新增银行卡</el-button>
      </div>
      <el-table :data="visiblePartyAccounts" stripe v-loading="partyBankAccountsQuery.isFetching.value" empty-text="当前筛选下暂无银行卡资料">
        <el-table-column prop="accountName" label="账户名称" :min-width="partyAccountsDrawer ? 104 : 170" />
        <el-table-column prop="bankName" label="开户银行" :min-width="partyAccountsDrawer ? 94 : 200" />
        <el-table-column label="银行账号" :min-width="partyAccountsDrawer ? 96 : 170"><template #default="{ row }">{{ maskFinanceAccountNumber(row.maskedAccountNumber) }}</template></el-table-column>
        <el-table-column v-if="showPartyAccountTypes" label="账户类型" :min-width="partyAccountsDrawer ? 105 : 130"><template #default="{ row }">{{ statusLabel('finance.bankAccountType', row.accountAttribute, '待补齐') }}</template></el-table-column>
        <el-table-column v-if="classifiedPartyAccount && (!partyAccountsDrawer || partyAccountType === 'PRIVATE_RESERVE' || visiblePartyAccounts.some((account: AccountSetBankAccount) => account.accountHolder))" prop="accountHolder" label="私人持有人" :min-width="partyAccountsDrawer ? 96 : 140" />
        <el-table-column v-if="partyBankAccountOwner?.kind === 'AGENT'" label="维护来源" :min-width="partyAccountsDrawer ? 96 : 160"><template #default="{ row }">{{ row.scopeName || (row.departmentId ? '部门维护' : '品牌或公共维护') }}</template></el-table-column>
        <el-table-column label="状态" :width="partyAccountsDrawer ? 64 : 100"><template #default="{ row }"><el-tag :type="statusTagMeta('finance.accountDirectory', row.status).tone">{{ displayStatus(row.status) }}</el-tag></template></el-table-column>
        <el-table-column label="操作" width="200" :fixed="partyAccountsDrawer ? false : 'right'"><template #default="{ row }"><TableRowActions :actions="accountActions(row, true)" @select="action => runPartyAccountAction(row, action)" /></template></el-table-column>
      </el-table>
    </component>

    <el-dialog v-model="partyAccountEditorDialog" :title="`${editingPartyAccount ? '编辑' : '新增'}银行卡资料`" width="520px">
      <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
      <div ref="partyAccountFormRoot"><el-form label-position="top" :disabled="savePartyAccountMutation.isLoading.value" @submit.prevent="savePartyAccount">
        <el-form-item label="账户名称" :error="partyAccountErrors.accountName" data-validation-field="accountName" required><el-input v-model="partyAccountDraft.accountName" maxlength="300" /></el-form-item>
        <el-form-item label="开户银行" :error="partyAccountErrors.bankName" data-validation-field="bankName" required><el-input v-model="partyAccountDraft.bankName" maxlength="300" /></el-form-item>
          <el-form-item label="银行账号" :error="partyAccountErrors.maskedAccountNumber" data-validation-field="maskedAccountNumber" :required="!editingPartyAccount"><el-input v-model="partyAccountDraft.maskedAccountNumber" :aria-label="editingPartyAccount ? partyBankAccountOwner?.kind === 'AGENT' ? '替换公共品牌银行账号' : partyBankAccountOwner?.kind === 'OWNER' ? '替换业主银行账号' : '替换客户银行账号' : partyBankAccountOwner?.kind === 'AGENT' ? '公共品牌银行账号' : partyBankAccountOwner?.kind === 'OWNER' ? '业主银行账号' : '客户银行账号'" v-bind="bankAccountNumberInput" :placeholder="editingPartyAccount ? '留空保留原账号；替换时填写完整账号' : '填写8—30位完整数字账号'" /></el-form-item>
          <el-form-item v-if="classifiedPartyAccount" label="账户类型" :error="partyAccountErrors.accountAttribute" data-validation-field="accountAttribute" required><el-select v-model="partyAccountDraft.accountAttribute" :aria-label="partyBankAccountOwner?.kind === 'AGENT' ? '公共品牌账户类型' : '客户账户类型'"><el-option label="基本户" value="BASIC" :disabled="Boolean(existingPartyBasicAccount && existingPartyBasicAccount.accountReferenceId !== editingPartyAccount?.accountReferenceId)" /><el-option label="一般户" value="GENERAL" /><el-option label="私人备用金账户" value="PRIVATE_RESERVE" /></el-select><p v-if="existingPartyBasicAccount && existingPartyBasicAccount.accountReferenceId !== editingPartyAccount?.accountReferenceId" class="account-management-permission-note">该对象已存在基本户（含停用账户），每个对象只能保留一个；请编辑现有基本户或选择其他账户类型。</p></el-form-item>
          <el-form-item v-if="classifiedPartyAccount && partyAccountDraft.accountAttribute === 'PRIVATE_RESERVE'" label="私人账户持有人" :error="partyAccountErrors.accountHolder" data-validation-field="accountHolder" required><el-input v-model="partyAccountDraft.accountHolder" /></el-form-item>
        <p class="sensitive-note">修改保留同一账户和原归属，历史单据快照不变。版本冲突时请关闭编辑、刷新资料后重新打开。</p>
        <button type="submit" hidden />
      </el-form></div>
      <template #footer>
        <el-button @click="partyAccountEditorDialog = false">取消</el-button>
        <el-button type="primary" :disabled="!scopeReady || !partyBankAccountOwner" :loading="savePartyAccountMutation.isLoading.value" @click="savePartyAccount">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<style scoped lang="scss" src="./AccountSetManagement.scss"></style>
