<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AccountSetManagement from '../../../../shared/pages/finance/AccountSetManagement/AccountSetManagement.vue'
import AccountTypeNavigation from '../../../../shared/components/finance/AccountTypeNavigation/AccountTypeNavigation.vue'
import { useAccountSetManagement } from '../../../../shared/composable/finance/useAccountSetManagement'
import { usePersonalPayeeDirectory } from '../../../../shared/composable/finance/usePersonalPayeeDirectory'
import type { AccountSetManagementFeature } from '../../../../shared/types/finance/AccountSetManagementTypes'
import { bidAccountSetManagementAdapter } from '../../services/accountSetManagement'
import { hasWorkspaceAction } from '../../services/identityaccess/sessionScope'
import {
  createInternalFinancePersonalPayee,
  createInternalFinancePersonalPayeeAccount,
  getInternalFinancePersonalPayeeContext,
  listInternalFinancePersonalPayeeAccounts,
  listInternalFinancePersonalPayees,
  setInternalFinancePersonalPayeeAccountStatus,
  setInternalFinancePersonalPayeeStatus,
  updateInternalFinancePersonalPayee,
  updateInternalFinancePersonalPayeeAccount,
} from '../../services/finance/payeeDirectory'

const props = defineProps<{ mode: 'people' | 'accounts' }>()
const route = useRoute()
const types = ['BASIC', 'GENERAL', 'PRIVATE_RESERVE'] as const
const accountType = ref(props.mode === 'accounts'
  ? route.query.section === 'PERSONAL_PAYEE' ? 'PRIVATE_RESERVE'
    : types.find(type => type === route.query.accountType) ?? 'BASIC'
  : undefined)
const departmentFeature: AccountSetManagementFeature = { key: 'BANK', label: props.mode === 'people' ? '本部门人员' : '本部门账户' }
const payeeFeature: AccountSetManagementFeature = { key: 'PERSONAL_PAYEE', label: props.mode === 'people' ? '个人收款档案' : '个人银行卡' }
const externalFeatures: AccountSetManagementFeature[] = [
  { key: 'CUSTOMER', label: props.mode === 'people' ? '客户联系人' : '客户账户' },
  { key: 'OWNER', label: props.mode === 'people' ? '业主联系人' : '业主单位' },
  { key: 'AGENT', label: props.mode === 'people' ? '品牌联系人' : '品牌公司账户' },
]
const features = [departmentFeature, ...externalFeatures, payeeFeature]
const target = features.find(feature => feature.key === route.query.section)
const initialSelection = target
  ? { section: target.key, entryId: typeof route.query.entryId === 'string' ? route.query.entryId : undefined }
  : undefined
const directory = useAccountSetManagement({
  adapter: bidAccountSetManagementAdapter,
  features,
  initialSelection,
  directoryMode: props.mode,
})
const canOpenFinancialDirectories = directory.canOpenFinancialDirectories
const canOpenRelatedPage = computed(() => props.mode === 'people'
  ? hasWorkspaceAction('OPEN_ACCOUNT_SET')
  : canOpenFinancialDirectories.value && hasWorkspaceAction('OPEN_PEOPLE'))
const departmentGroup = computed(() => externalFeatures.some(feature => feature.key === directory.section.value) ? 'external' : 'internal')
const visibleFeatures = computed(() => {
  const allowed = (feature: AccountSetManagementFeature) =>
    canOpenFinancialDirectories.value || feature.key !== 'OWNER' && feature.key !== 'AGENT' && feature.key !== 'PERSONAL_PAYEE'
  if (props.mode === 'people') return features.filter(allowed)
  if (departmentGroup.value === 'external') return externalFeatures.filter(allowed)
  return accountType.value === 'PRIVATE_RESERVE' && canOpenFinancialDirectories.value ? [departmentFeature, payeeFeature] : []
})
let lastInternalSection: AccountSetManagementFeature['key'] = 'BANK'
let lastExternalSection: AccountSetManagementFeature['key'] = 'CUSTOMER'

function changeDepartmentGroup(value: string | number) {
  if (value === departmentGroup.value) return
  if (value === 'external') {
    lastInternalSection = directory.section.value
    directory.section.value = lastExternalSection
  } else if (value === 'internal') {
    lastExternalSection = directory.section.value
    directory.section.value = lastInternalSection
  }
}

const payeeDirectory = usePersonalPayeeDirectory({
  cacheKey: 'bid',
  active: computed(() => canOpenFinancialDirectories.value && directory.section.value === 'PERSONAL_PAYEE'),
  scopeId: computed(() => directory.selectedScope.value?.departmentId || ''),
  peopleOnly: props.mode === 'people',
  adapter: {
    readContext: getInternalFinancePersonalPayeeContext,
    listPayees: listInternalFinancePersonalPayees,
    createPayee: (departmentId, displayName) => createInternalFinancePersonalPayee(departmentId, { displayName }),
    updatePayee: (departmentId, id, displayName, expectedVersion) => updateInternalFinancePersonalPayee(departmentId, id, { displayName, expectedVersion }),
    setPayeeStatus: setInternalFinancePersonalPayeeStatus,
    listAccounts: listInternalFinancePersonalPayeeAccounts,
    createAccount: createInternalFinancePersonalPayeeAccount,
    updateAccount: (departmentId, payeeId, id, input, expectedVersion) => updateInternalFinancePersonalPayeeAccount(departmentId, payeeId, id, { ...input, expectedVersion }),
    setAccountStatus: setInternalFinancePersonalPayeeAccountStatus,
  },
})
let initialPayeeId = target?.key === 'PERSONAL_PAYEE' && typeof route.query.entryId === 'string' ? route.query.entryId : ''
watch(payeeDirectory.payees, (payees) => {
  if (!initialPayeeId) return
  const payee = payees.find(item => item.payeeId === initialPayeeId)
  if (payee) payeeDirectory.selectedPayeeId.value = payee.payeeId
  if (payee) initialPayeeId = ''
}, { immediate: true, flush: 'post' })

function changeType(value: string | number) {
  const nextType = types.find(type => type === value)
  if (!nextType) return
  if (nextType !== 'PRIVATE_RESERVE' && directory.section.value === 'PERSONAL_PAYEE') {
    directory.section.value = 'BANK'
  }
  accountType.value = nextType
}

const relatedPage = computed(() => {
  const section = directory.section.value
  const entryId = section === 'PERSONAL_PAYEE' ? payeeDirectory.selectedPayeeId.value
    : section === 'AGENT' ? directory.selectedBrandId.value : directory.selectedEntryId.value
  return {
    path: props.mode === 'people' ? '/account-sets' : '/people',
    query: { section, ...(entryId ? { entryId } : {}) },
  }
})
</script>

<template>
  <AccountSetManagement
    :model="directory"
    :features="visibleFeatures"
    :payee-directory="payeeDirectory"
    :account-type="accountType"
    :directory-mode="mode"
    :party-accounts-drawer="mode === 'accounts'"
    :party-account-types="mode !== 'accounts'"
    own-account-read-only-note="本部门银行账户只读；新增、编辑、停用或删除需由本部门财务人员办理。"
    scope-label="本部门"
  >
    <template v-if="mode === 'accounts' && directory.directoryScopeOptions.value.length" #directory-scope-selector>
      <el-select :model-value="directory.directoryDepartment.value || directory.selectedScope.value?.departmentId || ''" aria-label="目录办理部门"
        placeholder="请选择目录办理部门" :loading="directory.directoryScopeLoading.value" @change="directory.selectDirectoryDepartment">
        <el-option v-for="option in directory.directoryScopeOptions.value" :key="option.departmentId"
          :value="option.departmentId" :label="option.departmentName" />
      </el-select>
    </template>
    <template v-if="mode === 'accounts'" #scope-navigation>
      <el-tabs class="department-scope-tabs" :model-value="departmentGroup" aria-label="部门分类" @update:model-value="changeDepartmentGroup">
        <el-tab-pane name="internal" label="内部部门" />
        <el-tab-pane name="external" label="外部部门" />
      </el-tabs>
    </template>
    <template v-if="mode === 'accounts' && departmentGroup === 'internal'" #navigation>
      <AccountTypeNavigation :model-value="accountType" @update:model-value="changeType" />
    </template>
    <template #related-page>
      <router-link v-if="canOpenRelatedPage" :to="relatedPage" custom v-slot="{ href, navigate }"><el-button tag="a" :href="href" @click="navigate">
        {{ mode === 'people' ? '前往账套管理' : '前往人员管理' }}
      </el-button></router-link>
    </template>
    <template v-if="mode === 'people'" #department-people>
      <slot />
    </template>
  </AccountSetManagement>
</template>
