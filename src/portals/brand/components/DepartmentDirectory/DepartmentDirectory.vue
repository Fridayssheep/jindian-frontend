<script setup lang="ts">
import { useRoute } from 'vue-router'
import AccountSetManagement from '../../../../shared/pages/finance/AccountSetManagement/AccountSetManagement.vue'
import AccountTypeNavigation from '../../../../shared/components/finance/AccountTypeNavigation/AccountTypeNavigation.vue'
import { useAccountSetManagement } from '../../../../shared/composable/finance/useAccountSetManagement'
import type { AccountSetManagementFeature } from '../../../../shared/types/finance/AccountSetManagementTypes'
import { computed, ref, watch } from 'vue'
import { createBrandAccountSetManagementAdapter } from '../../services/accountSetManagement'
import { useBrandBusinessContext } from '../../composable/identityaccess/useBrandBusinessContext'
import { usePersonalPayeeDirectory } from '../../../../shared/composable/finance/usePersonalPayeeDirectory'
import {
  createFinancePersonalPayee,
  createFinancePersonalPayeeAccount,
  getFinancePersonalPayeeContext,
  listFinancePersonalPayeeAccounts,
  listFinancePersonalPayees,
  setFinancePersonalPayeeAccountStatus,
  setFinancePersonalPayeeStatus,
  updateFinancePersonalPayee,
  updateFinancePersonalPayeeAccount,
} from '../../services/finance/payeeDirectory'

const props = defineProps<{ mode: 'people' | 'accounts' }>()
const features: AccountSetManagementFeature[] = [
  { key: 'BANK', label: props.mode === 'people' ? '本部门人员' : '本部门账户' },
  { key: 'BRAND_CUSTOMER', label: '客户目录' },
  { key: 'OWNER', label: props.mode === 'people' ? '业主联系人' : '业主单位' },
  { key: 'AGENT', label: props.mode === 'people' ? '品牌联系人' : '品牌公司账户' },
  { key: 'PERSONAL_PAYEE', label: props.mode === 'people' ? '个人收款档案' : '个人银行卡' },
]
const route = useRoute()
const types = ['BASIC', 'GENERAL', 'PRIVATE_RESERVE'] as const
const accountType = ref(props.mode === 'accounts'
  ? route.query.section === 'PERSONAL_PAYEE' ? 'PRIVATE_RESERVE'
    : types.find(type => type === route.query.accountType) || 'BASIC'
  : undefined)
const target = features.find(feature => feature.key === route.query.section)
const initialSelection = target ? { section: target.key, entryId: typeof route.query.entryId === 'string' ? route.query.entryId : undefined } : undefined
const { selectedContext } = useBrandBusinessContext()
const accountSet = useAccountSetManagement({ adapter: createBrandAccountSetManagementAdapter(() => selectedContext.value), features, initialSelection, directoryMode: props.mode })
const payeeDirectory = usePersonalPayeeDirectory({
  cacheKey: 'brand',
  active: computed(() => accountSet.section.value === 'PERSONAL_PAYEE'),
  scopeId: computed(() => selectedContext.value?.departmentId || ''),
  peopleOnly: props.mode === 'people',
  adapter: {
    readContext: getFinancePersonalPayeeContext,
    listPayees: (_scope, keyword, status) => listFinancePersonalPayees(keyword, status),
    createPayee: (_scope, displayName) => createFinancePersonalPayee({ displayName }),
    updatePayee: (_scope, id, displayName, expectedVersion) => updateFinancePersonalPayee(id, { displayName, expectedVersion }),
    setPayeeStatus: (_scope, id, active, expectedVersion) => setFinancePersonalPayeeStatus(id, active, expectedVersion),
    listAccounts: (_scope, payeeId, status) => listFinancePersonalPayeeAccounts(payeeId, status),
    createAccount: (_scope, payeeId, input) => createFinancePersonalPayeeAccount(payeeId, input),
    updateAccount: (_scope, payeeId, id, input, expectedVersion) => updateFinancePersonalPayeeAccount(payeeId, id, { ...input, expectedVersion }),
    setAccountStatus: (_scope, payeeId, id, active, expectedVersion) => setFinancePersonalPayeeAccountStatus(payeeId, id, active, expectedVersion),
  },
})
let initialPayeeId = target?.key === 'PERSONAL_PAYEE' && typeof route.query.entryId === 'string' ? route.query.entryId : ''
watch(payeeDirectory.payees, payees => {
  const payee = payees.find(item => item.payeeId === initialPayeeId)
  if (!payee) return
  payeeDirectory.selectedPayeeId.value = payee.payeeId
  initialPayeeId = ''
}, { immediate: true, flush: 'post' })
function changeType(value: string | number) {
  const next = types.find(type => type === value)
  if (!next) return
  if (next !== 'PRIVATE_RESERVE' && accountSet.section.value === 'PERSONAL_PAYEE') accountSet.section.value = 'BANK'
  accountType.value = next
}
const relatedPage = computed(() => {
  const section = accountSet.section.value
  const entryId = section === 'PERSONAL_PAYEE' ? payeeDirectory.selectedPayeeId.value
    : section === 'AGENT' ? accountSet.selectedBrandId.value : accountSet.selectedEntryId.value
  return { path: props.mode === 'people' ? '/account-sets' : '/people', query: { section, ...(entryId ? { entryId } : {}) } }
})
</script>

<template>
  <AccountSetManagement :model="accountSet"
    :features="features.filter(feature => mode === 'people' || feature.key !== 'PERSONAL_PAYEE' || accountType === 'PRIVATE_RESERVE')"
    :payee-directory="payeeDirectory" :account-type="accountType" :directory-mode="mode"
    own-account-owner-type="品牌"
    :party-accounts-drawer="mode === 'accounts'" scope-label="当前品牌主体">
    <template v-if="mode === 'accounts'" #navigation>
      <AccountTypeNavigation :model-value="accountType" @update:model-value="changeType" />
    </template>
    <template #related-page>
      <router-link :to="relatedPage" custom v-slot="{ href, navigate }"><el-button tag="a" :href="href" @click="navigate">{{ mode === 'people' ? '前往账套管理' : '前往人员管理' }}</el-button></router-link>
    </template>
    <template v-if="mode === 'people'" #department-people><slot /></template>
  </AccountSetManagement>
</template>
